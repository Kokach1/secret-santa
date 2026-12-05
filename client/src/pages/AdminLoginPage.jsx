import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import API_URL from '../config';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';
import { encryptAdminCredentials } from '../utils/adminCrypto';

export default function AdminLoginPage() {
    const navigate = useNavigate();
    const [verifiedEmail, setVerifiedEmail] = useState('');
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleGoogleStep = async () => {
        setError('');
        if (!isFirebaseConfigured || !auth || !googleProvider) {
            setError('Firebase configuration is missing.');
            return;
        }

        setLoading(true);
        try {
            const result = await signInWithPopup(auth, googleProvider);
            const idToken = await result.user.getIdToken();

            const res = await fetch(`${API_URL}/auth/admin-google-check`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`,
                },
            });
            const data = await res.json();

            if (res.ok && data.authorized) {
                setVerifiedEmail(data.email);
            } else {
                await signOut(auth).catch(() => {});
                setError(data.message || 'Unauthorized Google account.');
            }
        } catch (err) {
            if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
                setError('Google sign-in was cancelled.');
            } else {
                setError(err?.message || 'Google sign-in failed.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handlePinSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const currentUser = auth?.currentUser;
            if (!currentUser) {
                setVerifiedEmail('');
                setError('Google session expired. Please sign in again.');
                setLoading(false);
                return;
            }

            const idToken = await currentUser.getIdToken();
            const encryptedPayload = await encryptAdminCredentials({
                email: verifiedEmail,
                password: pin,
            });

            const res = await fetch(`${API_URL}/auth/admin-pin-login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`,
                },
                body: JSON.stringify({ encryptedPayload }),
            });
            const data = await res.json();

            if (res.ok && data.token) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                navigate('/admin/dashboard');
            } else {
                setError(data.message || 'Invalid PIN');
            }
        } catch (err) {
            setError('Connection failed: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSwitchAccount = async () => {
        await signOut(auth).catch(() => {});
        setVerifiedEmail('');
        setPin('');
        setError('');
    };

    return (
        <div className="min-h-screen flex flex-col justify-between">
            <main className="flex-1 flex items-center justify-center px-3 py-6 sm:p-4">
                <div className="x8-card max-w-sm w-full">
                    <div className="x8-card__head x8-card__head--gold">
                        <PixelSprite name="star" scale={2} />
                        <span>Admin Portal</span>
                    </div>

                    <div className="mb-5 text-center">
                        <span className="x8-badge x8-badge--green">Google OAuth + Encrypted PIN</span>
                    </div>

                    {!verifiedEmail ? (
                        <div className="space-y-4">
                            {error && (
                                <div className="x8-alert x8-alert--err">
                                    <div>{error}</div>
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={handleGoogleStep}
                                disabled={loading || !isFirebaseConfigured}
                                className="x8-btn x8-btn--white w-full sm:w-auto mx-auto flex items-center justify-center gap-2 sm:gap-3"
                            >
                                <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                                </svg>
                                <span className="min-w-0">{loading ? 'Verifying...' : 'Sign in with Google'}</span>
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handlePinSubmit} className="space-y-4">
                            <div className="x8-px p-2.5 flex items-center justify-between gap-2" style={{ '--bd': 'var(--x8-green)', background: 'var(--x8-night-900)' }}>
                                <span className="text-sm truncate" style={{ color: 'var(--x8-green-hi)' }}>{verifiedEmail}</span>
                                <button
                                    type="button"
                                    onClick={handleSwitchAccount}
                                    className="x8-btn x8-btn--sm x8-btn--night shrink-0"
                                >
                                    Switch
                                </button>
                            </div>

                            <label className="x8-field" htmlFor="admin-pin">
                                <span className="x8-field__label">Enter Admin PIN</span>
                                <input
                                    id="admin-pin"
                                    type="password"
                                    required
                                    autoFocus
                                    placeholder="••••••••"
                                    className="x8-input"
                                    value={pin}
                                    onChange={(e) => setPin(e.target.value)}
                                />
                            </label>

                            {error && (
                                <div className="x8-alert x8-alert--err">
                                    <div>{error}</div>
                                </div>
                            )}

                            <div className="flex justify-center">
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="x8-btn x8-btn--gold w-full sm:w-auto sm:min-w-[220px]"
                                >
                                    {loading ? 'Unlocking...' : 'Unlock Admin'}
                                </button>
                            </div>
                        </form>
                    )}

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
