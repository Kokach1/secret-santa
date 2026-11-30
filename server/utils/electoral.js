/**
 * Normalization, classification, and validation helpers for Electoral Roll & Student Registration.
 */

const DEPARTMENT_ALIASES = {
    'ECE': 'EC',
    'ELECTRONICS AND COMMUNICATION': 'EC',
    'ELECTRONICS & COMMUNICATION': 'EC',
    'ELECTRONICS AND COMMUNICATION ENGINEERING': 'EC',
    'CIVIL': 'CE',
    'CIVIL ENGINEERING': 'CE',
    'ELECTRICAL': 'EEE',
    'ELECTRICAL AND ELECTRONICS': 'EEE',
    'ELECTRICAL AND ELECTRONICS ENGINEERING': 'EEE',
    'MASTER OF COMPUTER APPLICATIONS': 'MCA',
};

/**
 * Clean surrounding whitespace and apply NFKC Unicode normalization.
 */
function cleanString(value) {
    if (value === null || value === undefined) return '';
    return String(value).normalize('NFKC').trim();
}

/**
 * Normalize a full name for conservative comparison while preserving original formatting.
 * - `normalized`: lowercase, single spaces
 * - `compact`: lowercase, no spaces (handles joined parts like "JeswinJoy" vs "Jeswin Joy")
 */
function normalizeName(value) {
    const original = cleanString(value).replace(/\s+/g, ' ');
    const normalized = original.toLowerCase();
    const compact = normalized.replace(/\s+/g, '');
    return { original, normalized, compact };
}

/**
 * Conservative name comparison:
 * Matches exact normalized names or space-joined variants.
 * Does NOT perform unrestricted fuzzy matching.
 */
function namesMatch(inputName, record) {
    const normInput = normalizeName(inputName);
    if (!normInput.compact || !record) return false;

    const recordNorm = record.normalizedName || normalizeName(record.name).normalized;
    const recordCompact = record.normalizedNameCompact || normalizeName(record.name).compact;

    return normInput.normalized === recordNorm || normInput.compact === recordCompact;
}

/**
 * Normalize KTU ID / Admission Number / Register Number without stripping slashes or leading zeros.
 */
function normalizeIdentifier(value) {
    const original = cleanString(value);
    // Remove harmless internal whitespace while keeping slashes and leading zeros intact.
    const normalized = original.replace(/\s+/g, '').toUpperCase();
    return { original, normalized };
}

/**
 * Classify identifier format for informational hints and metadata.
 * - Register Numbers contain slashes (e.g., 26/104/CE/KGR).
 * - Admission Numbers typically start with KGR or LKGR (e.g., KGR25CE024, LKGR25CE024).
 */
function classifyIdentifierType(value) {
    const { normalized } = normalizeIdentifier(value);
    if (!normalized) return 'unknown';
    if (normalized.includes('/')) return 'register_number';
    if (/^L?KGR[A-Z0-9]+$/i.test(normalized)) return 'admission_number';
    return 'unknown';
}

/**
 * Normalize department code using safe, unambiguous aliases only.
 */
function normalizeDepartment(value) {
    const original = cleanString(value).replace(/\s+/g, ' ');
    const upper = original.toUpperCase();
    const normalized = DEPARTMENT_ALIASES[upper] || upper;
    return { original, normalized };
}

/**
 * Normalize semester values (e.g., "S7", "s7", "7", "Semester 7" -> "S7").
 */
function normalizeSemester(value) {
    const original = cleanString(value);
    const upper = original.toUpperCase();
    const match = upper.match(/^(?:SEM(?:ESTER)?\s*)?S?\s*([1-8])$/i);
    const normalized = match ? `S${match[1]}` : upper.replace(/\s+/g, '');
    return { original, normalized };
}

/**
 * Normalize roll number as a string, preserving leading zeros.
 */
function normalizeRollNumber(value) {
    const original = cleanString(value);
    const normalized = original.replace(/\s+/g, '').toUpperCase();
    return { original, normalized };
}

/**
 * Validate mobile number format (10 digits, optional +country code).
 */
function validateMobile(value) {
    const cleaned = cleanString(value);
    const digitsOnly = cleaned.replace(/[\s\-()]/g, '');
    return /^\+?\d{10,15}$/.test(digitsOnly);
}

module.exports = {
    cleanString,
    normalizeName,
    namesMatch,
    normalizeIdentifier,
    classifyIdentifierType,
    normalizeDepartment,
    normalizeSemester,
    normalizeRollNumber,
    validateMobile,
};
