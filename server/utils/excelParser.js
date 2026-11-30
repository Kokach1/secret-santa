const XLSX = require('xlsx');
const {
    cleanString,
    normalizeName,
    normalizeIdentifier,
    normalizeDepartment,
    normalizeSemester,
    normalizeRollNumber,
    classifyIdentifierType,
} = require('./electoral');

const HEADER_MATCHERS = {
    serialNumber: [/^sl\.?\s*no\.?$/i, /^s\.?\s*no\.?$/i, /^serial(\s*number)?$/i, /^sno$/i],
    rollNumber: [/^roll(\s*no\.?|\s*number)?$/i, /^rollno$/i],
    identifier: [
        /ktu/i,
        /admn/i,
        /admission/i,
        /register/i,
        /identifier/i,
        /^reg\.?\s*no\.?$/i,
        /^id$/i,
    ],
    semester: [/^sem(ester)?$/i],
    department: [/^dept\.?$/i, /^department$/i, /^branch$/i],
    age: [/^age$/i],
    name: [/^name$/i, /^student\s*name$/i, /^full\s*name$/i],
    gender: [/^gender$/i, /^sex$/i],
};

function matchHeaderField(headerText) {
    const cleaned = cleanString(headerText);
    if (!cleaned) return null;
    for (const [field, patterns] of Object.entries(HEADER_MATCHERS)) {
        if (patterns.some((re) => re.test(cleaned))) {
            return field;
        }
    }
    return null;
}

/**
 * Select the worksheet most likely containing the electoral list.
 */
function selectElectoralSheet(workbook) {
    let bestSheetName = workbook.SheetNames[0];
    let bestScore = -1;

    for (const name of workbook.SheetNames) {
        const sheet = workbook.Sheets[name];
        if (!sheet) continue;
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
        const nonEmptyCount = rows.filter((r) => r.some((c) => cleanString(c) !== '')).length;
        if (nonEmptyCount === 0) continue;

        let score = nonEmptyCount;
        if (/electoral|roll|student|voter/i.test(name)) score += 1000;
        if (rows[0]) {
            const matchedHeaders = rows[0].filter((cell) => matchHeaderField(cell) !== null).length;
            score += matchedHeaders * 50;
        }

        if (score > bestScore) {
            bestScore = score;
            bestSheetName = name;
        }
    }

    return bestSheetName;
}

/**
 * Detect header row and map column indices either by header names or positional layout.
 */
function detectColumnMapping(rows) {
    const scanLimit = Math.min(rows.length, 10);
    for (let i = 0; i < scanLimit; i++) {
        const row = rows[i];
        if (!row || row.every((c) => cleanString(c) === '')) continue;

        const mapping = {};
        const detectedColumns = {};
        row.forEach((cell, idx) => {
            const field = matchHeaderField(cell);
            if (field && mapping[field] === undefined) {
                mapping[field] = idx;
                detectedColumns[field] = cleanString(cell);
            }
        });

        // If at least identifier + name + 2 other fields matched, treat this as header row
        const matchedCount = Object.keys(mapping).length;
        if (matchedCount >= 4 && mapping.identifier !== undefined && mapping.name !== undefined) {
            return {
                headerRowIndex: i,
                mappingMode: 'header',
                mapping,
                detectedColumns,
            };
        }
    }

    // Positional fallback when headers are absent or unrecognized
    const firstDataIdx = rows.findIndex((r) => r && r.some((c) => cleanString(c) !== ''));
    const sampleRow = firstDataIdx >= 0 ? rows[firstDataIdx] : [];
    const colCount = sampleRow.length;

    if (colCount >= 8) {
        return {
            headerRowIndex: -1,
            mappingMode: 'positional_8col',
            mapping: {
                serialNumber: 0,
                rollNumber: 1,
                identifier: 2,
                semester: 3,
                department: 4,
                age: 5,
                name: 6,
                gender: 7,
            },
            detectedColumns: {
                serialNumber: 'Col 1 (Positional)',
                rollNumber: 'Col 2 (Positional)',
                identifier: 'Col 3 (Positional)',
                semester: 'Col 4 (Positional)',
                department: 'Col 5 (Positional)',
                age: 'Col 6 (Positional)',
                name: 'Col 7 (Positional)',
                gender: 'Col 8 (Positional)',
            },
        };
    }

    return {
        headerRowIndex: -1,
        mappingMode: 'positional_7col',
        mapping: {
            serialNumber: 0,
            rollNumber: 1,
            identifier: 2,
            semester: 3,
            department: 4,
            name: 5,
            gender: 6,
        },
        detectedColumns: {
            serialNumber: 'Col 1 (Positional)',
            rollNumber: 'Col 2 (Positional)',
            identifier: 'Col 3 (Positional)',
            semester: 'Col 4 (Positional)',
            department: 'Col 5 (Positional)',
            name: 'Col 6 (Positional)',
            gender: 'Col 7 (Positional)',
        },
    };
}

/**
 * Parse an Excel buffer (.xlsx / .xls) into validated, normalized electoral records.
 */
