import { useState } from 'react';
import { Lock, ArrowRight, ShieldCheck, LogOut, KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import API_URL from '../config';
import SiteFooter from '../components/SiteFooter';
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
        <div className="min-h-screen flex flex-col justify-between bg-gray-900">
            <div className="flex-1 flex items-center justify-center px-4">
                <div className="bg-white p-6 sm:p-8 rounded-xl shadow-2xl max-w-sm w-full border-t-4 border-christmas-gold">
                    <div className="flex justify-center mb-4">
                        <div className="p-3 bg-gray-100 rounded-full">
                            <Lock className="w-8 h-8 text-gray-700" />
                        </div>
                    </div>
                    <h2 className="text-2xl font-bold text-center text-gray-800 mb-2">Admin Portal</h2>
                    <div className="flex items-center justify-center gap-1.5 text-xs text-green-700 font-medium mb-6">
                        <ShieldCheck className="w-4 h-4" /> Google OAuth + Encrypted PIN
                    </div>

                    {!verifiedEmail ? (
                        <div className="space-y-4">
                            {error && <div className="text-red-600 text-sm text-center bg-red-50 p-2.5 rounded-lg">{error}</div>}
                            <button
                                type="button"
                                onClick={handleGoogleStep}
                                disabled={loading || !isFirebaseConfigured}
                                className="w-full bg-white hover:bg-gray-50 text-gray-800 font-semibold py-3 px-4 rounded-xl border-2 border-gray-200 shadow-sm transition-all flex items-center justify-center gap-3 disabled:opacity-60"
                            >
                                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                                </svg>
                                {loading ? 'Verifying...' : 'Sign in with Admin Google'}
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handlePinSubmit} className="space-y-4">
                            <div className="bg-green-50 border border-green-200 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-green-900 truncate">{verifiedEmail}</span>
                                <button
                                    type="button"
                                    onClick={handleSwitchAccount}
                                    className="text-red-600 hover:text-red-800 font-semibold inline-flex items-center gap-1 shrink-0"
                                >
                                    <LogOut className="w-3.5 h-3.5" /> Switch
                                </button>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1 flex items-center gap-1.5">
                                    <KeyRound className="w-4 h-4" /> Enter Admin PIN
                                </label>
                                <input
                                    type="password"
                                    required
                                    autoFocus
                                    placeholder="••••••••"
                                    className="w-full border px-3 py-2.5 rounded-lg focus:ring-2 focus:ring-christmas-gold outline-none font-mono"
                                    value={pin}
                                    onChange={(e) => setPin(e.target.value)}
                                />
                            </div>

                            {error && <div className="text-red-600 text-sm text-center bg-red-50 p-2 rounded-lg">{error}</div>}

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-gray-800 text-white py-2.5 rounded-lg font-bold hover:bg-gray-900 transition flex justify-center items-center gap-2 disabled:opacity-60"
                            >
                                {loading ? 'Decrypting & Verifying...' : <>Unlock Admin <ArrowRight className="w-4 h-4" /></>}
                            </button>
                        </form>
                    )}

                    <div className="mt-6 text-center text-sm">
                        <a href="/login" className="text-gray-400 hover:text-gray-600">Back to Student Login</a>
                    </div>
                </div>
            </div>
            <SiteFooter dark />
        </div>
    );
}
