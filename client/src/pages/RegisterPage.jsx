import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import API_URL from '../config';
import { useAuth } from '../context/useAuth';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';

const DEFAULT_DEPARTMENTS = ['CE', 'CSA', 'CSB', 'EC', 'EEE', 'EL', 'MCA'];
const DEFAULT_SEMESTERS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'];
const ADMIN_WHATSAPP_URL =
    'https://wa.me/919567692925?text=Hi%20Admin,%20I%20need%20help%20with%20Secret%20Santa%20registration.';

export default function RegisterPage() {
    const navigate = useNavigate();
    const identifierInputRef = useRef(null);
    const {
        firebaseUser,
        authLoading,
        sessionData,
        getAuthHeaders,
        signOutAll,
        syncBackendSession,
    } = useAuth();

    const [departments, setDepartments] = useState(DEFAULT_DEPARTMENTS);
    const [semesters, setSemesters] = useState(DEFAULT_SEMESTERS);
    const [hasActiveList, setHasActiveList] = useState(true);
    const [registrationClosed, setRegistrationClosed] = useState(false);

    const [formData, setFormData] = useState({
        name: '',
        department: '',
        semester: '',
        rollNumber: '',
        identifierEntered: '',
        gender: '',
        mobile: '',
    });

    const [verificationState, setVerificationState] = useState({
        status: 'idle',
        title: '',
        message: '',
        suggestion: '',
        identifierType: '',
    });

    const [submitting, setSubmitting] = useState(false);

    // Restore saved form draft and prior verified state across refreshes & returning from /terms
    useEffect(() => {
        if (!firebaseUser?.uid) return;
        let restoredForm = null;
        const savedDraft = sessionStorage.getItem(`santa_reg_draft_${firebaseUser.uid}`);
        if (savedDraft) {
            try {
                restoredForm = JSON.parse(savedDraft);
                setFormData((prev) => ({ ...prev, ...restoredForm }));
            } catch {
                // ignore malformed draft
            }
        }

        const savedVerified = sessionStorage.getItem(`santa_reg_verified_${firebaseUser.uid}`);
        if (savedVerified && restoredForm) {
            try {
                const v = JSON.parse(savedVerified);
                if (v?.snapshot && JSON.stringify(v.snapshot) === JSON.stringify(restoredForm)) {
                    setVerificationState({
                        status: 'VERIFIED',
                        title: v.title || 'Verified!',
                        message: v.message || 'Your identity has been verified.',
                        suggestion: '',
                        identifierType: v.identifierType || '',
                    });
                }
            } catch {
                // ignore malformed verified state
            }
        }
    }, [firebaseUser?.uid]);

    useEffect(() => {
        if (!firebaseUser?.uid) return;
        sessionStorage.setItem(`santa_reg_draft_${firebaseUser.uid}`, JSON.stringify(formData));
    }, [formData, firebaseUser?.uid]);

    useEffect(() => {
        if (authLoading) return;
        if (!firebaseUser) {
            navigate('/login', { replace: true });
            return;
        }
        if (sessionData?.registered) {
            navigate('/student/dashboard', { replace: true });
        }
    }, [authLoading, firebaseUser, sessionData, navigate]);

    useEffect(() => {
        fetch(`${API_URL}/auth/registration-options`)
            .then((r) => r.json())
            .then((data) => {
                if (Array.isArray(data.departments) && data.departments.length > 0) {
                    setDepartments(data.departments);
                }
                if (Array.isArray(data.semesters) && data.semesters.length > 0) {
                    setSemesters(data.semesters);
                }
                if (typeof data.hasActiveList === 'boolean') {
                    setHasActiveList(data.hasActiveList);
                }
                if (typeof data.registrationClosed === 'boolean') {
                    setRegistrationClosed(data.registrationClosed);
                }
            })
            .catch(() => {
                // Keep defaults on transient error
            });
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        if (verificationState.status === 'VERIFIED') {
            if (firebaseUser?.uid) {
                sessionStorage.removeItem(`santa_reg_verified_${firebaseUser.uid}`);
            }
            setVerificationState({
                status: 'idle',
                title: '',
                message: '',
                suggestion: '',
                identifierType: '',
            });
        }
    };

    const validateClientForm = () => {
        const requiredFields = [
            ['name', 'Full Name'],
            ['department', 'Department'],
            ['semester', 'Semester'],
            ['rollNumber', 'Roll Number'],
            ['identifierEntered', 'Register Number / Admission Number'],
            ['gender', 'Gender'],
            ['mobile', 'Mobile Number'],
        ];
        for (const [key, label] of requiredFields) {
            if (!String(formData[key] || '').trim()) {
                return `${label} is required.`;
            }
        }
        const digits = formData.mobile.replace(/[\s\-()]/g, '');
        if (!/^\+?\d{10,15}$/.test(digits)) {
            return 'Please enter a valid 10-digit mobile number.';
        }
        return null;
    };

    const handleVerifyIdentity = async (e) => {
        e.preventDefault();
        if (verificationState.status === 'verifying' || submitting) return;

        const clientError = validateClientForm();
        if (clientError) {
            setVerificationState({
                status: 'ERROR',
                title: 'Check Your Form',
                message: clientError,
                suggestion: '',
                identifierType: '',
            });
            return;
        }

        setVerificationState({
            status: 'verifying',
            title: '',
            message: '',
            suggestion: '',
            identifierType: '',
        });

        try {
            const authHeaders = await getAuthHeaders();
            if (!authHeaders || Object.keys(authHeaders).length === 0) {
                navigate('/login', { replace: true });
                return;
            }

            const res = await fetch(`${API_URL}/auth/verify-identity`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...authHeaders,
                },
                body: JSON.stringify(formData),
            });

            const data = await res.json();

            if (res.ok && data.verified) {
                const verifiedState = {
                    status: 'VERIFIED',
                    title: 'Verified!',
                    message: 'Your identity has been verified.',
                    suggestion: '',
                    identifierType: data.identifierType || '',
                };
                setVerificationState(verifiedState);
                if (firebaseUser?.uid) {
                    sessionStorage.setItem(
                        `santa_reg_verified_${firebaseUser.uid}`,
                        JSON.stringify({
                            snapshot: formData,
                            title: verifiedState.title,
                            message: verifiedState.message,
                            identifierType: verifiedState.identifierType,
                        })
                    );
                }
            } else {
                setVerificationState({
                    status: data.code || data.status || 'VERIFICATION_FAILED',
                    title: data.title || 'Verification Failed',
                    message: data.message || 'Unable to verify your details.',
                    suggestion: data.suggestion || '',
                    identifierType: '',
                });
            }
        } catch {
            setVerificationState({
                status: 'ERROR',
                title: 'Connection Error',
                message: 'Failed to connect to the verification server. Please try again.',
                suggestion: '',
                identifierType: '',
            });
        }
    };

    const handleCompleteRegistration = async () => {
        if (submitting || verificationState.status !== 'VERIFIED') return;
        setSubmitting(true);

        try {
            const authHeaders = await getAuthHeaders();
            if (!authHeaders || Object.keys(authHeaders).length === 0) {
                navigate('/login', { replace: true });
                return;
            }

            const res = await fetch(`${API_URL}/auth/complete-registration`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...authHeaders,
                },
                body: JSON.stringify(formData),
            });

            const data = await res.json();

            if (res.ok && data.ok) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                if (firebaseUser?.uid) {
                    sessionStorage.removeItem(`santa_reg_draft_${firebaseUser.uid}`);
                    sessionStorage.removeItem(`santa_reg_verified_${firebaseUser.uid}`);
                }
                window.X8?.confetti?.rain?.(1800);
                await syncBackendSession(firebaseUser);
                navigate('/student/dashboard', { replace: true });
            } else {
                setVerificationState({
                    status: data.code || data.status || 'ERROR',
                    title: data.title || 'Registration Failed',
                    message: data.message || 'Could not complete registration.',
                    suggestion: data.suggestion || '',
                    identifierType: '',
                });
            }
        } catch {
            setVerificationState({
                status: 'ERROR',
                title: 'Connection Error',
                message: 'Failed to submit registration. Please try again.',
                suggestion: '',
                identifierType: '',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleEditIdentifier = () => {
        if (identifierInputRef.current) {
            identifierInputRef.current.focus();
            identifierInputRef.current.select();
        }
    };

    const handleSignOut = async () => {
        if (firebaseUser?.uid) {
            sessionStorage.removeItem(`santa_reg_draft_${firebaseUser.uid}`);
            sessionStorage.removeItem(`santa_reg_verified_${firebaseUser.uid}`);
        }
        await signOutAll();
        navigate('/login', { replace: true });
    };

    if (authLoading || !firebaseUser) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
                <span className="x8-ld-gift"><i className="x8-ld-gift__lid" /><i className="x8-ld-gift__box" /></span>
                <span className="x8-h4">Loading session...</span>
            </div>
        );
    }

    const showErrorBanner =
        !['idle', 'verifying', 'VERIFIED', 'IDENTIFIER_MISMATCH'].includes(verificationState.status);

    return (
        <div className="min-h-screen flex flex-col justify-between">
            <main className="flex-1 w-full max-w-2xl mx-auto py-6 px-3 sm:px-4 space-y-5">
                {/* Top Authenticated Bar */}
                <div className="x8-card flex flex-wrap items-center justify-between gap-3 py-3 px-4">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="x8-badge x8-badge--green x8-badge--dot shrink-0">Active</span>
                        <span className="text-base sm:text-lg truncate" style={{ color: 'var(--x8-cream)' }}>
                            {firebaseUser.email}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={handleSignOut}
                        className="x8-btn x8-btn--sm x8-btn--night shrink-0"
                    >
                        Switch Account
                    </button>
                </div>

                {/* Progress Stepper (4 stages) */}
                <div className="x8-card py-4 px-3 sm:px-5">
                    <ol className="x8-stepper">
                        <li className="x8-step is-done">
                            <span className="x8-step__dot" />
                            <span className="x8-step__label">Google</span>
                        </li>
                        <li
                            className={`x8-step ${
                                verificationState.status === 'VERIFIED' ||
                                (formData.name && formData.department && formData.semester && formData.rollNumber && formData.identifierEntered && formData.gender && formData.mobile)
                                    ? 'is-done'
                                    : 'is-current'
                            }`}
                        >
                            <span className="x8-step__dot" />
                            <span className="x8-step__label">Details</span>
                        </li>
                        <li
                            className={`x8-step ${
                                verificationState.status === 'VERIFIED'
                                    ? 'is-done'
                                    : formData.name && formData.department && formData.semester && formData.rollNumber && formData.identifierEntered && formData.gender && formData.mobile
                                        ? 'is-current'
                                        : ''
                            }`}
                        >
                            <span className="x8-step__dot" />
                            <span className="x8-step__label">Verify</span>
                        </li>
                        <li className={`x8-step ${verificationState.status === 'VERIFIED' ? 'is-current' : ''}`}>
                            <span className="x8-step__dot" />
                            <span className="x8-step__label">Join</span>
                        </li>
                    </ol>
                </div>

                {/* Main Registration Card */}
                <div className="x8-card">
                    <div className="x8-card__head x8-card__head--green">
                        <PixelSprite name="tree" scale={2} />
                        <span>Secret Santa Student Registration</span>
                    </div>

                    {registrationClosed && (
                        <div className="x8-alert x8-alert--err mb-4">
                            <div>
                                <span className="x8-alert__title">Registration Closed</span>
                                Registration has been closed by the administrator. Existing registered students can still sign in with their registered email.
                            </div>
                        </div>
                    )}

                    {!hasActiveList && (
                        <div className="x8-alert x8-alert--warn mb-4">
                            <div>
                                <span className="x8-alert__title">Registration Not Open Yet</span>
                                Registration has not been opened by the administrator yet.
                            </div>
                        </div>
                    )}

                    <form onSubmit={handleVerifyIdentity}>
                        {/* Read-only Email */}
                        <label className="x8-field" htmlFor="reg-email">
                            <span className="x8-field__label">Email Address</span>
                            <input
                                id="reg-email"
                                type="email"
                                value={firebaseUser.email || ''}
                                readOnly
                                className="x8-input"
                            />
                        </label>

                        {/* Full Name */}
                        <label className="x8-field" htmlFor="reg-name">
                            <span className="x8-field__label">Full Name *</span>
                            <input
                                id="reg-name"
                                name="name"
                                type="text"
                                required
                                placeholder="Santa Claus"
                                value={formData.name}
                                onChange={handleChange}
                                className="x8-input"
                            />
                        </label>

                        {/* Department & Semester */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="x8-field" htmlFor="reg-dept">
                                <span className="x8-field__label">Department *</span>
                                <select
                                    id="reg-dept"
                                    name="department"
                                    required
                                    value={formData.department}
                                    onChange={handleChange}
                                    className="x8-select"
                                >
                                    <option value="" disabled>Select Department</option>
                                    {departments.map((dept) => (
                                        <option key={dept} value={dept}>{dept}</option>
                                    ))}
                                </select>
                            </label>

                            <label className="x8-field" htmlFor="reg-sem">
                                <span className="x8-field__label">Semester *</span>
                                <select
                                    id="reg-sem"
                                    name="semester"
                                    required
                                    value={formData.semester}
                                    onChange={handleChange}
                                    className="x8-select"
                                >
                                    <option value="" disabled>Select Semester</option>
                                    {semesters.map((sem) => (
                                        <option key={sem} value={sem}>{sem}</option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        {/* Roll Number & Identifier */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="x8-field" htmlFor="reg-roll">
                                <span className="x8-field__label">Roll Number *</span>
                                <input
                                    id="reg-roll"
                                    name="rollNumber"
                                    type="text"
                                    required
                                    placeholder="e.g., 24"
                                    value={formData.rollNumber}
                                    onChange={handleChange}
                                    className="x8-input"
                                />
                            </label>

                            <label className="x8-field" htmlFor="reg-identifier">
                                <span className="x8-field__label">Register No. / Admission No. *</span>
                                <input
                                    ref={identifierInputRef}
                                    id="reg-identifier"
                                    name="identifierEntered"
                                    type="text"
                                    required
                                    placeholder="KGR25CE024 or 26/104/CE/KGR"
                                    value={formData.identifierEntered}
                                    onChange={handleChange}
                                    className="x8-input"
                                />
                            </label>
                        </div>
                        <p className="x8-field__hint mb-4 -mt-2">
                            Register No. starts with KGR / LKGR; Admission No. contains /.
                        </p>

                        {/* Gender & Mobile */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="x8-field" htmlFor="reg-gender">
                                <span className="x8-field__label">Gender *</span>
                                <select
                                    id="reg-gender"
                                    name="gender"
                                    required
                                    value={formData.gender}
                                    onChange={handleChange}
                                    className="x8-select"
                                >
                                    <option value="" disabled>Select Gender</option>
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                    <option value="Prefer not to say">Prefer not to say</option>
                                </select>
                            </label>

                            <label className="x8-field" htmlFor="reg-mobile">
                                <span className="x8-field__label">Mobile Number *</span>
                                <input
                                    id="reg-mobile"
                                    name="mobile"
                                    type="tel"
                                    required
                                    placeholder="10-digit mobile number"
                                    value={formData.mobile}
                                    onChange={handleChange}
                                    className="x8-input"
                                />
                            </label>
                        </div>

                        {/* Alerts */}
                        {verificationState.status === 'IDENTIFIER_MISMATCH' && (
                            <div className="x8-alert x8-alert--warn mb-4">
                                <div className="space-y-2 w-full">
                                    <span className="x8-alert__title">{verificationState.title}</span>
                                    <p>{verificationState.message}</p>
                                    {verificationState.suggestion && (
                                        <p style={{ color: 'var(--x8-gold-hi)' }}>{verificationState.suggestion}</p>
                                    )}
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        <button
                                            type="button"
                                            onClick={handleEditIdentifier}
                                            className="x8-btn x8-btn--sm x8-btn--gold"
                                        >
                                            Edit Identifier
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {showErrorBanner && (
                            <div className="x8-alert x8-alert--err mb-4">
                                <div>
                                    <span className="x8-alert__title">{verificationState.title}</span>
                                    {verificationState.message}
                                </div>
                            </div>
                        )}

                        {verificationState.status === 'VERIFIED' && (
                            <div className="x8-alert x8-alert--ok mb-4">
                                <div>
                                    <span className="x8-alert__title">{verificationState.title}</span>
                                    Your identity has been verified.
                                </div>
                            </div>
                        )}

                        {/* Submit / Verify Actions */}
                        <div className="space-y-3 pt-2">
                            {verificationState.status !== 'VERIFIED' ? (
                                <div className="flex justify-center">
                                    <button
                                        type="submit"
                                        disabled={verificationState.status === 'verifying' || submitting || registrationClosed}
                                        className="x8-btn x8-btn--green w-full sm:w-auto sm:min-w-[260px]"
                                    >
                                        {verificationState.status === 'verifying' ? 'Verifying your identity...' : 'Verify Identity'}
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="flex justify-center">
                                        <button
                                            type="button"
                                            onClick={handleCompleteRegistration}
                                            disabled={submitting}
                                            className="x8-btn x8-btn--gold x8-btn--glow w-full sm:w-auto sm:min-w-[280px]"
                                        >
                                            {submitting ? 'Joining...' : 'Confirm & Join Secret Santa'}
                                        </button>
                                    </div>
                                    <p className="text-center x8-text-sm">
                                        By clicking Confirm &amp; Join Secret Santa, you agree to our{' '}
                                        <Link to="/terms" className="x8-link">
                                            Terms and Conditions
                                        </Link>
                                        .
                                    </p>
                                </>
                            )}
                        </div>
                    </form>

                    {/* Contact Admin */}
                    <div className="mt-6 pt-4 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
                        <span className="x8-text-sm x8-muted">Need help verifying your details?</span>
                        <a
                            href={ADMIN_WHATSAPP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="x8-btn x8-btn--sm x8-btn--green w-full sm:w-auto"
                        >
                            Contact Admin
                        </a>
                    </div>
                </div>
            </main>

            <SiteFooter />
        </div>
    );
}
