import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Gift, ShieldCheck, AlertCircle, LogIn } from 'lucide-react';
import { useAuth } from '../context/useAuth';

function formatGoogleAuthError(err) {
    const code = err?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return 'Google sign-in was cancelled. Click the button below when you are ready to continue.';
    }
    if (code === 'auth/popup-blocked') {
        return 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.';
    }
    if (code === 'auth/network-request-failed') {
        return 'Network error while connecting to Google. Please check your connection and try again.';
    }
    return err?.message || 'Unable to sign in with Google. Please try again.';
}

export default function LoginPage() {
    const navigate = useNavigate();
    const {
        firebaseUser,
        authLoading,
        sessionData,
        isFirebaseConfigured,
        signInWithGoogle,
    } = useAuth();

    const [signingIn, setSigningIn] = useState(false);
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

    const handleGoogleSignIn = async () => {
        setError('');
        setSigningIn(true);
        try {
            const { backendSession } = await signInWithGoogle();
            if (backendSession?.registered) {
                navigate('/student/dashboard', { replace: true });
            } else {
                navigate('/register', { replace: true });
            }
        } catch (err) {
            setError(formatGoogleAuthError(err));
        } finally {
            setSigningIn(false);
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
                            Sign in with your Google account first. Your Gmail will be linked automatically and your student identity will be verified against the college electoral list.
                        </p>
                    </div>
                </div>

                {!isFirebaseConfigured && (
                    <div className="mb-4 bg-amber-50 border border-amber-300 text-amber-900 p-3 rounded-lg text-sm flex gap-2 items-start">
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                        <span>
                            Firebase Web configuration is missing in client environment variables (<code>VITE_FIREBASE_API_KEY</code>, etc.). Contact the administrator.
                        </span>
                    </div>
                )}

                {error && (
                    <div className="mb-4 text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg text-sm flex gap-2 items-start">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{error}</span>
                    </div>
                )}

                <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={signingIn || authLoading || !isFirebaseConfigured}
                    className="w-full bg-white hover:bg-gray-50 text-gray-800 font-semibold py-3.5 px-5 rounded-xl border-2 border-gray-200 shadow-sm hover:shadow transition-all flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                    {signingIn || authLoading ? 'Connecting to Google...' : 'Continue with Google'}
                </button>

                <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                    <span>Already registered? Sign in with the same Google account.</span>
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
