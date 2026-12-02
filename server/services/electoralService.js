const { db, admin } = require('../config/firebase');
const { parseElectoralWorkbook } = require('../utils/excelParser');
const {
    cleanString,
    normalizeName,
    namesMatch,
    normalizeIdentifier,
    classifyIdentifierType,
    normalizeDepartment,
    normalizeSemester,
    normalizeRollNumber,
    validateMobile,
} = require('../utils/electoral');

const FieldValue = admin.firestore.FieldValue;

const ELECTORAL_RECORDS_COL = 'electoral_records';
const ELECTORAL_IMPORTS_COL = 'electoral_imports';
const ELECTORAL_STAGING_COL = 'electoral_staging';
const ELECTORAL_CLAIMS_COL = 'electoral_claims';
const REGISTRATIONS_COL = 'registrations';
const USERS_COL = 'users';
const SETTINGS_COL = 'settings';
const ELECTORAL_CONFIG_DOC = 'electoral_config';

const BATCH_SIZE = 400;

function encodeClaimDocId(normalizedIdentifier) {
    // Firestore doc IDs cannot contain '/'
    return Buffer.from(normalizedIdentifier, 'utf8').toString('base64url');
}

async function getElectoralConfig() {
    const doc = await db.collection(SETTINGS_COL).doc(ELECTORAL_CONFIG_DOC).get();
    if (!doc.exists) {
        return {
            activeVersion: 0,
            activeImportId: null,
            activeFileName: null,
            activeTotalRecords: 0,
            activeUploadedAt: null,
            availableDepartments: [],
            availableSemesters: [],
        };
    }
    return doc.data();
}

async function deleteDocsInBatches(docs) {
    for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const batch = db.batch();
        docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
        await batch.commit();
    }
}

/**
 * Parse and stage an uploaded electoral Excel file for admin preview before activation.
 */
async function stageElectoralImport({ buffer, fileName, adminUser }) {
    const parsed = parseElectoralWorkbook(buffer);

    const availableDepartments = [...new Set(parsed.records.map((r) => r.department))].sort();
    const availableSemesters = [...new Set(parsed.records.map((r) => r.normalizedSemester))].sort();

    const importRef = db.collection(ELECTORAL_IMPORTS_COL).doc();
    const importId = importRef.id;

    // Store staged records in chunked documents to stay safely under Firestore 1MB doc limit
    const chunkCount = Math.ceil(parsed.records.length / BATCH_SIZE);
    for (let c = 0; c < chunkCount; c++) {
        const chunkRecords = parsed.records.slice(c * BATCH_SIZE, (c + 1) * BATCH_SIZE);
        await db.collection(ELECTORAL_STAGING_COL).doc(`${importId}_chunk_${c}`).set({
            importId,
            chunkIndex: c,
            records: chunkRecords,
            createdAt: FieldValue.serverTimestamp(),
        });
    }

    const importMeta = {
        fileName,
        uploadedBy: adminUser || 'admin',
        uploadedAt: FieldValue.serverTimestamp(),
        totalRows: parsed.summary.totalRows,
        importedRows: parsed.summary.validRows,
        duplicateRows: parsed.summary.duplicateRows,
        invalidRows: parsed.summary.invalidRows,
        missingFieldRows: parsed.summary.missingFieldRows,
        skippedEmptyRows: parsed.summary.skippedEmptyRows,
        status: 'pending_preview',
        isActive: false,
        activeVersion: null,
        sheetName: parsed.sheetName,
        mappingMode: parsed.mappingMode,
        detectedColumns: parsed.detectedColumns,
        chunkCount,
        availableDepartments,
        availableSemesters,
        issues: parsed.issues.slice(0, 100),
    };

    await importRef.set(importMeta);

    console.log(`[ELECTORAL] Staged import ${importId} (${fileName}): ${parsed.summary.validRows} valid, ${parsed.summary.duplicateRows} duplicates, ${parsed.summary.missingFieldRows} missing, ${parsed.summary.invalidRows} invalid.`);

    return {
        importId,
        fileName,
        sheetName: parsed.sheetName,
        mappingMode: parsed.mappingMode,
        detectedColumns: parsed.detectedColumns,
        summary: parsed.summary,
        previewRows: parsed.previewRows,
        issues: parsed.issues,
        availableDepartments,
        availableSemesters,
    };
}

