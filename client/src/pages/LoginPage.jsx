import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';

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
        <div className="min-h-screen flex flex-col justify-between">
            <main className="flex-1 flex flex-col items-center justify-center px-3 py-6 sm:p-4">
                <div className="text-center mb-6 space-y-3 w-full max-w-md px-1">
                    <div className="flex justify-center">
                        <PixelSprite name="santa" scale={4} className="x8-sprite--bob" />
                    </div>
                    <h1 className="x8-h1 x8-fx-shadow3d x8-fx-snowcap">
                        Secret Santa CEK
                    </h1>
                </div>

                <div className="x8-card x8-card--gift max-w-md w-full">
                    <span className="x8-ribbon">CEK 2026</span>

                    {!isFirebaseConfigured && (
                        <div className="x8-alert x8-alert--warn mb-4">
                            <div>
                                <span className="x8-alert__title">Config Missing</span>
                                Firebase Web configuration is missing. Contact the administrator.
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="x8-alert x8-alert--err mb-4">
                            <div>
                                <span className="x8-alert__title">Oops</span>
                                {error}
                            </div>
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={signingIn || authLoading || !isFirebaseConfigured}
                        className="x8-btn x8-btn--white w-full sm:w-auto mx-auto flex items-center justify-center gap-2 sm:gap-3"
                    >
                        <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                        </svg>
                        <span className="min-w-0">{signingIn || authLoading ? 'Connecting...' : 'Continue with Google'}</span>
                    </button>
                </div>
            </main>

            <SiteFooter />
        </div>
    );
}
