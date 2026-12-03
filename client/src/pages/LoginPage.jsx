import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';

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
        <div className="min-h-screen flex flex-col justify-between">
            <main className="flex-1 flex flex-col items-center justify-center p-4">
                <div className="text-center mb-6 space-y-3">
                    <div className="flex justify-center">
                        <PixelSprite name="santa" scale={4} className="x8-sprite--bob" />
                    </div>
                    <h1 className="x8-h1 x8-fx-shadow3d x8-fx-snowcap">
                        Secret Santa CEK
                    </h1>
                </div>

                <div className="x8-card x8-card--gift max-w-md w-full">
                    <span className="x8-ribbon">CEK 2026</span>

                    {error && (
                        <div className="x8-alert x8-alert--err mb-4">
                            <div>
                                <span className="x8-alert__title">Oops</span>
                                {error}
                            </div>
                        </div>
                    )}

                    <form onSubmit={handleEmailSubmit}>
                        <label className="x8-field" htmlFor="login-email">
                            <span className="x8-field__label">Email Address</span>
                            <input
                                id="login-email"
                                type="email"
                                required
                                placeholder="you@gmail.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="x8-input"
                            />
                        </label>

                        <button
                            type="submit"
                            disabled={submitting || authLoading}
                            className="x8-btn x8-btn--block x8-btn--shine mt-2"
                        >
                            {submitting || authLoading ? 'Loading...' : 'Create Account'}
                        </button>
                    </form>
                </div>
            </main>

            <SiteFooter />
        </div>
    );
}