/**
 * Activate a previously staged electoral import, replacing any older active version atomically.
 * The previous active list remains intact until all new records have been written.
 */
async function activateElectoralImport({ importId, adminUser }) {
    const importRef = db.collection(ELECTORAL_IMPORTS_COL).doc(importId);
    const importSnap = await importRef.get();

    if (!importSnap.exists) {
        throw new Error('Staged import not found.');
    }

    const importData = importSnap.data();
    if (importData.status === 'cancelled') {
        throw new Error('This import was cancelled and cannot be activated.');
    }
    if (importData.status === 'active') {
        throw new Error('This import is already active.');
    }

    // Load staged chunks
    const stagingSnap = await db.collection(ELECTORAL_STAGING_COL)
        .where('importId', '==', importId)
        .get();

    if (stagingSnap.empty) {
        throw new Error('Staged electoral records expired or were not found. Please re-upload the Excel file.');
    }

    const chunks = stagingSnap.docs
        .map((d) => d.data())
        .sort((a, b) => a.chunkIndex - b.chunkIndex);

    const stagedRecords = chunks.flatMap((c) => c.records || []);
    if (stagedRecords.length === 0) {
        throw new Error('No valid records found in staged import.');
    }

    // Load existing claims so re-importing preserves claimed status
    const claimsSnap = await db.collection(ELECTORAL_CLAIMS_COL).get();
    const existingClaims = new Map();
    claimsSnap.forEach((doc) => {
        const d = doc.data();
        if (d.normalizedIdentifier) {
            existingClaims.set(d.normalizedIdentifier, d.uid);
        }
    });

    const currentConfig = await getElectoralConfig();
    const newVersion = (currentConfig.activeVersion || 0) + 1;

    // 1. Write all new electoral_records under newVersion first (old activeVersion remains untouched during writes)
    for (let i = 0; i < stagedRecords.length; i += BATCH_SIZE) {
        const batch = db.batch();
        const slice = stagedRecords.slice(i, i + BATCH_SIZE);

        for (const rec of slice) {
            const docRef = db.collection(ELECTORAL_RECORDS_COL).doc();
            const claimedByUid = existingClaims.get(rec.normalizedIdentifier) || null;
            batch.set(docRef, {
                serialNumber: rec.serialNumber,
                rollNumber: rec.rollNumber,
                identifier: rec.identifier,
                identifierType: rec.identifierType,
                semester: rec.semester,
                department: rec.department,
                age: rec.age ?? null,
                name: rec.name,
                gender: rec.gender,
                normalizedName: rec.normalizedName,
                normalizedNameCompact: rec.normalizedNameCompact,
                normalizedIdentifier: rec.normalizedIdentifier,
                normalizedDepartment: rec.normalizedDepartment,
                normalizedSemester: rec.normalizedSemester,
                normalizedRollNumber: rec.normalizedRollNumber,
                fallbackKey: rec.fallbackKey,
                importVersion: newVersion,
                importId,
                claimed: Boolean(claimedByUid),
                claimedByUid,
                claimedAt: claimedByUid ? FieldValue.serverTimestamp() : null,
                createdAt: FieldValue.serverTimestamp(),
            });
        }
        await batch.commit();
    }

    // 2. Atomically switch activeVersion in settings and mark import statuses
    const prevActiveImports = await db.collection(ELECTORAL_IMPORTS_COL)
        .where('isActive', '==', true)
        .get();

    const switchBatch = db.batch();
    prevActiveImports.forEach((doc) => {
        if (doc.id !== importId) {
            switchBatch.update(doc.ref, { status: 'replaced', isActive: false });
        }
    });

    switchBatch.update(importRef, {
        status: 'active',
        isActive: true,
        activeVersion: newVersion,
        activatedAt: FieldValue.serverTimestamp(),
        activatedBy: adminUser || 'admin',
    });

    switchBatch.set(db.collection(SETTINGS_COL).doc(ELECTORAL_CONFIG_DOC), {
        activeVersion: newVersion,
        activeImportId: importId,
        activeFileName: importData.fileName,
        activeTotalRecords: stagedRecords.length,
        activeUploadedAt: importData.uploadedAt || FieldValue.serverTimestamp(),
        activeActivatedAt: FieldValue.serverTimestamp(),
        availableDepartments: importData.availableDepartments || [],
        availableSemesters: importData.availableSemesters || [],
        updatedAt: FieldValue.serverTimestamp(),
    });

    await switchBatch.commit();

    // 3. Cleanup staging docs and older electoral_records versions
    await deleteDocsInBatches(stagingSnap.docs);

    const oldRecordsSnap = await db.collection(ELECTORAL_RECORDS_COL)
        .where('importVersion', '<', newVersion)
        .get();
    if (!oldRecordsSnap.empty) {
        await deleteDocsInBatches(oldRecordsSnap.docs);
    }

    console.log(`[ELECTORAL] Activated version ${newVersion} (${stagedRecords.length} records) from ${importData.fileName}.`);

    return {
        importId,
        activeVersion: newVersion,
        fileName: importData.fileName,
        totalRows: importData.totalRows,
        importedRows: stagedRecords.length,
        duplicateRows: importData.duplicateRows,
        invalidRows: importData.invalidRows,
        missingFieldRows: importData.missingFieldRows,
        status: 'active',
    };
}

