const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Settings = require('../models/Settings');
const { db } = require('../config/firebase');
const firebaseAuth = require('../middleware/firebaseAuth');
const { createRateLimiter } = require('../middleware/rateLimit');
const { cleanString, validateMobile } = require('../utils/electoral');
const {
    getElectoralConfig,
    verifyStudentIdentity,
    completeRegistrationTransaction,
} = require('../services/electoralService');
const { getPublicKeyInfo, decryptAdminPayload } = require('../utils/adminCrypto');

const verifyRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 25,
    keyPrefix: 'verify',
});

const loginRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    keyPrefix: 'admin_login',
});

const DEFAULT_TERMS_TEXT = `Secret Santa CEK — Terms & Conditions

1. Eligibility: Only bona fide students listed in the official college electoral roll may participate.
2. Accurate Details: You must provide accurate personal and contact details so your Secret Santa can reach or deliver your gift.
3. One Account Per Student: Duplicate registrations or claiming another student's identity is strictly prohibited.
4. Gift Commitment: Once paired, you agree to prepare and deliver a thoughtful gift within the announced event timeline.
5. Respect & Conduct: Maintain a friendly, respectful campus spirit throughout the Secret Santa event.`;

// GET /auth/terms
router.get('/terms', async (req, res) => {
    try {
        const doc = await db.collection('settings').doc('terms_config').get();
        if (!doc.exists) {
            return res.json({ content: DEFAULT_TERMS_TEXT, updatedAt: null });
        }
        const data = doc.data();
        res.json({ content: data.content || DEFAULT_TERMS_TEXT, updatedAt: data.updatedAt || null });
    } catch (error) {
        console.error('[AUTH] Failed to fetch terms:', error.message);
        res.json({ content: DEFAULT_TERMS_TEXT, updatedAt: null });
    }
});

// GET /auth/registration-options
// Returns non-sensitive dropdown options (departments & semesters) from active electoral roll
router.get('/registration-options', async (req, res) => {
    try {
        const [config, globalSettings] = await Promise.all([
            getElectoralConfig(),
            Settings.findOne({ key: 'global_config' }),
        ]);
        const defaultDepartments = ['CE', 'CSA', 'CSB', 'EC', 'EEE', 'EL', 'MCA'];
        const defaultSemesters = ['S1', 'S3', 'S5', 'S7'];

        res.json({
            hasActiveList: Boolean(config.activeVersion),
            activeVersion: config.activeVersion || 0,
            registrationClosed: Boolean(globalSettings?.registration_closed),
            departments: config.availableDepartments?.length ? config.availableDepartments : defaultDepartments,
            semesters: config.availableSemesters?.length ? config.availableSemesters : defaultSemesters,
        });
    } catch (error) {
        console.error('[AUTH] Failed to fetch registration options:', error.message);
        res.status(500).json({ message: 'Failed to load registration options' });
    }
});

// POST /auth/google-session
// Verifies Firebase Google ID token and checks whether student has already registered
router.post('/google-session', firebaseAuth, async (req, res) => {
    try {
        const { uid, email, name } = req.firebaseUser;

        const regSnap = await db.collection('registrations').doc(uid).get();
        if (regSnap.exists) {
            const registration = { _id: regSnap.id, ...regSnap.data() };
            let user = await User.findById(uid);

            // Ensure User document exists for Secret Santa pairing/dashboard
            if (!user) {
                user = {
                    _id: uid,
                    uid,
                    email,
                    name: registration.name,
                    department: registration.department,
                    semester: registration.semester,
                    mobile: registration.mobile,
                    role: 'student',
                    approved: true,
                    isVerified: true,
                    detailsCompleted: true,
                };
            }

            const token = jwt.sign(
                { userId: user._id, uid, role: user.role || 'student' },
                process.env.JWT_SECRET,
                { expiresIn: '7d' }
            );

            return res.json({
                registered: true,
                token,
                user: {
                    id: user._id,
                    uid,
                    email: user.email,
                    name: user.name,
                    role: user.role || 'student',
                    department: user.department,
                    semester: user.semester,
                    isVerified: true,
                    detailsCompleted: true,
                },
                registration: {
                    verified: Boolean(registration.verified),
                    electoralListVersion: registration.electoralListVersion,
                },
            });
        }

        const globalSettings = await Settings.findOne({ key: 'global_config' });
        if (globalSettings?.registration_closed) {
            return res.status(403).json({
                registered: false,
                registrationClosed: true,
                message: 'Registration is currently closed by the administrator. Only existing registered users can sign in.',
            });
        }

        return res.json({
            registered: false,
            registrationClosed: false,
            authUser: {
                uid,
                email,
                displayName: name || '',
            },
        });
    } catch (error) {
        console.error('[AUTH] Google session check failed:', error.message);
        res.status(500).json({ message: 'Failed to verify Google session' });
    }
});

