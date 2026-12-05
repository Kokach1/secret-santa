import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import API_URL from '../config';
import ChristmasHeader from '../components/ChristmasHeader';
import TicTacToe from '../components/TicTacToe';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';

const ADMIN_WHATSAPP_URL =
    'https://wa.me/919567692925?text=Hi%20Admin,%20I%20need%20help%20with%20Secret%20Santa.';

export default function StudentDashboard() {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [reveal, setReveal] = useState(false);
    const countdownRef = useRef(null);

    const fetchMe = async (isBackground = false) => {
        try {
            if (!isBackground) setLoading(true);
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/student/me`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok) {
                setUser(() => ({
                    ...data.user,
                    santa_progress: data.santa_progress,
                    settings: data.settings,
                    reveal_santas: data.reveal_santas,
                    my_santa: data.my_santa,
                }));
            }
        } catch (err) {
            console.error(err);
        } finally {
            if (!isBackground) setLoading(false);
        }
    };

    useEffect(() => {
        fetchMe();
        const interval = setInterval(() => {
            fetchMe(true);
        }, 60000);
        const onFocus = () => fetchMe(true);
        window.addEventListener('focus', onFocus);
        return () => {
            clearInterval(interval);
            window.removeEventListener('focus', onFocus);
        };
    }, []);

    useEffect(() => {
        const el = countdownRef.current;
        const eventDate = user?.settings?.event_date;
        if (!el || !eventDate || !window.X8?.countdown) return undefined;

        const ctrl = window.X8.countdown(el, eventDate);
        return () => ctrl?.stop?.();
    }, [user?.settings?.event_date]);

    const updateProgress = async (stage) => {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/student/update-progress`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ stage, status: !user.progress[stage] })
            });
            const updatedUser = await res.json();
            setUser(prev => ({
                ...updatedUser,
                santa_progress: prev.santa_progress,
                settings: prev.settings,
                reveal_santas: prev.reveal_santas,
                my_santa: prev.my_santa,
            }));
        } catch (err) {
            console.error(err);
        }
    };

    const handleReveal = (e) => {
        setReveal(true);
        window.X8?.flash?.();
        window.X8?.confetti?.fromEl?.(e.currentTarget);
    };

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-10 text-center">
                <span className="x8-ld-gift"><i className="x8-ld-gift__lid" /><i className="x8-ld-gift__box" /></span>
                <span className="x8-h4">Loading your presents...</span>
            </div>
        );
    }

    const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'TBA';

    return (
        <div className="min-h-screen flex flex-col justify-between">
            <ChristmasHeader user={user} />

            <main className="flex-1 w-full max-w-4xl mx-auto p-3 sm:p-6 space-y-6">
                {/* Countdown Timer */}
                {user?.settings?.event_date && (
                    <div className="x8-card x8-card--red text-center space-y-4">
                        <h2 className="x8-h3">Time Until Gift Exchange</h2>
                        <div className="flex justify-center">
                            <div ref={countdownRef} />
                        </div>
                    </div>
                )}

                {/* Timeline Stepper */}
                <div className="x8-card py-5 px-3 sm:px-6">
                    <ol className="x8-stepper">
                        {[
                            { label: 'Register', date: user?.settings?.registration_deadline, done: true, current: false },
                            { label: 'Pairing', date: user?.settings?.pairing_date, done: Boolean(user?.paired_to), current: !user?.paired_to },
                            { label: 'Gift Ready', date: user?.settings?.gift_ready_deadline, done: Boolean(user?.progress?.gift_ready), current: Boolean(user?.paired_to && !user?.progress?.gift_ready) },
                            { label: 'Event', date: user?.settings?.event_date, done: Boolean(user?.progress?.gift_received), current: false }
                        ].map((step, i) => (
                            <li key={i} className={`x8-step ${step.done ? 'is-done' : step.current ? 'is-current' : ''}`}>
                                <span className="x8-step__dot" />
                                <span className="x8-step__label">{step.label}</span>
                                <span className="x8-step__date">{formatDate(step.date)}</span>
                            </li>
                        ))}
                    </ol>
                </div>

                {/* Pending Approval Alert */}
                {!user?.approved && (
                    <div className="x8-alert x8-alert--warn">
                        <div>
                            <span className="x8-alert__title">Pending Approval</span>
                            Your account is currently waiting for Admin approval.
                        </div>
                    </div>
                )}

                {/* Tic-Tac-Toe Waiting Game (shown until pairing is initiated) */}
                {!user?.paired_to && (
                    <TicTacToe />
                )}

                {/* Pairing Result Card */}
                {user?.paired_to && (
                    <div className="x8-card x8-card--gift x8-card--paper text-center space-y-4">
                        <span className="x8-ribbon">Secret Child</span>

                        <div className="flex justify-center pt-1">
                            <PixelSprite name="gift" scale={3} />
                        </div>

                        <h2 className="x8-h2" style={{ color: 'var(--x8-red-lo)' }}>
                            Your Secret Child Is...
                        </h2>

                        {!reveal ? (
                            <div className="py-3">
                                <button
                                    type="button"
                                    onClick={handleReveal}
                                    className="x8-btn x8-btn--gold x8-btn--lg x8-btn--glow"
                                >
                                    Tap to Reveal
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-4 py-2">
                                <div className="x8-h1" style={{ color: 'var(--x8-red)' }}>
                                    {user.paired_to.name}
                                </div>
                                <div className="x8-px inline-block max-w-full text-left p-3 sm:p-4 space-y-1 break-words" style={{ '--bd': 'var(--x8-ink)', background: 'var(--x8-night-800)', color: 'var(--x8-cream)' }}>
                                    <div>Dept/Sem: <strong style={{ color: 'var(--x8-gold)' }}>{user.paired_to.department} - {user.paired_to.semester}</strong></div>
                                    <div>Mobile: <strong style={{ color: 'var(--x8-gold)' }}>{user.paired_to.mobile || 'N/A'}</strong></div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Post-Event Secret Santa Identity Reveal */}
                {user?.reveal_santas && user?.my_santa && (
                    <div className="x8-card text-center space-y-4">
                        <div className="x8-card__head x8-card__head--gold flex-wrap justify-between gap-2">
                            <span className="flex items-center gap-2">
                                <PixelSprite name="santa" scale={2} />
                                <span>Your Secret Santa Was...</span>
                            </span>
                            <span className={`x8-badge ${user.santa_progress?.gift_delivered ? 'x8-badge--green' : 'x8-badge--red'}`}>
                                {user.santa_progress?.gift_delivered ? 'Delivered' : 'Not Delivered'}
                            </span>
                        </div>

                        <div className="x8-h1" style={{ color: 'var(--x8-gold)' }}>
                            {user.my_santa.name}
                        </div>

                        <div className="x8-px inline-block max-w-full text-left p-3 sm:p-4 space-y-1 break-words" style={{ '--bd': 'var(--x8-gold)', background: 'var(--x8-night-900)', color: 'var(--x8-cream)' }}>
                            <div>Dept/Sem: <strong style={{ color: 'var(--x8-gold)' }}>{user.my_santa.department} - {user.my_santa.semester}</strong></div>
                            <div>Mobile: <strong style={{ color: 'var(--x8-gold)' }}>{user.my_santa.mobile || 'N/A'}</strong></div>
                        </div>
                    </div>
                )}

                {/* Progress Trackers */}
                {user?.paired_to && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="x8-card">
                            <div className="x8-card__head x8-card__head--green">
                                <PixelSprite name="tree" scale={2} />
                                <span>Your Gift Status</span>
                            </div>

                            <div className="space-y-3">
                                {['gift_ready', 'gift_delivered'].map((stage) => {
                                    const labels = {
                                        gift_ready: 'Gift Purchased',
                                        gift_delivered: 'Gift Delivered',
                                    };
                                    const isActive = Boolean(user.progress?.[stage]);
                                    const isDisabled = stage === 'gift_delivered' && !user.progress?.gift_ready;

                                    return (
                                        <button
                                            key={stage}
                                            type="button"
                                            onClick={() => !isDisabled && updateProgress(stage)}
                                            disabled={isDisabled}
                                            className={`x8-btn x8-btn--block flex justify-between items-center ${isActive ? 'x8-btn--green' : 'x8-btn--night'}`}
                                        >
                                            <span>{labels[stage]}</span>
                                            <span>{isActive ? 'DONE' : 'TODO'}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="x8-card">
                            <div className="x8-card__head x8-card__head--gold">
                                <PixelSprite name="bell" scale={2} />
                                <span>Incoming Gift Status</span>
                            </div>

                            {user.santa_progress ? (
                                <div className="space-y-4">
                                     <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span>Santa bought your gift</span>
                                        <span className={`x8-badge shrink-0 ${user.santa_progress.gift_ready ? 'x8-badge--green' : 'x8-badge--ghost'}`}>
                                            {user.santa_progress.gift_ready ? 'Ready' : 'Waiting'}
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span>Santa delivered your gift</span>
                                        <span className={`x8-badge shrink-0 ${user.santa_progress.gift_delivered ? 'x8-badge--green' : 'x8-badge--ghost'}`}>
                                            {user.santa_progress.gift_delivered ? 'Delivered' : 'Waiting'}
                                        </span>
                                    </div>

                                    {user.santa_progress.gift_delivered && (
                                        <div className="flex justify-center">
                                            <button
                                                type="button"
                                                onClick={() => updateProgress('gift_received')}
                                                className={`x8-btn w-full sm:w-auto ${user.progress?.gift_received ? 'x8-btn--green' : 'x8-btn--gold'}`}
                                            >
                                                {user.progress?.gift_received ? 'Received Confirmed!' : 'Confirm I Received It'}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="text-center x8-muted py-6">
                                    Waiting for Santa to start...
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* History of Santa Area */}
                <div className="x8-card flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <PixelSprite name="santa" scale={2} className="shrink-0" />
                        <div className="min-w-0">
                            <h3 className="x8-h4" style={{ color: 'var(--x8-gold)', marginBottom: '4px' }}>
                                Curious about Santa Claus?
                            </h3>
                            <p className="x8-text-sm x8-muted" style={{ marginBottom: 0 }}>
                                Read how Saint Nicholas became today&apos;s Secret Santa tradition.
                            </p>
                        </div>
                    </div>
                    <Link to="/history" className="x8-btn x8-btn--sm x8-btn--gold w-full sm:w-auto shrink-0">
                        History of Santa
                    </Link>
                </div>
            </main>

            {/* Floating WhatsApp Contact Admin Button */}
            <div className="fixed bottom-5 right-4 z-40">
                <a
                    href={ADMIN_WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Contact Admin"
                    aria-label="Contact Admin"
                    className="x8-btn x8-btn--green w-12 h-12 sm:w-14 sm:h-14 p-0 flex items-center justify-center shadow-lg"
                >
                    <svg className="w-6 h-6 sm:w-8 sm:h-8 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.78 14.02c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.26-4.79-4.18-4.94-4.37-.14-.19-1.18-1.57-1.18-3 0-1.43.75-2.13 1.02-2.42.27-.29.59-.36.79-.36h.57c.18 0 .43-.07.67.51.25.6.84 2.06.91 2.21.08.15.13.33.03.52-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.77 1.27 1.65 2.06 1.14 1.02 2.1 1.33 2.39 1.48.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.66-.14.27.1 1.72.81 2.02.96.29.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
                    </svg>
                </a>
            </div>

            <div className="pb-16 sm:pb-14">
                <SiteFooter />
            </div>
        </div>
    );
}