/**
 * Cancel a pending staged import and clean up staging storage.
 */
async function cancelElectoralImport({ importId }) {
    const importRef = db.collection(ELECTORAL_IMPORTS_COL).doc(importId);
    const snap = await importRef.get();
    if (!snap.exists) return { message: 'Import not found' };

    const stagingSnap = await db.collection(ELECTORAL_STAGING_COL)
        .where('importId', '==', importId)
        .get();
    if (!stagingSnap.empty) {
        await deleteDocsInBatches(stagingSnap.docs);
    }

    if (snap.data().status === 'pending_preview') {
        await importRef.update({ status: 'cancelled', isActive: false });
    }

    return { message: 'Staged import cancelled' };
}

/**
 * Return active electoral list summary and recent import history for admin UI.
 */
async function getElectoralStatus() {
    const config = await getElectoralConfig();
    const importsSnap = await db.collection(ELECTORAL_IMPORTS_COL).get();
    const history = importsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((h) => h.status !== 'cancelled')
        .sort((a, b) => {
            const ta = a.uploadedAt?.toMillis ? a.uploadedAt.toMillis() : 0;
            const tb = b.uploadedAt?.toMillis ? b.uploadedAt.toMillis() : 0;
            return tb - ta;
        })
        .slice(0, 10);

    return {
        activeList: config,
        history,
    };
}

/**
 * Perform primary verification (identifier + name) and exact 4-field fallback verification
 * (name + department + semester + rollNumber) on the active electoral dataset.
 * Never returns the full electoral record to the caller.
 */
