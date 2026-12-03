import { useState, useEffect, useRef } from 'react';
import API_URL from '../config';
import ChristmasHeader from '../components/ChristmasHeader';
import TicTacToe from '../components/TicTacToe';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';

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
                                <div className="x8-px inline-block text-left p-4 space-y-1" style={{ '--bd': 'var(--x8-ink)', background: 'var(--x8-night-800)', color: 'var(--x8-cream)' }}>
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
                        <div className="x8-card__head x8-card__head--gold justify-between">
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

                        <div className="x8-px inline-block text-left p-4 space-y-1" style={{ '--bd': 'var(--x8-gold)', background: 'var(--x8-night-900)', color: 'var(--x8-cream)' }}>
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
                                    <div className="flex items-center justify-between gap-2">
                                        <span>Santa bought your gift</span>
                                        <span className={`x8-badge ${user.santa_progress.gift_ready ? 'x8-badge--green' : 'x8-badge--ghost'}`}>
                                            {user.santa_progress.gift_ready ? 'Ready' : 'Waiting'}
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-2">
                                        <span>Santa delivered your gift</span>
                                        <span className={`x8-badge ${user.santa_progress.gift_delivered ? 'x8-badge--green' : 'x8-badge--ghost'}`}>
                                            {user.santa_progress.gift_delivered ? 'Delivered' : 'Waiting'}
                                        </span>
                                    </div>

                                    {user.santa_progress.gift_delivered && (
                                        <button
                                            type="button"
                                            onClick={() => updateProgress('gift_received')}
                                            className={`x8-btn x8-btn--block ${user.progress?.gift_received ? 'x8-btn--green' : 'x8-btn--gold'}`}
                                        >
                                            {user.progress?.gift_received ? 'Received Confirmed!' : 'Confirm I Received It'}
                                        </button>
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
            </main>

            <SiteFooter />
        </div>
    );
}
