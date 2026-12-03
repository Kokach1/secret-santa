const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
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
        const config = await getElectoralConfig();
        const defaultDepartments = ['CE', 'CSA', 'CSB', 'EC', 'EEE', 'EL', 'MCA'];
        const defaultSemesters = ['S1', 'S3', 'S5', 'S7'];

        res.json({
            hasActiveList: Boolean(config.activeVersion),
            activeVersion: config.activeVersion || 0,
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

        return res.json({
            registered: false,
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

// GET /auth/admin-public-key
// Returns ephemeral RSA-OAEP public key so admin credentials are encrypted client-side before transmission
router.get('/admin-public-key', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(getPublicKeyInfo());
});

// POST /auth/login (Encrypted Admin login only; students use Firebase Google Sign-In)
router.post('/login', loginRateLimiter, async (req, res) => {
    try {
        const { encryptedPayload } = req.body || {};
        if (!encryptedPayload) {
            return res.status(400).json({ message: 'Encrypted credentials are required. Please refresh and try again.' });
        }

        let email;
        let password;
        try {
            const decrypted = decryptAdminPayload(encryptedPayload);
            email = decrypted.email;
            password = decrypted.password;
        } catch (decryptErr) {
            return res.status(400).json({
                code: 'KEY_EXPIRED_OR_INVALID',
                message: decryptErr.message || 'Invalid encrypted login payload. Please retry.',
            });
        }

        if (!email || !password) {
            return res.status(400).json({ message: 'Credentials are required' });
        }

        const user = await User.findOne({ email });
        if (!user) return res.status(401).json({ message: 'Invalid credentials' });

        if (user.role !== 'admin') {
            return res.status(403).json({
                message: 'Students must sign in using Google Authentication.',
            });
        }

        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) return res.status(401).json({ message: 'Invalid credentials' });

        const token = jwt.sign(
            { userId: user._id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            token,
            user: {
                id: user._id,
                email: user.email,
                name: user.name,
                role: user.role,
                isVerified: user.isVerified,
                detailsCompleted: user.detailsCompleted,
            },
        });
    } catch (error) {
        console.error('LOGIN CRASH:', error.message);
        res.status(500).json({ message: 'Server error' });
    }
});

// Legacy endpoints disabled to prevent bypassing electoral verification
router.post('/register', (req, res) => {
    res.status(410).json({ message: 'Password registration is disabled. Please sign in with Google.' });
});

router.post('/complete-profile', (req, res) => {
    res.status(410).json({ message: 'Legacy profile completion is disabled. Please complete electoral verification.' });
});

module.exports = router;