async function verifyStudentIdentity({ uid, name, department, semester, rollNumber, identifierEntered }) {
    const config = await getElectoralConfig();
    if (!config.activeVersion) {
        return {
            status: 'NO_ACTIVE_LIST',
            code: 'NO_ACTIVE_LIST',
            title: 'Registration not open yet',
            message: 'The electoral roll has not been imported by the administrator yet. Please try again later.',
        };
    }

    // Check if this Firebase account is already registered
    const existingReg = await db.collection(REGISTRATIONS_COL).doc(uid).get();
    if (existingReg.exists) {
        return {
            status: 'ALREADY_REGISTERED',
            code: 'ALREADY_REGISTERED',
            title: 'Already registered',
            message: 'This Google account has already completed Secret Santa registration.',
        };
    }

    const normId = normalizeIdentifier(identifierEntered);
    const normName = normalizeName(name);
    const normDept = normalizeDepartment(department);
    const normSem = normalizeSemester(semester);
    const normRoll = normalizeRollNumber(rollNumber);

    // 1. PRIMARY VERIFICATION: Identifier + Normalized Name on the same active electoral record
    const idSnap = await db.collection(ELECTORAL_RECORDS_COL)
        .where('normalizedIdentifier', '==', normId.normalized)
        .get();

    const activeIdMatches = idSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.importVersion === config.activeVersion);

    const primaryMatches = activeIdMatches.filter((r) => namesMatch(name, r));

    if (primaryMatches.length > 1) {
        return {
            status: 'AMBIGUOUS_MATCH',
            code: 'AMBIGUOUS_MATCH',
            title: 'Manual verification required',
            message: "We couldn't uniquely identify your record. Please contact the event administrator for assistance.",
        };
    }

    if (primaryMatches.length === 1) {
        const matched = primaryMatches[0];
        const claimDoc = await db.collection(ELECTORAL_CLAIMS_COL)
            .doc(encodeClaimDocId(matched.normalizedIdentifier))
            .get();

        if ((matched.claimed && matched.claimedByUid !== uid) || (claimDoc.exists && claimDoc.data().uid !== uid)) {
            return {
                status: 'ALREADY_REGISTERED',
                code: 'ALREADY_REGISTERED',
                title: 'Already registered',
                message: 'This user is already registered.',
            };
        }

        return {
            status: 'VERIFIED',
            code: 'VERIFIED',
            matchedRecordId: matched.id,
            matchedRecord: matched,
            activeVersion: config.activeVersion,
            identifierType: classifyIdentifierType(matched.identifier),
        };
    }

    // 2. FALLBACK VERIFICATION (only if Primary failed):
    // Requires EXACT 4-field match: normalized Name + Department + Semester + Roll Number.
    // Gender, Age, and Gmail are strictly NOT used.
    const fallbackKey = `${normName.compact}|${normDept.normalized}|${normSem.normalized}|${normRoll.normalized}`;
    const fbSnap = await db.collection(ELECTORAL_RECORDS_COL)
        .where('fallbackKey', '==', fallbackKey)
        .get();

    const fallbackMatches = fbSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.importVersion === config.activeVersion);

    if (fallbackMatches.length > 1) {
        return {
            status: 'AMBIGUOUS_MATCH',
            code: 'AMBIGUOUS_MATCH',
            title: 'Manual verification required',
            message: "We couldn't uniquely identify your record. Please contact the event administrator for assistance.",
        };
    }

    if (fallbackMatches.length === 1) {
        const matched = fallbackMatches[0];
        const claimDoc = await db.collection(ELECTORAL_CLAIMS_COL)
            .doc(encodeClaimDocId(matched.normalizedIdentifier))
            .get();

        if ((matched.claimed && matched.claimedByUid !== uid) || (claimDoc.exists && claimDoc.data().uid !== uid)) {
            return {
                status: 'ALREADY_REGISTERED',
                code: 'ALREADY_REGISTERED',
                title: 'Already registered',
                message: 'This user is already registered.',
            };
        }

        const storedType = classifyIdentifierType(matched.identifier);
        const enteredType = classifyIdentifierType(identifierEntered);

        let suggestion = 'You may have entered your Register Number instead of your Admission Number, or vice versa. Please check and try again.';
        if (storedType === 'admission_number' && enteredType !== 'admission_number') {
            suggestion = "You may have entered your Register Number (KGR/LKGR), while your electoral record uses an Admission Number (containing '/'). Please try entering your Admission Number.";
        } else if (storedType === 'register_number' && enteredType === 'admission_number') {
            suggestion = "You may have entered your Admission Number (containing '/'), while your electoral record uses a Register Number (KGR/LKGR prefix). Please try entering your Register Number.";
        }

        return {
            status: 'IDENTIFIER_MISMATCH',
            code: 'IDENTIFIER_MISMATCH',
            title: "We couldn't verify your identifier",
            message: 'Your name and other details appear to match our electoral list, but the identifier you entered does not match our records.',
            suggestion,
        };
    }

    return {
        status: 'VERIFICATION_FAILED',
        code: 'VERIFICATION_FAILED',
        title: 'Unable to verify your details',
        message: "We couldn't find a matching record. Please review your information and try again.",
    };
}

