import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Gift, ShieldCheck, AlertCircle, LogIn, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/useAuth';

export default function LoginPage() {
    const navigate = useNavigate();
    const {
        firebaseUser,
        authLoading,
        sessionData,
        signInWithEmail,
    } = useAuth();

    const [email, setEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (authLoading) return;

        // Keep existing admin session redirect working
        const storedUserStr = localStorage.getItem('user');
        if (storedUserStr) {
            try {
                const storedUser = JSON.parse(storedUserStr);
                if (storedUser?.role === 'admin' && localStorage.getItem('token')) {
                    navigate('/admin/dashboard', { replace: true });
                    return;
                }
            } catch {
                // ignore malformed storage
            }
        }

        if (firebaseUser && sessionData) {
            if (sessionData.registered) {
                navigate('/student/dashboard', { replace: true });
            } else {
                navigate('/register', { replace: true });
            }
        }
    }, [authLoading, firebaseUser, sessionData, navigate]);

    const handleEmailSubmit = async (e) => {
        e.preventDefault();
        setError('');
        const trimmed = email.trim().toLowerCase();
        if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
            setError('Please enter a valid email address.');
            return;
        }

        setSubmitting(true);
        try {
            const { backendSession } = await signInWithEmail(trimmed);
            if (backendSession?.registered) {
                navigate('/student/dashboard', { replace: true });
            } else {
                navigate('/register', { replace: true });
            }
        } catch (err) {
            setError(err?.message || 'Unable to continue. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-[url('https://www.transparenttextures.com/patterns/snow.png')] bg-christmas-red/10 p-4">
            <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xl max-w-md w-full border-t-8 border-christmas-red">
                <div className="flex justify-center mb-5">
                    <div className="bg-christmas-green p-4 rounded-full shadow-lg">
                        <Gift className="w-12 h-12 text-christmas-gold" />
                    </div>
                </div>

                <h1 className="text-4xl font-christmas font-bold text-center text-christmas-red mb-2">
                    Secret Santa CEK
                </h1>
                <p className="text-center text-gray-600 mb-6 font-medium">
                    Verified CEK Student Registration &amp; Gift Exchange
                </p>

                <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-6 text-sm text-green-900 flex gap-3 items-start">
                    <ShieldCheck className="w-5 h-5 text-green-700 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-semibold">Official Electoral Roll Verification</p>
                        <p className="text-green-800/90 mt-1">
                            Enter your email address to continue. Your student identity will be verified against the college electoral list.
                        </p>
                    </div>
                </div>

                {error && (
                    <div className="mb-4 text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg text-sm flex gap-2 items-start">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleEmailSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 mb-1">
                            Email Address
                        </label>
                        <div className="relative">
                            <input
                                id="login-email"
                                type="email"
                                required
                                placeholder="you@gmail.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-christmas-red focus:border-christmas-red outline-none"
                            />
                            <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={submitting || authLoading}
                        className="w-full bg-christmas-red hover:bg-red-800 text-white font-bold py-3.5 px-5 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        {submitting || authLoading ? 'Continuing...' : <>Continue <ArrowRight className="w-4 h-4" /></>}
                    </button>
                </form>

                <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                    <span>Already registered? Enter the same email.</span>
                    <Link
                        to="/admin/login"
                        className="inline-flex items-center gap-1 text-gray-500 hover:text-christmas-red font-medium shrink-0 ml-2"
                    >
                        <LogIn className="w-3.5 h-3.5" /> Admin
                    </Link>
                </div>
            </div>

            <p className="mt-8 text-christmas-green/70 text-xl font-christmas">
                Ho Ho Ho! Merry Christmas! 🎄
            </p>
        </div>
    );
}
