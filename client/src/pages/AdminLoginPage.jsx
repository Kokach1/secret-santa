import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import API_URL from '../config';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';
import { encryptAdminCredentials } from '../utils/adminCrypto';

export default function AdminLoginPage() {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const cleanEmail = email.trim().toLowerCase();
            const encryptedPayload = await encryptAdminCredentials({
                email: cleanEmail,
                password: pin,
            });

            const res = await fetch(`${API_URL}/auth/admin-pin-login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-test-email': cleanEmail,
                },
                body: JSON.stringify({ encryptedPayload }),
            });
            const data = await res.json();

            if (res.ok && data.token) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                navigate('/admin/dashboard');
            } else {
                setError(data.message || 'Invalid email or PIN');
            }
        } catch (err) {
            setError('Connection failed: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col justify-between">
            <main className="flex-1 flex items-center justify-center px-4 py-6">
                <div className="x8-card max-w-sm w-full">
                    <div className="x8-card__head x8-card__head--gold">
                        <PixelSprite name="star" scale={2} />
                        <span>Admin Portal</span>
                    </div>

                    <div className="mb-5 text-center">
                        <span className="x8-badge x8-badge--green">RSA-OAEP Encrypted PIN</span>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <label className="x8-field" htmlFor="admin-email">
                            <span className="x8-field__label">Admin Email</span>
                            <input
                                id="admin-email"
                                type="email"
                                required
                                autoComplete="username"
                                placeholder="admin@gmail.com"
                                className="x8-input"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </label>

                        <label className="x8-field" htmlFor="admin-pin">
                            <span className="x8-field__label">Admin PIN</span>
                            <input
                                id="admin-pin"
                                type="password"
                                required
                                placeholder="••••••••"
                                className="x8-input"
                                value={pin}
                                onChange={(e) => setPin(e.target.value)}
                            />
                        </label>

                        {error && (
                            <div className="x8-alert x8-alert--err mb-4">
                                <div>{error}</div>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="x8-btn x8-btn--gold x8-btn--block"
                        >
                            {loading ? 'Unlocking...' : 'Unlock Admin'}
                        </button>
                    </form>

                    <div className="mt-5 text-center">
                        <a href="/login" className="x8-link x8-text-sm">
                            Back to Student Login
                        </a>
                    </div>
                </div>
            </main>
            <SiteFooter />
        </div>
    );
}
