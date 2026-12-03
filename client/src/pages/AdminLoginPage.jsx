import { useState } from 'react';
import { Lock, ArrowRight, ShieldCheck, KeyRound, Mail } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import API_URL from '../config';
import SiteFooter from '../components/SiteFooter';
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
                        <ShieldCheck className="w-4 h-4" /> RSA-OAEP Encrypted PIN
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-1 flex items-center gap-1.5">
                                <Mail className="w-4 h-4" /> Admin Email
                            </label>
                            <input
                                type="email"
                                required
                                autoComplete="username"
                                placeholder="admin@gmail.com"
                                className="w-full border px-3 py-2.5 rounded-lg focus:ring-2 focus:ring-christmas-gold outline-none"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-1 flex items-center gap-1.5">
                                <KeyRound className="w-4 h-4" /> Admin PIN
                            </label>
                            <input
                                type="password"
                                required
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

                    <div className="mt-6 text-center text-sm">
                        <a href="/login" className="text-gray-400 hover:text-gray-600">Back to Student Login</a>
                    </div>
                </div>
            </div>
            <SiteFooter dark />
        </div>
    );
}
