const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Settings = require('../models/Settings');

// In-memory short TTL cache for global settings to reduce Firestore reads under load
let cachedSettings = null;
let cachedSettingsAt = 0;
const SETTINGS_CACHE_TTL_MS = 30 * 1000;

async function getCachedSettings() {
    const now = Date.now();
    if (cachedSettings && now - cachedSettingsAt < SETTINGS_CACHE_TTL_MS) {
        return cachedSettings;
    }
    cachedSettings = await Settings.findOne({ key: 'global_config' });
    cachedSettingsAt = now;
    return cachedSettings;
}

function invalidateSettingsCache() {
    cachedSettings = null;
    cachedSettingsAt = 0;
}

function sanitizeUserForClient(userObj) {
    if (!userObj) return null;
    const { password, password_plain, ...safe } = userObj;
    return safe;
}

// GET /student/me - Dashboard Data
router.get('/me', auth(['student', 'admin']), async (req, res) => {
    try {
        const userRaw = await User.findById(req.user.userId);
        if (!userRaw) return res.status(404).json({ message: 'User not found' });

        let user = sanitizeUserForClient({ ...userRaw });
        if (user.paired_to) {
            try {
                const child = await User.findById(user.paired_to);
                if (child) {
                    user.paired_to = {
                        name: child.name,
                        department: child.department,
                        semester: child.semester,
                        mobile: child.mobile
                    };
                }
            } catch {
                // Ignore partner lookup failure
            }
        }

        const settings = await getCachedSettings();
        const mySanta = await User.findOne({ paired_to: req.user.userId });
        const revealSantas = Boolean(settings?.reveal_santas);

        res.json({
            user,
            deadline: settings?.registration_deadline || null,
            settings: {
                registration_deadline: settings?.registration_deadline || null,
                pairing_date: settings?.pairing_date || null,
                gift_ready_deadline: settings?.gift_ready_deadline || null,
                event_date: settings?.event_date || null,
                reveal_santas: revealSantas,
            },
            pairing_done: settings?.pairing_done || false,
            reveal_santas: revealSantas,
            santa_progress: mySanta ? mySanta.progress : null,
            my_santa: revealSantas && mySanta ? {
                name: mySanta.name,
                department: mySanta.department,
                semester: mySanta.semester,
                mobile: mySanta.mobile,
            } : null,
        });
    } catch (error) {
        console.error('[STUDENT] /me error:', error.message);
        res.status(500).json({ message: 'Server error' });
    }
});

// POST /student/update-progress
router.post('/update-progress', auth(['student']), async (req, res) => {
    try {
        const { stage, status } = req.body || {};

        if (!['gift_ready', 'gift_delivered', 'gift_received'].includes(stage)) {
            return res.status(400).json({ message: 'Invalid stage' });
        }

        if (typeof status !== 'boolean') {
            return res.status(400).json({ message: 'Status must be a boolean' });
        }

        const update = {};
        update[`progress.${stage}`] = status;

        await User.findByIdAndUpdate(req.user.userId, update);

        const userRaw = await User.findById(req.user.userId);
        const user = sanitizeUserForClient({ ...userRaw });
        if (user.paired_to) {
            try {
                const child = await User.findById(user.paired_to);
                if (child) {
                    user.paired_to = {
                        name: child.name,
                        department: child.department,
                        semester: child.semester,
                        mobile: child.mobile
                    };
                }
            } catch {
                // Ignore partner lookup failure
            }
        }
        res.json(user);
    } catch (error) {
        console.error('[STUDENT] /update-progress error:', error.message);
        res.status(500).json({ message: 'Server error' });
    }
});

router.invalidateSettingsCache = invalidateSettingsCache;

module.exports = router;