function parseElectoralWorkbook(buffer) {
    const workbook = XLSX.read(buffer, { type: 'buffer', raw: false });
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
        throw new Error('The uploaded Excel file contains no worksheets.');
    }

    const sheetName = selectElectoralSheet(workbook);
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });

    if (!rows || rows.length === 0) {
        throw new Error('The selected worksheet is empty.');
    }

    const { headerRowIndex, mappingMode, mapping, detectedColumns } = detectColumnMapping(rows);
    const startIndex = headerRowIndex + 1;

    const validRecords = [];
    const issues = [];
    const seenIdentifiers = new Map();
    const seenIdentities = new Map();

    let totalNonEmptyRows = 0;
    let skippedEmptyRows = 0;
    let duplicateRows = 0;
    let invalidRows = 0;
    let missingFieldRows = 0;

    for (let i = startIndex; i < rows.length; i++) {
        const row = rows[i] || [];
        const excelRowNum = i + 1;

        const isEmpty = row.every((cell) => cleanString(cell) === '');
        if (isEmpty) {
            skippedEmptyRows++;
            continue;
        }

        totalNonEmptyRows++;

        const getCell = (field) => {
            const idx = mapping[field];
            return idx !== undefined ? cleanString(row[idx]) : '';
        };

        const rawSerial = getCell('serialNumber');
        const rawRoll = getCell('rollNumber');
        const rawIdentifier = getCell('identifier');
        const rawSemester = getCell('semester');
        const rawDepartment = getCell('department');
        const rawAge = getCell('age');
        const rawName = getCell('name');
        const rawGender = getCell('gender');

        // Check missing required fields for verification
        const missingFields = [];
        if (!rawIdentifier) missingFields.push('KTU ID / Admission Number');
        if (!rawName) missingFields.push('Name');
        if (!rawDepartment) missingFields.push('Department');
        if (!rawSemester) missingFields.push('Semester');
        if (!rawRoll) missingFields.push('Roll Number');

        if (missingFields.length > 0) {
            missingFieldRows++;
            if (issues.length < 200) {
                issues.push({
                    rowNumber: excelRowNum,
                    type: 'missing_fields',
                    reason: `Missing required field(s): ${missingFields.join(', ')}`,
                    identifier: rawIdentifier || '-',
                    name: rawName || '-',
                });
            }
            continue;
        }

        const normName = normalizeName(rawName);
        const normId = normalizeIdentifier(rawIdentifier);
        const normDept = normalizeDepartment(rawDepartment);
        const normSem = normalizeSemester(rawSemester);
        const normRoll = normalizeRollNumber(rawRoll);

        // Basic sanity validation for malformed rows
        if (!/[a-zA-Z]/.test(normName.original) || normId.normalized.length < 3) {
            invalidRows++;
            if (issues.length < 200) {
                issues.push({
                    rowNumber: excelRowNum,
                    type: 'invalid_row',
                    reason: 'Malformed name or identifier value',
                    identifier: rawIdentifier,
                    name: rawName,
                });
            }
            continue;
        }

        // Duplicate identifier check
        if (seenIdentifiers.has(normId.normalized)) {
            duplicateRows++;
            const firstRow = seenIdentifiers.get(normId.normalized);
            if (issues.length < 200) {
                issues.push({
                    rowNumber: excelRowNum,
                    type: 'duplicate_identifier',
                    reason: `Duplicate identifier (first seen at row ${firstRow})`,
                    identifier: rawIdentifier,
                    name: rawName,
                });
            }
            continue;
        }

        // Duplicate 4-field identity check (conflict warning)
        const identityKey = `${normName.compact}|${normDept.normalized}|${normSem.normalized}|${normRoll.normalized}`;
        if (seenIdentities.has(identityKey)) {
            duplicateRows++;
            const firstRow = seenIdentities.get(identityKey);
            if (issues.length < 200) {
                issues.push({
                    rowNumber: excelRowNum,
                    type: 'duplicate_identity',
                    reason: `Duplicate student identity (Name + Dept + Sem + Roll already seen at row ${firstRow})`,
                    identifier: rawIdentifier,
                    name: rawName,
                });
            }
            continue;
        }

        seenIdentifiers.set(normId.normalized, excelRowNum);
        seenIdentities.set(identityKey, excelRowNum);

        validRecords.push({
            serialNumber: rawSerial,
            rollNumber: normRoll.original,
            identifier: normId.original,
            identifierType: classifyIdentifierType(normId.original),
            semester: normSem.original,
            department: normDept.original,
            age: rawAge || null,
            name: normName.original,
            gender: rawGender || '',
            normalizedName: normName.normalized,
            normalizedNameCompact: normName.compact,
            normalizedIdentifier: normId.normalized,
            normalizedDepartment: normDept.normalized,
            normalizedSemester: normSem.normalized,
            normalizedRollNumber: normRoll.normalized,
            fallbackKey: identityKey,
            sourceRow: excelRowNum,
        });
    }

    return {
        sheetName,
        mappingMode,
        detectedColumns,
        summary: {
            totalRows: totalNonEmptyRows,
            validRows: validRecords.length,
            duplicateRows,
            invalidRows,
            missingFieldRows,
            skippedEmptyRows,
        },
        records: validRecords,
        previewRows: validRecords.slice(0, 25),
        issues,
    };
}

module.exports = {
    parseElectoralWorkbook,
    selectElectoralSheet,
    detectColumnMapping,
};
