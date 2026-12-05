const express = require('express');
const router = express.Router();
const multer = require('multer');
const bcrypt = require('bcryptjs');
const auth = require('../middleware/auth');
const User = require('../models/User');
const Settings = require('../models/Settings');
const studentRoutes = require('./student');
const { db } = require('../config/firebase');
const { decryptAdminPayload } = require('../utils/adminCrypto');
const {
    stageElectoralImport,
    activateElectoralImport,
    cancelElectoralImport,
    removeActiveElectoralList,
    getElectoralStatus,
    encodeClaimDocId,
    getElectoralConfig,
} = require('../services/electoralService');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
    fileFilter: (req, file, cb) => {
        const name = (file.originalname || '').toLowerCase();
        if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
            cb(null, true);
        } else {
            cb(new Error('Only .xlsx and .xls Excel files are supported.'));
        }
    },
});

// ==================== ELECTORAL LIST MANAGEMENT ====================

// GET /admin/electoral/status
router.get('/electoral/status', auth(['admin']), async (req, res) => {
    try {
        const status = await getElectoralStatus();
        res.json(status);
    } catch (error) {
        console.error('[ADMIN] Electoral status error:', error);
        res.status(500).json({ message: 'Failed to load electoral list status' });
    }
});

// POST /admin/electoral/preview
router.post('/electoral/preview', auth(['admin']), (req, res) => {
    upload.single('file')(req, res, async (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({ message: uploadErr.message || 'Invalid file upload' });
        }

        if (!req.file || !req.file.buffer) {
            return res.status(400).json({ message: 'Please attach an Excel (.xlsx or .xls) file.' });
        }

        try {
            const preview = await stageElectoralImport({
                buffer: req.file.buffer,
                fileName: req.file.originalname,
                adminUser: req.user.userId || 'admin',
            });
            res.json(preview);
        } catch (error) {
            console.error('[ADMIN] Electoral preview error:', error);
            res.status(400).json({ message: error.message || 'Failed to parse Excel file' });
        }
    });
});

// POST /admin/electoral/activate
router.post('/electoral/activate', auth(['admin']), async (req, res) => {
    try {
        const { importId } = req.body || {};
        if (!importId) {
            return res.status(400).json({ message: 'importId is required' });
        }

        const result = await activateElectoralImport({
            importId,
            adminUser: req.user.userId || 'admin',
        });
        res.json({
            message: `Electoral list v${result.activeVersion} activated with ${result.importedRows} records.`,
            ...result,
        });
    } catch (error) {
        console.error('[ADMIN] Electoral activate error:', error);
        res.status(400).json({ message: error.message || 'Failed to activate electoral list' });
    }
});

// POST /admin/electoral/cancel
router.post('/electoral/cancel', auth(['admin']), async (req, res) => {
    try {
        const { importId } = req.body || {};
        if (!importId) {
            return res.status(400).json({ message: 'importId is required' });
        }
        const result = await cancelElectoralImport({ importId });
        res.json(result);
    } catch (error) {
        console.error('[ADMIN] Electoral cancel error:', error);
        res.status(500).json({ message: 'Failed to cancel staged import' });
    }
});

// GET /admin/electoral/search?q=... (Admin-only lookup for manual review cases)
router.get('/electoral/search', auth(['admin']), async (req, res) => {
    try {
        const q = String(req.query.q || '').trim().toLowerCase();
        if (!q || q.length < 2) {
            return res.json({ records: [] });
        }
        const config = await getElectoralConfig();
        if (!config.activeVersion) {
            return res.json({ records: [] });
        }

        const snap = await db.collection('electoral_records')
            .where('importVersion', '==', config.activeVersion)
            .get();

        const matches = [];
        snap.forEach((doc) => {
            const d = doc.data();
            if (
                (d.normalizedName && d.normalizedName.includes(q)) ||
                (d.normalizedIdentifier && d.normalizedIdentifier.toLowerCase().includes(q)) ||
                (d.rollNumber && String(d.rollNumber).toLowerCase() === q)
            ) {
                matches.push({
                    id: doc.id,
                    serialNumber: d.serialNumber,
                    rollNumber: d.rollNumber,
                    identifier: d.identifier,
                    department: d.department,
                    semester: d.semester,
                    name: d.name,
                    gender: d.gender,
                    claimed: Boolean(d.claimed),
                    claimedByUid: d.claimedByUid || null,
                });
            }
        });

        res.json({ records: matches.slice(0, 50) });
    } catch (error) {
        console.error('[ADMIN] Electoral search error:', error);
        res.status(500).json({ message: 'Failed to search electoral records' });
    }
});

// DELETE /admin/electoral/active
router.delete('/electoral/active', auth(['admin']), async (req, res) => {
    try {
        const result = await removeActiveElectoralList();
        res.json(result);
    } catch (error) {
        console.error('[ADMIN] Remove active electoral list error:', error);
        res.status(500).json({ message: 'Failed to remove electoral list' });
    }
});

