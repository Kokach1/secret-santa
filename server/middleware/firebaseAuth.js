const { admin } = require('../config/firebase');

/**
 * Verifies a Firebase ID Token passed in the Authorization: Bearer <token> header.
 * Populates req.firebaseUser with trusted UID and email from Firebase Auth.
 */
async function firebaseAuth(req, res, next) {
    try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

        if (!token) {
            return res.status(401).json({ message: 'Google authentication token is required' });
        }

        const decoded = await admin.auth().verifyIdToken(token, true);
        if (!decoded || !decoded.uid || !decoded.email) {
            return res.status(401).json({ message: 'Authenticated Google account with valid email is required' });
        }

        req.firebaseUser = {
            uid: decoded.uid,
            email: decoded.email.toLowerCase(),
            name: decoded.name || '',
            emailVerified: Boolean(decoded.email_verified),
            provider: decoded.firebase?.sign_in_provider || 'google.com',
        };

        next();
    } catch (error) {
        console.warn('[SECURITY] Firebase ID token verification failed:', error.code || error.message);
        return res.status(401).json({ message: 'Invalid or expired Google authentication session. Please sign in again.' });
    }
}

module.exports = firebaseAuth;
