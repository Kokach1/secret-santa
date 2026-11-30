/**
 * Lightweight in-memory sliding-window rate limiter to protect verification and registration endpoints
 * against enumeration and brute-force abuse without external paid services.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, maxRequests = 20, keyPrefix = 'rl' } = {}) {
    const store = new Map();

    // Periodic cleanup of stale entries
    setInterval(() => {
        const now = Date.now();
        for (const [key, timestamps] of store.entries()) {
            const valid = timestamps.filter((t) => now - t < windowMs);
            if (valid.length === 0) {
                store.delete(key);
            } else {
                store.set(key, valid);
            }
        }
    }, Math.min(windowMs, 5 * 60 * 1000)).unref();

    return (req, res, next) => {
        const identifier = req.firebaseUser?.uid || req.ip || 'anonymous';
        const key = `${keyPrefix}:${identifier}`;
        const now = Date.now();

        const timestamps = (store.get(key) || []).filter((t) => now - t < windowMs);
        if (timestamps.length >= maxRequests) {
            return res.status(429).json({
                code: 'RATE_LIMITED',
                message: 'Too many verification attempts. Please wait a few minutes before trying again.',
            });
        }

        timestamps.push(now);
        store.set(key, timestamps);
        next();
    };
}

module.exports = { createRateLimiter };