// POST /admin/update-terms
router.post('/update-terms', auth(['admin']), async (req, res) => {
    try {
        const { content } = req.body || {};
        if (typeof content !== 'string' || !content.trim()) {
            return res.status(400).json({ message: 'Terms and Conditions content cannot be empty.' });
        }
        await db.collection('settings').doc('terms_config').set({
            content: content.trim(),
            updatedAt: new Date(),
            updatedBy: req.user.userId || 'admin',
        });
        res.json({ message: 'Terms and Conditions updated successfully.' });
    } catch (error) {
        console.error('[ADMIN] Update terms error:', error);
        res.status(500).json({ message: 'Failed to update Terms and Conditions' });
    }
});

// ==================== EXISTING SECRET SANTA ADMIN ROUTES ====================

// GET /admin/students
router.get('/students', auth(['admin']), async (req, res) => {
    try {
        let studentsRaw = await User.find({ role: 'student' });

        // Sort in memory (Firestore requires composite index for where+orderBy)
        studentsRaw.sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || 0).getTime();
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || 0).getTime();
            return tb - ta;
        });

        // Build lookup map to avoid N+1 Firestore reads
        const studentMap = new Map(studentsRaw.map((s) => [s._id, s]));

        const students = studentsRaw.map((s) => {
            const { password, password_plain, ...safeStudent } = s;
            if (safeStudent.paired_to) {
                const partner = studentMap.get(safeStudent.paired_to);
                if (partner) {
                    safeStudent.paired_to = { _id: partner._id, name: partner.name, department: partner.department };
                }
            }
            return safeStudent;
        });

        const settings = await Settings.findOne({ key: 'global_config' });
        res.json({ students, settings });
    } catch (error) {
        console.error('ADMIN LIST ERROR:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// POST /admin/approve-student
router.post('/approve-student', auth(['admin']), async (req, res) => {
    try {
        const { studentId } = req.body;
        await User.findByIdAndUpdate(studentId, { approved: true });
        res.json({ message: 'Student approved' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// POST /admin/toggle-registration
router.post('/toggle-registration', auth(['admin']), async (req, res) => {
    try {
        const current = await Settings.findOne({ key: 'global_config' });
        const nextClosed = typeof req.body?.closed === 'boolean'
            ? req.body.closed
            : !Boolean(current?.registration_closed);

        const settings = await Settings.findOneAndUpdate(
            { key: 'global_config' },
            { registration_closed: nextClosed },
            { upsert: true, new: true }
        );
        studentRoutes.invalidateSettingsCache?.();

        res.json({
            registration_closed: Boolean(settings.registration_closed),
            message: settings.registration_closed
                ? 'Registration is now CLOSED for new users.'
                : 'Registration is now OPEN for new users.',
        });
    } catch (error) {
        console.error('[ADMIN] Toggle registration error:', error);
        res.status(500).json({ message: 'Failed to update registration status' });
    }
});

// POST /admin/toggle-reveal-santas
router.post('/toggle-reveal-santas', auth(['admin']), async (req, res) => {
    try {
        const current = await Settings.findOne({ key: 'global_config' });
        const nextReveal = typeof req.body?.revealed === 'boolean'
            ? req.body.revealed
            : !Boolean(current?.reveal_santas);

        const settings = await Settings.findOneAndUpdate(
            { key: 'global_config' },
            { reveal_santas: nextReveal },
            { upsert: true, new: true }
        );
        studentRoutes.invalidateSettingsCache?.();

        res.json({
            reveal_santas: Boolean(settings.reveal_santas),
            message: settings.reveal_santas
                ? 'Secret Santas are now REVEALED to all students!'
                : 'Secret Santas are now HIDDEN again.',
        });
    } catch (error) {
        console.error('[ADMIN] Toggle reveal santas error:', error);
        res.status(500).json({ message: 'Failed to update Santa reveal status' });
    }
});

// POST /admin/update-settings
router.post('/update-settings', auth(['admin']), async (req, res) => {
    try {
        const { registration_deadline, pairing_date, gift_ready_deadline, event_date } = req.body;

        const settings = await Settings.findOneAndUpdate(
            { key: 'global_config' },
            {
                registration_deadline,
                pairing_date,
                gift_ready_deadline,
                event_date
            },
            { upsert: true, new: true }
        );
        studentRoutes.invalidateSettingsCache?.();
        res.json({ message: 'Settings updated successfully', settings });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// DELETE /admin/student/:id
router.delete('/student/:id', auth(['admin']), async (req, res) => {
    try {
        const studentId = req.params.id;
        const student = await User.findById(studentId);
        if (!student) {
            return res.status(404).json({ message: 'Student not found' });
        }

        // Release electoral claim if student was verified against an electoral record
        if (student.electoralRecordId) {
            try {
                const recordRef = db.collection('electoral_records').doc(student.electoralRecordId);
                const recordSnap = await recordRef.get();
                if (recordSnap.exists) {
                    const normalizedId = recordSnap.data().normalizedIdentifier;
                    await recordRef.update({ claimed: false, claimedByUid: null, claimedAt: null });
                    if (normalizedId) {
                        await db.collection('electoral_claims').doc(encodeClaimDocId(normalizedId)).delete();
                    }
                }
            } catch (claimErr) {
                console.warn('[ADMIN] Failed to release electoral claim on delete:', claimErr.message);
            }
        }

        // Delete registration document if present
        await db.collection('registrations').doc(studentId).delete().catch(() => {});

        // Delete user document
        await User.findByIdAndDelete(studentId);

        // Remove from pairings safely
        await User.updateMany({ paired_to: studentId }, { $set: { paired_to: null } });

        res.json({ message: 'Student deleted successfully' });
    } catch (error) {
        console.error('Delete Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// POST /admin/pair-students
router.post('/pair-students', auth(['admin']), async (req, res) => {
    try {
        const students = await User.find({
            role: 'student',
            approved: true,
            isVerified: true,
            detailsCompleted: true
        });

        if (students.length < 2) {
            return res.status(400).json({ message: 'Not enough eligible students (Verified & Profile Completed) to pair' });
        }

        let shuffled = [...students];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }

        const writeOps = shuffled.map((giver, index) => {
            const receiver = shuffled[(index + 1) % shuffled.length];
            return {
                updateOne: {
                    filter: { _id: giver._id },
                    update: { paired_to: receiver._id }
                }
            };
        });

        await User.bulkWrite(writeOps);

        await Settings.findOneAndUpdate(
            { key: 'global_config' },
            { pairing_done: true },
            { upsert: true }
        );

        res.json({ message: `Successfully paired ${students.length} students! (Previous pairings overwritten)` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Pairing failed: ' + error.message });
    }
});

// POST /admin/update-pairings (Manual drag-and-drop pairing save)
router.post('/update-pairings', auth(['admin']), async (req, res) => {
    try {
        const { pairings } = req.body || {};
        if (!Array.isArray(pairings)) {
            return res.status(400).json({ message: 'pairings array is required' });
        }

        const students = await User.find({ role: 'student' });
        const validIds = new Set(students.map((s) => s._id));
        const pairMap = new Map();

        for (const pair of pairings) {
            const { giverId, receiverId } = pair || {};
            if (!giverId || !validIds.has(giverId)) {
                return res.status(400).json({ message: 'Invalid giver student ID in pairings' });
            }
            if (receiverId !== null && receiverId !== undefined && receiverId !== '') {
                if (!validIds.has(receiverId)) {
                    return res.status(400).json({ message: 'Invalid receiver student ID in pairings' });
                }
                if (giverId === receiverId) {
                    return res.status(400).json({ message: 'A student cannot be paired to themselves.' });
                }
                pairMap.set(giverId, receiverId);
            }
        }

        const writeOps = students.map((s) => ({
            updateOne: {
                filter: { _id: s._id },
                update: { paired_to: pairMap.get(s._id) || null },
            },
        }));

        await User.bulkWrite(writeOps);

        await Settings.findOneAndUpdate(
            { key: 'global_config' },
            { pairing_done: pairMap.size > 0 },
            { upsert: true }
        );
        studentRoutes.invalidateSettingsCache?.();

        res.json({
            message: `Saved pairings for ${pairMap.size} student(s).`,
        });
    } catch (error) {
        console.error('[ADMIN] Manual pairing update failed:', error);
        res.status(500).json({ message: 'Failed to save manual pairings' });
    }
});

// POST /admin/reset-pairing (Emergency only)
router.post('/reset-pairing', auth(['admin']), async (req, res) => {
    try {
        await User.updateMany({ role: 'student' }, { paired_to: null, progress: { gift_ready: false, gift_delivered: false, gift_received: false } });
        await Settings.findOneAndUpdate({ key: 'global_config' }, { pairing_done: false });
        res.json({ message: 'Pairing reset.' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// POST /admin/change-password (Updates Admin PIN hash in settings/admin_security)
router.post('/change-password', auth(['admin']), async (req, res) => {
    try {
        const { encryptedPayload } = req.body || {};
        const { password: newPin } = decryptAdminPayload(encryptedPayload);

        if (!newPin || newPin.length < 4) {
            return res.status(400).json({ message: 'New PIN must be at least 4 characters.' });
        }

        const pinHash = await bcrypt.hash(newPin, 12);
        await db.collection('settings').doc('admin_security').set({
            pinHash,
            updatedAt: new Date(),
            updatedBy: req.user.email || req.user.userId,
        }, { merge: true });
        res.json({ message: 'Admin PIN updated securely.' });
    } catch (error) {
        console.error('[ADMIN] PIN update failed:', error.message);
        res.status(400).json({ message: error.message || 'Failed to update PIN' });
    }
});

module.exports = router;
