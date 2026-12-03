const { admin } = require('../config/firebase');

function makeTestUid(email) {
    return `email_${Buffer.from(email, 'utf8').toString('base64url')}`;
}

/**
 * Supports verified Firebase Bearer ID tokens and, while OAuth is paused for testing,
 * `x-test-email` header / email body field.
 */
async function firebaseAuth(req, res, next) {
    try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

        if (token) {
            const decoded = await admin.auth().verifyIdToken(token, true);
            if (!decoded || !decoded.uid || !decoded.email) {
                return res.status(401).json({ message: 'Authenticated Google account with valid email is required.' });
            }

            req.firebaseUser = {
                uid: decoded.uid,
                email: decoded.email.toLowerCase(),
                name: decoded.name || '',
                emailVerified: Boolean(decoded.email_verified),
                provider: decoded.firebase?.sign_in_provider || 'google.com',
            };
            return next();
        }

        // OAuth paused for testing: accept email directly without Google OAuth
        const rawEmail = req.headers['x-test-email'] || req.body?.email || '';
        const email = String(rawEmail).trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(401).json({ message: 'Please enter a valid email address.' });
        }

        req.firebaseUser = {
            uid: makeTestUid(email),
            email,
            name: '',
            emailVerified: true,
            provider: 'email_testing',
        };
        return next();
    } catch (error) {
        console.warn('[SECURITY] Auth verification failed:', error.code || error.message);
        return res.status(401).json({ message: 'Invalid or expired session. Please sign in again.' });
    }
}

module.exports = firebaseAuth;
