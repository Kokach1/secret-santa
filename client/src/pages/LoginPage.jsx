import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Gift, AlertCircle, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import SiteFooter from '../components/SiteFooter';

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
        <div className="min-h-screen flex flex-col justify-between bg-[url('https://www.transparenttextures.com/patterns/snow.png')] bg-christmas-red/10">
            <div className="flex-1 flex flex-col items-center justify-center p-4">
                <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xl max-w-md w-full border-t-8 border-christmas-red">
                    <div className="flex justify-center mb-5">
                        <div className="bg-christmas-green p-4 rounded-full shadow-lg">
                            <Gift className="w-12 h-12 text-christmas-gold" />
                        </div>
                    </div>

                    <h1 className="text-3xl sm:text-4xl font-christmas font-bold text-center text-christmas-red mb-6">
                        Secret Santa CEK
                    </h1>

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
                            {submitting || authLoading ? 'Continuing...' : <>Create Account <ArrowRight className="w-4 h-4" /></>}
                        </button>

                        <p className="text-center text-xs text-gray-500 pt-1">
                            By clicking Create Account, you agree to our{' '}
                            <Link to="/terms" className="text-christmas-red font-semibold underline hover:text-red-800">
                                Terms and Conditions
                            </Link>
                            .
                        </p>
                    </form>
                </div>
            </div>

            <SiteFooter />
        </div>
    );
}
