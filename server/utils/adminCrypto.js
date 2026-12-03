const crypto = require('crypto');

// Generate an in-memory RSA-2048 keypair per server instance for encrypting admin login payloads
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const keyId = crypto.createHash('sha256').update(publicKey).digest('hex').slice(0, 12);

const MAX_PAYLOAD_AGE_MS = 2 * 60 * 1000; // 2 minutes anti-replay window

function getPublicKeyInfo() {
    return { publicKey, keyId };
}

/**
 * Decrypts a base64 RSA-OAEP (SHA-256) encrypted admin login payload.
 * Expected JSON inside: { email, password, ts }
 */
function decryptAdminPayload(encryptedBase64) {
    if (!encryptedBase64 || typeof encryptedBase64 !== 'string') {
        throw new Error('Encrypted credentials payload is required.');
    }

    const buffer = Buffer.from(encryptedBase64, 'base64');
    const decrypted = crypto.privateDecrypt(
        {
            key: privateKey,
            padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: 'sha256',
        },
        buffer
    );

    const parsed = JSON.parse(decrypted.toString('utf8'));
    if (!parsed || typeof parsed.email !== 'string' || typeof parsed.password !== 'string') {
        throw new Error('Malformed decrypted credentials.');
    }

    const ts = Number(parsed.ts);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > MAX_PAYLOAD_AGE_MS) {
        throw new Error('Login request expired. Please try again.');
    }

    return {
        email: parsed.email.trim(),
        password: parsed.password,
    };
}

module.exports = {
    getPublicKeyInfo,
    decryptAdminPayload,
};
