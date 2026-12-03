const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const XLSX = require('xlsx');

const { parseElectoralWorkbook } = require('../utils/excelParser');
const {
    normalizeName,
    namesMatch,
    normalizeIdentifier,
    classifyIdentifierType,
    normalizeDepartment,
    normalizeSemester,
    normalizeRollNumber,
    validateMobile,
} = require('../utils/electoral');

// ==================== 1. REAL EXCEL PARSING TESTS ====================

test('EXCEL-01 & EXCEL-02: Real CEK electoral Excel parses all 1127 records with slashes & identifiers preserved', () => {
    const filePath = path.resolve(__dirname, '../../CEK_College_Union_2026-27_Electoral_Roll_split-7bcd6c96.xlsx');
    const buffer = fs.readFileSync(filePath);
    const parsed = parseElectoralWorkbook(buffer);

    assert.equal(parsed.sheetName, 'Electoral Roll');
    assert.equal(parsed.mappingMode, 'header');
    assert.equal(parsed.summary.totalRows, 1127);
    assert.equal(parsed.summary.validRows, 1127);
    assert.equal(parsed.summary.duplicateRows, 0);
    assert.equal(parsed.summary.missingFieldRows, 0);
    assert.equal(parsed.summary.invalidRows, 0);

    // Verify first KGR record (Register Number)
    const first = parsed.records[0];
    assert.equal(first.identifier, 'KGR23CE001');
    assert.equal(first.identifierType, 'register_number');
    assert.equal(first.department, 'CE');
    assert.equal(first.semester, 'S7');
    assert.equal(first.rollNumber, '1');

    // Verify LKGR record exists and is classified as register_number
    const lkgr = parsed.records.find((r) => r.identifier.startsWith('LKGR'));
    assert.ok(lkgr, 'Should contain LKGR register number');
    assert.equal(lkgr.identifierType, 'register_number');

    // Verify slash-formatted admission number exists and slashes are preserved
    const slashRec = parsed.records.find((r) => r.identifier.includes('/'));
    assert.ok(slashRec, 'Should contain slash-formatted admission number');
    assert.equal(slashRec.identifierType, 'admission_number');
    assert.equal(slashRec.normalizedIdentifier.includes('/'), true);
});

