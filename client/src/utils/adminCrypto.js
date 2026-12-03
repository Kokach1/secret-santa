import API_URL from '../config';

function pemToArrayBuffer(pem) {
    const base64 = pem
        .replace(/-----BEGIN PUBLIC KEY-----/g, '')
        .replace(/-----END PUBLIC KEY-----/g, '')
        .replace(/\s+/g, '');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

/**
 * Fetches the server's RSA-OAEP public key and encrypts the admin credentials payload
 * using the browser Web Crypto API before sending it over the network.
 */
export async function encryptAdminCredentials({ email, password }) {
    if (!window.crypto?.subtle) {
        throw new Error('Secure Web Crypto API is required (use HTTPS or localhost).');
    }

    const keyRes = await fetch(`${API_URL}/auth/admin-public-key`, {
        cache: 'no-store',
    });
    if (!keyRes.ok) {
        throw new Error('Failed to obtain encryption key from server.');
    }

    const { publicKey: publicKeyPem } = await keyRes.json();
    const keyBuffer = pemToArrayBuffer(publicKeyPem);

    const cryptoKey = await window.crypto.subtle.importKey(
        'spki',
        keyBuffer,
        { name: 'RSA-OAEP', hash: 'SHA-256' },
        false,
        ['encrypt']
    );

    const payloadBytes = new TextEncoder().encode(
        JSON.stringify({
            email: String(email || '').trim(),
            password: String(password || ''),
            ts: Date.now(),
        })
    );

    const encryptedBuffer = await window.crypto.subtle.encrypt(
        { name: 'RSA-OAEP' },
        cryptoKey,
        payloadBytes
    );

    return arrayBufferToBase64(encryptedBuffer);
}