/**
 * Verify identity and atomically claim the electoral record + save registration & user documents.
 */
async function completeRegistrationTransaction({ uid, email, formData }) {
    const cleanName = cleanString(formData.name).replace(/\s+/g, ' ');
    const cleanDept = cleanString(formData.department);
    const cleanSem = cleanString(formData.semester);
    const cleanRoll = cleanString(formData.rollNumber);
    const cleanIdentifier = cleanString(formData.identifierEntered);
    const cleanGender = cleanString(formData.gender);
    const cleanMobile = cleanString(formData.mobile);

    if (!cleanName || !cleanDept || !cleanSem || !cleanRoll || !cleanIdentifier || !cleanGender || !cleanMobile) {
        return { ok: false, httpStatus: 400, code: 'VALIDATION_ERROR', message: 'All required fields must be filled out.' };
    }

    if (!validateMobile(cleanMobile)) {
        return { ok: false, httpStatus: 400, code: 'INVALID_MOBILE', message: 'Please enter a valid 10-digit mobile number.' };
    }

    const verification = await verifyStudentIdentity({
        uid,
        name: cleanName,
        department: cleanDept,
        semester: cleanSem,
        rollNumber: cleanRoll,
        identifierEntered: cleanIdentifier,
    });

    if (verification.status !== 'VERIFIED') {
        const httpStatus = verification.status === 'ALREADY_REGISTERED' || verification.status === 'ALREADY_CLAIMED' ? 409 : 400;
        return {
            ok: false,
            httpStatus,
            ...verification,
        };
    }

    const { matchedRecordId, matchedRecord, activeVersion } = verification;
    const recordType = classifyIdentifierType(matchedRecord.identifier);
    const admissionNumber = recordType === 'admission_number' ? matchedRecord.identifier : null;
    const registerNumber = recordType === 'register_number' ? matchedRecord.identifier : null;

    const regRef = db.collection(REGISTRATIONS_COL).doc(uid);
    const userRef = db.collection(USERS_COL).doc(uid);
    const recordRef = db.collection(ELECTORAL_RECORDS_COL).doc(matchedRecordId);
    const claimRef = db.collection(ELECTORAL_CLAIMS_COL).doc(encodeClaimDocId(matchedRecord.normalizedIdentifier));

    try {
        await db.runTransaction(async (tx) => {
            const [regSnap, recordSnap, claimSnap] = await Promise.all([
                tx.get(regRef),
                tx.get(recordRef),
                tx.get(claimRef),
            ]);

            if (regSnap.exists) {
                const err = new Error('This Google account is already registered.');
                err.code = 'ALREADY_REGISTERED';
                throw err;
            }

            if (!recordSnap.exists || recordSnap.data().importVersion !== activeVersion) {
                const err = new Error('Active electoral record is no longer available. Please retry verification.');
                err.code = 'RECORD_UNAVAILABLE';
                throw err;
            }

            const recordData = recordSnap.data();
            if (recordData.claimed && recordData.claimedByUid !== uid) {
                const err = new Error('This account or student record has already been registered.');
                err.code = 'ALREADY_CLAIMED';
                throw err;
            }

            if (claimSnap.exists && claimSnap.data().uid !== uid) {
                const err = new Error('This account or student record has already been registered.');
                err.code = 'ALREADY_CLAIMED';
                throw err;
            }

            const now = FieldValue.serverTimestamp();

            tx.set(recordRef, {
                claimed: true,
                claimedByUid: uid,
                claimedAt: now,
            }, { merge: true });

            tx.set(claimRef, {
                uid,
                electoralRecordId: matchedRecordId,
                normalizedIdentifier: matchedRecord.normalizedIdentifier,
                importVersion: activeVersion,
                claimedAt: now,
            });

            tx.set(regRef, {
                uid,
                email,
                name: cleanName,
                department: normalizeDepartment(cleanDept).original,
                semester: normalizeSemester(cleanSem).normalized,
                rollNumber: normalizeRollNumber(cleanRoll).original,
                identifierEntered: cleanIdentifier,
                admissionNumber,
                registerNumber,
                gender: cleanGender,
                mobile: cleanMobile,
                verified: true,
                verificationMethod: 'electoral_primary',
                electoralRecordId: matchedRecordId,
                electoralListVersion: activeVersion,
                verifiedAt: now,
                registered: true,
                createdAt: now,
                updatedAt: now,
            });

            tx.set(userRef, {
                uid,
                email,
                name: cleanName,
                department: normalizeDepartment(cleanDept).original,
                semester: normalizeSemester(cleanSem).normalized,
                rollNumber: normalizeRollNumber(cleanRoll).original,
                identifierEntered: cleanIdentifier,
                admissionNumber,
                registerNumber,
                gender: cleanGender,
                mobile: cleanMobile,
                role: 'student',
                approved: true,
                isVerified: true,
                detailsCompleted: true,
                verified: true,
                verificationMethod: 'electoral_primary',
                electoralRecordId: matchedRecordId,
                electoralListVersion: activeVersion,
                verifiedAt: now,
                progress: {
                    gift_ready: false,
                    gift_delivered: false,
                    gift_received: false,
                },
                paired_to: null,
                createdAt: now,
                updatedAt: now,
            });
        });

        console.log(`[REGISTRATION] Atomic registration completed for uid=${uid}, version=${activeVersion}`);

        const savedUserSnap = await userRef.get();
        const savedRegSnap = await regRef.get();

        return {
            ok: true,
            user: { _id: savedUserSnap.id, ...savedUserSnap.data() },
            registration: { _id: savedRegSnap.id, ...savedRegSnap.data() },
        };
    } catch (error) {
            if (error.code === 'ALREADY_REGISTERED' || error.code === 'ALREADY_CLAIMED') {
            return {
                ok: false,
                httpStatus: 409,
                code: 'ALREADY_REGISTERED',
                status: 'ALREADY_REGISTERED',
                title: 'Already registered',
                message: 'This user is already registered.',
            };
        }
        if (error.code === 'RECORD_UNAVAILABLE') {
            return {
                ok: false,
                httpStatus: 409,
                code: 'RECORD_UNAVAILABLE',
                message: error.message,
            };
        }
        throw error;
    }
}