// POST /auth/verify-identity
// Step 3-6: Verify student identity against active electoral list in Firebase
router.post('/verify-identity', firebaseAuth, verifyRateLimiter, async (req, res) => {
    try {
        const globalSettings = await Settings.findOne({ key: 'global_config' });
        if (globalSettings?.registration_closed) {
            return res.status(403).json({
                verified: false,
                code: 'REGISTRATION_CLOSED',
                status: 'REGISTRATION_CLOSED',
                title: 'Registration Closed',
                message: 'Registration has been closed by the administrator.',
            });
        }

        const { uid } = req.firebaseUser;
        const { name, department, semester, rollNumber, identifierEntered, gender, mobile } = req.body || {};

        if (
            !cleanString(name) ||
            !cleanString(department) ||
            !cleanString(semester) ||
            !cleanString(rollNumber) ||
            !cleanString(identifierEntered) ||
            !cleanString(gender) ||
            !cleanString(mobile)
        ) {
            return res.status(400).json({
                verified: false,
                code: 'VALIDATION_ERROR',
                title: 'Incomplete Details',
                message: 'Please fill in all required registration fields before verifying.',
            });
        }

        if (!validateMobile(mobile)) {
            return res.status(400).json({
                verified: false,
                code: 'INVALID_MOBILE',
                title: 'Invalid Mobile Number',
                message: 'Please enter a valid 10-digit mobile number.',
            });
        }

        const result = await verifyStudentIdentity({
            uid,
            name,
            department,
            semester,
            rollNumber,
            identifierEntered,
        });

        if (result.status === 'VERIFIED') {
            // Issue short-lived server-signed verification proof (UI hint only; final commit re-verifies in transaction)
            const verificationProof = jwt.sign(
                {
                    type: 'electoral_verified',
                    uid,
                    electoralRecordId: result.matchedRecordId,
                    activeVersion: result.activeVersion,
                },
                process.env.JWT_SECRET,
                { expiresIn: '15m' }
            );

            return res.json({
                verified: true,
                status: 'VERIFIED',
                code: 'VERIFIED',
                identifierType: result.identifierType,
                verificationProof,
                message: 'Identity verified against the official electoral roll.',
            });
        }

        const statusCode =
            result.status === 'ALREADY_REGISTERED' || result.status === 'ALREADY_CLAIMED'
                ? 409
                : result.status === 'NO_ACTIVE_LIST'
                    ? 503
                    : 422;

        return res.status(statusCode).json({
            verified: false,
            status: result.status,
            code: result.code,
            title: result.title,
            message: result.message,
            suggestion: result.suggestion || null,
        });
    } catch (error) {
        console.error('[AUTH] Verification error:', error.message);
        res.status(500).json({
            verified: false,
            code: 'SERVER_ERROR',
            message: 'Unable to complete verification right now. Please try again.',
        });
    }
});

// POST /auth/complete-registration
// Step 7-9: Atomically verify identity, claim electoral record, and persist student registration
router.post('/complete-registration', firebaseAuth, verifyRateLimiter, async (req, res) => {
    try {
        const globalSettings = await Settings.findOne({ key: 'global_config' });
        if (globalSettings?.registration_closed) {
            return res.status(403).json({
                ok: false,
                verified: false,
                code: 'REGISTRATION_CLOSED',
                status: 'REGISTRATION_CLOSED',
                title: 'Registration Closed',
                message: 'Registration has been closed by the administrator.',
            });
        }

        const { uid, email } = req.firebaseUser;
        const result = await completeRegistrationTransaction({
            uid,
            email,
            formData: req.body || {},
        });

        if (!result.ok) {
            return res.status(result.httpStatus || 400).json({
                verified: false,
                code: result.code,
                status: result.status,
                title: result.title,
                message: result.message,
                suggestion: result.suggestion || null,
            });
        }

        const token = jwt.sign(
            { userId: uid, uid, role: 'student' },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        return res.status(201).json({
            ok: true,
            token,
            user: {
                id: result.user._id,
                uid,
                email: result.user.email,
                name: result.user.name,
                role: result.user.role,
                department: result.user.department,
                semester: result.user.semester,
                rollNumber: result.user.rollNumber,
                isVerified: true,
                detailsCompleted: true,
            },
            registration: {
                uid: result.registration.uid,
                verified: true,
                electoralListVersion: result.registration.electoralListVersion,
            },
            message: 'Registration completed and verified!',
        });
    } catch (error) {
        console.error('[AUTH] Complete registration failed:', error.message);
        res.status(500).json({ message: 'Failed to save registration. Please try again.' });
    }
});

async function getAdminSecurityConfig() {
    const doc = await db.collection('settings').doc('admin_security').get();
    const data = doc.exists ? doc.data() : {};
    const allowedEmail = (process.env.ADMIN_ALLOWED_EMAIL || data.allowedEmail || '').trim().toLowerCase();
    const pinHash = process.env.ADMIN_PIN_HASH || data.pinHash || '';
    return { allowedEmail, pinHash };
}

// GET /auth/admin-public-key
// Returns ephemeral RSA-OAEP public key so admin PIN is encrypted client-side before transmission
router.get('/admin-public-key', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(getPublicKeyInfo());
});

