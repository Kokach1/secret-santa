const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Trust Render / reverse proxy for accurate req.ip in rate limiting
app.set('trust proxy', 1);

// Security Headers
app.use(helmet());

// Strict CORS Whitelist (no wildcard subdomains)
const envOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const allowedOrigins = new Set([
    'http://localhost:5173',
    'http://localhost:5174',
    'https://secret-santa-cek.onrender.com',
    'https://secret-santav2.web.app',
    'https://secret-santav2.firebaseapp.com',
    ...envOrigins,
]);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
}));

app.use(express.json({ limit: '1mb' }));

// Models
const User = require('./models/User');

// Routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const adminRoutes = require('./routes/admin');

app.use('/auth', authRoutes);
app.use('/student', studentRoutes);
app.use('/admin', adminRoutes);

app.get('/', (req, res) => {
    res.send('🎄 Secret Santa API is running! 🎅 (Firebase Edition)');
});

// Optional Env-Based Admin Seed (never hardcode default passwords in source code)
async function seedAdminFromEnv() {
    try {
        const adminEmail = process.env.ADMIN_EMAIL?.trim();
        const adminPassword = process.env.ADMIN_PASSWORD;
        if (!adminEmail || !adminPassword) return;

        const existingAdmin = await User.findOne({ email: adminEmail });
        if (!existingAdmin) {
            const hashedPassword = await bcrypt.hash(adminPassword, 12);
            await User.create({
                email: adminEmail,
                name: 'Super Admin',
                role: 'admin',
                approved: true,
                password: hashedPassword,
            });
            console.log(`✅ Admin seeded from environment configuration.`);
        }
    } catch (err) {
        console.error('❌ Seeding Error:', err.message);
    }
}
seedAdminFromEnv();

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on port ${PORT}`);
});