/**
 * Remove the active electoral roll and reset electoral configuration.
 */
async function removeActiveElectoralList() {
    const recordsSnap = await db.collection(ELECTORAL_RECORDS_COL).get();
    if (!recordsSnap.empty) {
        await deleteDocsInBatches(recordsSnap.docs);
    }

    const stagingSnap = await db.collection(ELECTORAL_STAGING_COL).get();
    if (!stagingSnap.empty) {
        await deleteDocsInBatches(stagingSnap.docs);
    }

    const activeImports = await db.collection(ELECTORAL_IMPORTS_COL)
        .where('isActive', '==', true)
        .get();
    if (!activeImports.empty) {
        const batch = db.batch();
        activeImports.forEach((doc) => {
            batch.update(doc.ref, { status: 'removed', isActive: false });
        });
        await batch.commit();
    }

    await db.collection(SETTINGS_COL).doc(ELECTORAL_CONFIG_DOC).set({
        activeVersion: 0,
        activeImportId: null,
        activeFileName: null,
        activeTotalRecords: 0,
        activeUploadedAt: null,
        activeActivatedAt: null,
        availableDepartments: [],
        availableSemesters: [],
        updatedAt: FieldValue.serverTimestamp(),
    });

    console.log('[ELECTORAL] Active electoral roll removed by admin.');
    return { message: 'Active electoral roll removed successfully.' };
}

module.exports = {
    encodeClaimDocId,
    getElectoralConfig,
    stageElectoralImport,
    activateElectoralImport,
    cancelElectoralImport,
    removeActiveElectoralList,
    getElectoralStatus,
    verifyStudentIdentity,
    completeRegistrationTransaction,
};