// POST /auth/admin-google-check
// Step 1 of Admin Auth: Verify Google OAuth account matches the single allowed admin email
router.post('/admin-google-check', firebaseAuth, loginRateLimiter, async (req, res) => {
    try {
        const { allowedEmail } = await getAdminSecurityConfig();
        if (!allowedEmail) {
            return res.status(503).json({ message: 'Admin security configuration is not initialized.' });
        }

        if (!req.firebaseUser.emailVerified || req.firebaseUser.email !== allowedEmail) {
            return res.status(403).json({
                message: 'Access denied. This Google account is not authorized for Admin access.',
            });
        }

        return res.json({
            authorized: true,
            email: req.firebaseUser.email,
        });
    } catch (error) {
        console.error('[ADMIN AUTH] Google check error:', error.message);
        return res.status(500).json({ message: 'Server error' });
    }
});

// POST /auth/admin-pin-login
// Step 2 of Admin Auth: Verify Google OAuth AND RSA-OAEP encrypted Admin PIN
router.post('/admin-pin-login', firebaseAuth, loginRateLimiter, async (req, res) => {
    try {
        const { allowedEmail, pinHash } = await getAdminSecurityConfig();
        if (!allowedEmail || !pinHash) {
            return res.status(503).json({ message: 'Admin security configuration is not initialized.' });
        }

        if (!req.firebaseUser.emailVerified || req.firebaseUser.email !== allowedEmail) {
            return res.status(403).json({
                message: 'Access denied. Unauthorized Google account.',
            });
        }

        const { encryptedPayload } = req.body || {};
        if (!encryptedPayload) {
            return res.status(400).json({ message: 'Encrypted PIN is required. Please try again.' });
        }

        let pin;
        try {
            const decrypted = decryptAdminPayload(encryptedPayload);
            pin = decrypted.password;
        } catch (decryptErr) {
            return res.status(400).json({
                code: 'KEY_EXPIRED_OR_INVALID',
                message: decryptErr.message || 'Invalid encrypted PIN payload. Please retry.',
            });
        }

        if (!pin) {
            return res.status(400).json({ message: 'Admin PIN is required.' });
        }

        const isValidPin = await bcrypt.compare(pin, pinHash);
        if (!isValidPin) {
            return res.status(401).json({ message: 'Invalid Admin PIN.' });
        }

        const token = jwt.sign(
            { userId: req.firebaseUser.uid, email: allowedEmail, role: 'admin' },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        return res.json({
            token,
            user: {
                id: req.firebaseUser.uid,
                email: allowedEmail,
                name: req.firebaseUser.name || 'Admin',
                role: 'admin',
                isVerified: true,
                detailsCompleted: true,
            },
        });
    } catch (error) {
        console.error('[ADMIN AUTH] PIN login error:', error.message);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Legacy password login disabled in favor of Google OAuth + PIN
router.post('/login', (req, res) => {
    res.status(410).json({ message: 'Password login is disabled. Admin login requires Google OAuth + PIN.' });
});

// Legacy endpoints disabled to prevent bypassing electoral verification
router.post('/register', (req, res) => {
    res.status(410).json({ message: 'Password registration is disabled. Please sign in with Google.' });
});

router.post('/complete-profile', (req, res) => {
    res.status(410).json({ message: 'Legacy profile completion is disabled. Please complete electoral verification.' });
});

module.exports = router;