test('EXCEL-02 & EXCEL-03: Handles 8-col positional layout, leading zeros, blank rows, duplicates, and missing fields', () => {
    // Headerless 8-column workbook per spec
    const aoa = [
        ['1', '007', 'KGR25CE024', 'S7', 'CSE', '21', 'Jeswin Joy', 'Male'],
        ['', '', '', '', '', '', '', ''], // Blank row (should skip)
        ['2', '008', 'LKGR25CE024', '7', 'CSE', '21', 'Asha Nair', 'Female'],
        ['3', '009', '26/104/CE/KGR', 's7', 'CE', '20', 'Rahul Raj', 'Male'],
        ['4', '010', 'KGR25CE024', 'S7', 'CSE', '21', 'Duplicate ID Person', 'Male'], // Duplicate identifier
        ['5', '011', '', 'S7', 'CSE', '21', 'Missing ID Person', 'Male'], // Missing identifier
        ['6', '012', '12', 'S7', 'CSE', '21', '12345', 'Male'], // Malformed name & short id
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const parsed = parseElectoralWorkbook(buf);
    assert.equal(parsed.mappingMode, 'positional_8col');
    assert.equal(parsed.summary.skippedEmptyRows, 1);
    assert.equal(parsed.summary.validRows, 3);
    assert.equal(parsed.summary.duplicateRows, 1);
    assert.equal(parsed.summary.missingFieldRows, 1);
    assert.equal(parsed.summary.invalidRows, 1);

    // Leading zeros preserved in rollNumber
    assert.equal(parsed.records[0].rollNumber, '007');
    assert.equal(parsed.records[0].age, '21');
    assert.equal(parsed.records[1].normalizedSemester, 'S7');
    assert.equal(parsed.records[2].identifier, '26/104/CE/KGR');
    assert.equal(parsed.records[2].identifierType, 'admission_number');
});

// ==================== 2. NORMALIZATION TESTS ====================

test('MATCH-02, MATCH-03, MATCH-04: Conservative name normalization & joined name parts', () => {
    const rec = {
        name: 'Jeswin Joy',
        normalizedName: normalizeName('Jeswin Joy').normalized,
        normalizedNameCompact: normalizeName('Jeswin Joy').compact,
    };

    assert.equal(namesMatch('JESWIN JOY', rec), true);
    assert.equal(namesMatch('  jeswin    joy  ', rec), true);
    assert.equal(namesMatch('JeswinJoy', rec), true);
    assert.equal(namesMatch('Jeswin', rec), false); // Never match partial single name
    assert.equal(namesMatch('Jeswin K Joy', rec), false);
});

test('Identifier, department, semester, roll number, and mobile normalization', () => {
    assert.equal(normalizeIdentifier(' kgr25ce024 ').normalized, 'KGR25CE024');
    assert.equal(normalizeIdentifier('26 / 104 / ce / kgr').normalized, '26/104/CE/KGR');
    assert.equal(classifyIdentifierType('KGR25CE024'), 'register_number');
    assert.equal(classifyIdentifierType('LKGR25CE024'), 'register_number');
    assert.equal(classifyIdentifierType('26/104/CE/KGR'), 'admission_number');

    assert.equal(normalizeSemester('s7').normalized, 'S7');
    assert.equal(normalizeSemester('7').normalized, 'S7');
    assert.equal(normalizeSemester('Semester 7').normalized, 'S7');

    assert.equal(normalizeDepartment('ece').normalized, 'EC');
    assert.equal(normalizeDepartment('csa').normalized, 'CSA');
    assert.equal(normalizeRollNumber(' 007 ').original, '007');

    assert.equal(validateMobile('9876543210'), true);
    assert.equal(validateMobile('+91 9876543210'), true);
    assert.equal(validateMobile('12345'), false);
});

// ==================== 3. SERVICE VERIFICATION & ATOMIC TRANSACTION TESTS ====================

function createMockFirestore() {
    const collections = new Map();
    let autoId = 1;

    function getCol(name) {
        if (!collections.has(name)) collections.set(name, new Map());
        return collections.get(name);
    }

    function makeDocRef(colName, id) {
        return {
            id,
            _colName: colName,
            async get() {
                const col = getCol(colName);
                const data = col.get(id);
                return {
                    id,
                    exists: data !== undefined,
                    ref: this,
                    data: () => (data ? { ...data } : undefined),
                };
            },
            async set(data, opts) {
                const col = getCol(colName);
                if (opts?.merge && col.has(id)) {
                    col.set(id, { ...col.get(id), ...data });
                } else {
                    col.set(id, { ...data });
                }
            },
            async update(data) {
                const col = getCol(colName);
                if (!col.has(id)) throw new Error('Doc not found');
                col.set(id, { ...col.get(id), ...data });
            },
            async delete() {
                getCol(colName).delete(id);
            },
        };
    }

    function makeQuery(colName, filters = []) {
        return {
            where(field, op, value) {
                return makeQuery(colName, [...filters, { field, op, value }]);
            },
            async get() {
                const col = getCol(colName);
                const docs = [];
                for (const [id, data] of col.entries()) {
                    const match = filters.every(({ field, op, value }) => {
                        if (op === '==') return data[field] === value;
                        if (op === '<') return data[field] < value;
                        return false;
                    });
                    if (match) {
                        const ref = makeDocRef(colName, id);
                        docs.push({
                            id,
                            exists: true,
                            ref,
                            data: () => ({ ...data }),
                        });
                    }
                }
                return {
                    empty: docs.length === 0,
                    size: docs.length,
                    docs,
                    forEach(fn) { docs.forEach(fn); },
                };
            },
        };
    }

    // Serialize transaction execution to mimic Firestore optimistic locking accurately
    let txLock = Promise.resolve();

    const db = {
        collection(colName) {
            return {
                doc(id) {
                    const docId = id || `doc_${autoId++}`;
                    return makeDocRef(colName, docId);
                },
                where(field, op, value) {
                    return makeQuery(colName, [{ field, op, value }]);
                },
                async get() {
                    return makeQuery(colName, []).get();
                },
            };
        },
        batch() {
            const ops = [];
            return {
                set(ref, data, opts) { ops.push(() => ref.set(data, opts)); },
                update(ref, data) { ops.push(() => ref.update(data)); },
                delete(ref) { ops.push(() => ref.delete()); },
                async commit() {
                    for (const op of ops) await op();
                },
            };
        },
        async runTransaction(fn) {
            const run = async () => {
                const txOps = [];
                const tx = {
                    async get(ref) { return ref.get(); },
                    set(ref, data, opts) { txOps.push(() => ref.set(data, opts)); },
                    update(ref, data) { txOps.push(() => ref.update(data)); },
                };
                const result = await fn(tx);
                for (const op of txOps) await op();
                return result;
            };
            const prev = txLock;
            let release;
            txLock = new Promise((r) => { release = r; });
            await prev;
            try {
                return await run();
            } finally {
                release();
            }
        },
    };

    return { db, collections };
}

test('End-to-end verification, fallback detection, and atomic duplicate prevention', async () => {
    const mock = createMockFirestore();
    const firebaseConfigPath = require.resolve('../config/firebase');
    require.cache[firebaseConfigPath] = {
        id: firebaseConfigPath,
        filename: firebaseConfigPath,
        loaded: true,
        exports: {
            db: mock.db,
            admin: {
                firestore: {
                    FieldValue: {
                        serverTimestamp: () => new Date(),
                    },
                },
            },
        },
    };

    delete require.cache[require.resolve('../services/electoralService')];
    const electoralService = require('../services/electoralService');

    // Stage & Activate synthetic workbook including ambiguous fallback pair
    const aoa = [
        ['Sl No', 'Roll No', 'KTU ID/ADMN. NO.', 'Semester', 'Department', 'Name', 'Gender'],
        ['1', '24', 'KGR25CE024', 'S7', 'CE', 'Jeswin Joy', 'Male'],
        ['2', '25', 'LKGR25CE025', 'S7', 'CE', 'Arjun Menon', 'Male'],
        ['3', '26', '26/104/CE/KGR', 'S7', 'CE', 'Meera Nair', 'Female'],
        // Ambiguous pair with identical Name, Dept, Sem, Roll
        ['4', '10', 'KGR25EC010', 'S5', 'EC', 'Abin Thomas', 'Male'],
        ['5', '10', 'LKGR25EC099', 'S5', 'EC', 'Abin Thomas', 'Male'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Electoral Roll');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const preview = await electoralService.stageElectoralImport({
        buffer: buf,
        fileName: 'test_roll.xlsx',
        adminUser: 'kokachi',
    });
    assert.equal(preview.summary.validRows, 4);
    assert.equal(preview.summary.duplicateRows, 1);

    const activated = await electoralService.activateElectoralImport({
        importId: preview.importId,
        adminUser: 'kokachi',
    });
    assert.equal(activated.activeVersion, 1);

    // Seed a second record with matching fallbackKey in DB to test FALLBACK-07 ambiguity protection
    await mock.db.collection('electoral_records').doc().set({
        serialNumber: '5',
        rollNumber: '10',
        identifier: 'LKGR25EC099',
        identifierType: 'admission_number',
        semester: 'S5',
        department: 'EC',
        name: 'Abin Thomas',
        gender: 'Male',
        normalizedName: 'abin thomas',
        normalizedNameCompact: 'abinthomas',
        normalizedIdentifier: 'LKGR25EC099',
        normalizedDepartment: 'EC',
        normalizedSemester: 'S5',
        normalizedRollNumber: '10',
        fallbackKey: 'abinthomas|EC|S5|10',
        importVersion: 1,
        claimed: false,
    });

    // MATCH-01 & MATCH-05 & MATCH-06 & MATCH-07
    const m1 = await electoralService.verifyStudentIdentity({
        uid: 'uid_jeswin',
        name: 'JESWINJOY',
        department: 'CE',
        semester: 's7',
        rollNumber: '24',
        identifierEntered: 'kgr25ce024',
    });
    assert.equal(m1.status, 'VERIFIED');

    const m2 = await electoralService.verifyStudentIdentity({
        uid: 'uid_arjun',
        name: 'Arjun Menon',
        department: 'CE',
        semester: 'S7',
        rollNumber: '25',
        identifierEntered: 'LKGR25CE025',
    });
    assert.equal(m2.status, 'VERIFIED');

    const m3 = await electoralService.verifyStudentIdentity({
        uid: 'uid_meera',
        name: 'Meera Nair',
        department: 'CE',
        semester: 'S7',
        rollNumber: '26',
        identifierEntered: '26/104/CE/KGR',
    });
    assert.equal(m3.status, 'VERIFIED');

    // FALLBACK-01: Wrong identifier type for Meera (Register style KGR instead of Admission style '/')
    const fb1 = await electoralService.verifyStudentIdentity({
        uid: 'uid_meera',
        name: 'Meera Nair',
        department: 'CE',
        semester: 'S7',
        rollNumber: '26',
        identifierEntered: 'KGR25CE026',
    });
    assert.equal(fb1.status, 'IDENTIFIER_MISMATCH');
    assert.ok(fb1.suggestion.includes('Admission Number'));

    // FALLBACK-02..05: Wrong semester, department, roll, name must NOT trigger fallback mismatch
    const fbWrongSem = await electoralService.verifyStudentIdentity({
        uid: 'uid_meera',
        name: 'Meera Nair',
        department: 'CE',
        semester: 'S5',
        rollNumber: '26',
        identifierEntered: 'KGR25CE026',
    });
    assert.equal(fbWrongSem.status, 'VERIFICATION_FAILED');

    const fbWrongDept = await electoralService.verifyStudentIdentity({
        uid: 'uid_meera',
        name: 'Meera Nair',
        department: 'CSA',
        semester: 'S7',
        rollNumber: '26',
        identifierEntered: 'KGR25CE026',
    });
    assert.equal(fbWrongDept.status, 'VERIFICATION_FAILED');

    const fbWrongRoll = await electoralService.verifyStudentIdentity({
        uid: 'uid_meera',
        name: 'Meera Nair',
        department: 'CE',
        semester: 'S7',
        rollNumber: '99',
        identifierEntered: 'KGR25CE026',
    });
    assert.equal(fbWrongRoll.status, 'VERIFICATION_FAILED');

    // FALLBACK-07: Multiple records matching 4 fallback attributes must return AMBIGUOUS_MATCH
    const fbAmbiguous = await electoralService.verifyStudentIdentity({
        uid: 'uid_abin',
        name: 'Abin Thomas',
        department: 'EC',
        semester: 'S5',
        rollNumber: '10',
        identifierEntered: 'WRONG123',
    });
    assert.equal(fbAmbiguous.status, 'AMBIGUOUS_MATCH');

    // REG-04: Two accounts attempting to claim the exact same electoral record simultaneously
    const [claimA, claimB] = await Promise.all([
        electoralService.completeRegistrationTransaction({
            uid: 'uid_race_1',
            email: 'race1@gmail.com',
            formData: {
                name: 'Jeswin Joy',
                department: 'CE',
                semester: 'S7',
                rollNumber: '24',
                identifierEntered: 'KGR25CE024',
                gender: 'Male',
                mobile: '9876543210',
            },
        }),
        electoralService.completeRegistrationTransaction({
            uid: 'uid_race_2',
            email: 'race2@gmail.com',
            formData: {
                name: 'Jeswin Joy',
                department: 'CE',
                semester: 'S7',
                rollNumber: '24',
                identifierEntered: 'KGR25CE024',
                gender: 'Male',
                mobile: '9876543211',
            },
        }),
    ]);

    const okCount = [claimA, claimB].filter((r) => r.ok).length;
    const failCount = [claimA, claimB].filter((r) => !r.ok).length;
    assert.equal(okCount, 1, 'Exactly one concurrent claim must succeed');
    assert.equal(failCount, 1, 'Second concurrent claim must fail');

    // REG-03: Duplicate submission by the already-registered UID must fail
    const dupUid = await electoralService.completeRegistrationTransaction({
        uid: 'uid_race_1',
        email: 'race1@gmail.com',
        formData: {
            name: 'Arjun Menon',
            department: 'CE',
            semester: 'S7',
            rollNumber: '25',
            identifierEntered: 'LKGR25CE025',
            gender: 'Male',
            mobile: '9876543210',
        },
    });
    assert.equal(dupUid.ok, false);
    assert.equal(dupUid.httpStatus, 409);

    // Different email / UID trying to verify the same already-registered student must return ALREADY_REGISTERED
    const dupOtherEmail = await electoralService.verifyStudentIdentity({
        uid: 'uid_different_email',
        name: 'Jeswin Joy',
        department: 'CE',
        semester: 'S7',
        rollNumber: '24',
        identifierEntered: 'KGR25CE024',
    });
    assert.equal(dupOtherEmail.status, 'ALREADY_REGISTERED');
    assert.equal(dupOtherEmail.message, 'This user is already registered.');

    // Admin removing active electoral roll resets activeVersion to 0
    await electoralService.removeActiveElectoralList();
    const afterRemoveConfig = await electoralService.getElectoralConfig();
    assert.equal(afterRemoveConfig.activeVersion, 0);
});

test('RSA-OAEP admin credential encryption, decryption, and replay protection', () => {
    const crypto = require('node:crypto');
    const { getPublicKeyInfo, decryptAdminPayload } = require('../utils/adminCrypto');
    const { publicKey } = getPublicKeyInfo();

    // Valid encrypted payload
    const validPlain = JSON.stringify({ email: 'kokachi', password: 'StrongPassword123!', ts: Date.now() });
    const encrypted = crypto.publicEncrypt(
        { key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        Buffer.from(validPlain, 'utf8')
    ).toString('base64');

    const decrypted = decryptAdminPayload(encrypted);
    assert.equal(decrypted.email, 'kokachi');
    assert.equal(decrypted.password, 'StrongPassword123!');

    // Expired timestamp must be rejected (anti-replay)
    const stalePlain = JSON.stringify({ email: 'kokachi', password: 'StrongPassword123!', ts: Date.now() - 5 * 60 * 1000 });
    const staleEncrypted = crypto.publicEncrypt(
        { key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        Buffer.from(stalePlain, 'utf8')
    ).toString('base64');

    assert.throws(() => decryptAdminPayload(staleEncrypted), /expired/i);
});
