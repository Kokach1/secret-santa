import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
    ShieldCheck,
    AlertTriangle,
    AlertCircle,
    CheckCircle2,
    LogOut,
    Lock,
    Loader2,
    ArrowRight,
    MessageCircle,
} from 'lucide-react';
import API_URL from '../config';
import { useAuth } from '../context/useAuth';
import SiteFooter from '../components/SiteFooter';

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

    useEffect(() => {
        if (!firebaseUser?.uid) return;
        const savedDraft = sessionStorage.getItem(`santa_reg_draft_${firebaseUser.uid}`);
        if (savedDraft) {
            try {
                const parsed = JSON.parse(savedDraft);
                setFormData((prev) => ({ ...prev, ...parsed }));
            } catch {
                // ignore malformed draft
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
            })
            .catch(() => {
                // Keep defaults on transient error
            });
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        if (verificationState.status === 'VERIFIED') {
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
                title: 'Please check your form',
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
                setVerificationState({
                    status: 'VERIFIED',
                    title: 'Identity Verified!',
                    message: data.message || 'Your details match the official college electoral roll.',
                    suggestion: '',
                    identifierType: data.identifierType || '',
                });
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
                }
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
        }
        await signOutAll();
        navigate('/login', { replace: true });
    };

    if (authLoading || !firebaseUser) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-christmas-white p-4">
                <div className="flex items-center gap-3 text-gray-600 font-medium">
                    <Loader2 className="w-6 h-6 animate-spin text-christmas-red" />
                    <span>Loading session...</span>
                </div>
            </div>
        );
    }

    const showErrorBanner =
        !['idle', 'verifying', 'VERIFIED', 'IDENTIFIER_MISMATCH'].includes(verificationState.status);

    return (
        <div className="min-h-screen flex flex-col justify-between bg-[url('https://www.transparenttextures.com/patterns/snow.png')] bg-christmas-red/10">
            <div className="flex-1 py-6 sm:py-8 px-3 sm:px-4">
                <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-xl border-t-8 border-christmas-green overflow-hidden">
                    {/* Top Authenticated Bar */}
                    <div className="bg-gray-50 px-4 sm:px-6 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-700 min-w-0">
                            <span className="inline-block w-2.5 h-2.5 rounded-full bg-green-500 shrink-0" />
                            <span className="font-medium shrink-0">Signed in as</span>
                            <span className="font-semibold text-gray-900 truncate">{firebaseUser.email}</span>
                        </div>
                        <button
                            type="button"
                            onClick={handleSignOut}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-full transition shrink-0"
                        >
                            <LogOut className="w-3.5 h-3.5" /> Switch Account
                        </button>
                    </div>

                    <div className="p-4 sm:p-8">
                        <h1 className="text-2xl sm:text-3xl font-christmas font-bold text-christmas-red mb-5">
                            Secret Santa Student Registration
                        </h1>

                        {/* Progress Steps */}
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mb-6 text-[11px] sm:text-xs font-semibold text-center">
                            <div className="bg-green-100 text-green-800 py-2 px-1 sm:px-2 rounded-lg border border-green-200">
                                1. Google Signed In ✓
                            </div>
                            <div className={`py-2 px-1 sm:px-2 rounded-lg border ${verificationState.status === 'VERIFIED' ? 'bg-green-100 text-green-800 border-green-200' : 'bg-amber-50 text-amber-900 border-amber-200'}`}>
                                2. Verify {verificationState.status === 'VERIFIED' ? '✓' : ''}
                            </div>
                            <div className="bg-gray-100 text-gray-600 py-2 px-1 sm:px-2 rounded-lg border border-gray-200">
                                3. Join
                            </div>
                        </div>

                        {!hasActiveList && (
                            <div className="mb-6 bg-amber-50 border border-amber-300 text-amber-900 p-4 rounded-xl text-sm flex gap-3 items-start">
                                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold">Electoral List Not Active Yet</p>
                                    <p>The administrator has not uploaded the electoral list yet. Verification will succeed once the list is activated.</p>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleVerifyIdentity} className="space-y-4">
                            {/* Read-only Email */}
                            <div>
                                <label htmlFor="reg-email" className="block text-sm font-medium text-gray-700 mb-1">
                                    Verified Google Account (Read-only)
                                </label>
                                <div className="relative">
                                    <input
                                        id="reg-email"
                                        type="email"
                                        value={firebaseUser.email || ''}
                                        readOnly
                                        className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg bg-gray-100 text-gray-700 font-medium cursor-not-allowed focus:outline-none text-sm"
                                    />
                                    <Lock className="w-4 h-4 text-gray-400 absolute right-3 top-3" />
                                </div>
                            </div>

                            {/* Full Name */}
                            <div>
                                <label htmlFor="reg-name" className="block text-sm font-medium text-gray-700 mb-1">
                                    Full Name <span className="text-red-500">*</span>
                                </label>
                                <input
                                    id="reg-name"
                                    name="name"
                                    type="text"
                                    required
                                    placeholder="Santa Claus"
                                    value={formData.name}
                                    onChange={handleChange}
                                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-christmas-green focus:border-christmas-green outline-none"
                                />
                            </div>

                            {/* Department & Semester */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="reg-dept" className="block text-sm font-medium text-gray-700 mb-1">
                                        Department <span className="text-red-500">*</span>
                                    </label>
                                    <select
                                        id="reg-dept"
                                        name="department"
                                        required
                                        value={formData.department}
                                        onChange={handleChange}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-christmas-green outline-none"
                                    >
                                        <option value="" disabled>Select Department</option>
                                        {departments.map((dept) => (
                                            <option key={dept} value={dept}>{dept}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label htmlFor="reg-sem" className="block text-sm font-medium text-gray-700 mb-1">
                                        Semester <span className="text-red-500">*</span>
                                    </label>
                                    <select
                                        id="reg-sem"
                                        name="semester"
                                        required
                                        value={formData.semester}
                                        onChange={handleChange}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-christmas-green outline-none"
                                    >
                                        <option value="" disabled>Select Semester</option>
                                        {semesters.map((sem) => (
                                            <option key={sem} value={sem}>{sem}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Roll Number & Identifier */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="reg-roll" className="block text-sm font-medium text-gray-700 mb-1">
                                        Roll Number <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        id="reg-roll"
                                        name="rollNumber"
                                        type="text"
                                        required
                                        placeholder="e.g., 24"
                                        value={formData.rollNumber}
                                        onChange={handleChange}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-christmas-green outline-none"
                                    />
                                </div>

                                <div>
                                    <label htmlFor="reg-identifier" className="block text-sm font-medium text-gray-700 mb-1">
                                        Register No. / Admission No. <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        ref={identifierInputRef}
                                        id="reg-identifier"
                                        name="identifierEntered"
                                        type="text"
                                        required
                                        placeholder="e.g., KGR25CE024 or 26/104/CE/KGR"
                                        value={formData.identifierEntered}
                                        onChange={handleChange}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-christmas-green outline-none font-mono text-sm"
                                    />
                                </div>
                            </div>
                            <p className="text-xs text-gray-500 -mt-2">
                                Enter your Register Number (starts with <code>KGR</code> / <code>LKGR</code>) or Admission Number (contains <code>/</code>).
                            </p>

                            {/* Gender & Mobile */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="reg-gender" className="block text-sm font-medium text-gray-700 mb-1">
                                        Gender <span className="text-red-500">*</span>
                                    </label>
                                    <select
                                        id="reg-gender"
                                        name="gender"
                                        required
                                        value={formData.gender}
                                        onChange={handleChange}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-christmas-green outline-none"
                                    >
                                        <option value="" disabled>Select Gender</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>

                                <div>
                                    <label htmlFor="reg-mobile" className="block text-sm font-medium text-gray-700 mb-1">
                                        Mobile Number <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        id="reg-mobile"
                                        name="mobile"
                                        type="tel"
                                        required
                                        placeholder="10-digit mobile number"
                                        value={formData.mobile}
                                        onChange={handleChange}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-christmas-green outline-none"
                                    />
                                </div>
                            </div>

                            {/* Status / Mismatch / Verification Feedback Banners */}
                            {verificationState.status === 'IDENTIFIER_MISMATCH' && (
                                <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 space-y-2">
                                    <div className="flex items-start gap-2.5 text-amber-900">
                                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                        <div>
                                            <h3 className="font-bold text-sm">{verificationState.title}</h3>
                                            <p className="text-sm text-amber-800 mt-1">{verificationState.message}</p>
                                            {verificationState.suggestion && (
                                                <p className="text-sm font-medium text-amber-950 bg-amber-100/80 p-2.5 rounded-lg mt-2">
                                                    💡 {verificationState.suggestion}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-2 pt-1 pl-7">
                                        <button
                                            type="button"
                                            onClick={handleEditIdentifier}
                                            className="text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 rounded-lg transition"
                                        >
                                            Edit Identifier
                                        </button>
                                        <button
                                            type="submit"
                                            className="text-xs font-bold bg-white border border-amber-400 text-amber-900 hover:bg-amber-100 px-3.5 py-1.5 rounded-lg transition"
                                        >
                                            Retry Verification
                                        </button>
                                    </div>
                                </div>
                            )}

                            {showErrorBanner && (
                                <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-red-900">
                                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                                    <div className="text-sm">
                                        <p className="font-bold">{verificationState.title}</p>
                                        <p className="text-red-800 mt-0.5">{verificationState.message}</p>
                                    </div>
                                </div>
                            )}

                            {verificationState.status === 'VERIFIED' && (
                                <div className="bg-green-50 border-2 border-green-400 rounded-xl p-4 flex items-start gap-3 text-green-900">
                                    <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0 mt-0.5" />
                                    <div className="text-sm">
                                        <p className="font-bold text-base">{verificationState.title}</p>
                                        <p className="text-green-800 mt-0.5">
                                            {verificationState.message} Click <strong>Confirm &amp; Join Secret Santa</strong> below to finalize your registration.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Action Buttons */}
                            <div className="pt-2 space-y-3">
                                {verificationState.status !== 'VERIFIED' ? (
                                    <button
                                        type="submit"
                                        disabled={verificationState.status === 'verifying' || submitting}
                                        className="w-full bg-christmas-green hover:bg-green-800 text-white font-bold py-3.5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                        {verificationState.status === 'verifying' ? (
                                            <>
                                                <Loader2 className="w-5 h-5 animate-spin" /> Verifying against Electoral List...
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck className="w-5 h-5" /> Verify Identity
                                            </>
                                        )}
                                    </button>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={handleCompleteRegistration}
                                            disabled={submitting}
                                            className="w-full bg-christmas-red hover:bg-red-800 text-white font-bold py-3.5 px-6 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                                        >
                                            {submitting ? (
                                                <>
                                                    <Loader2 className="w-5 h-5 animate-spin" /> Finalizing Registration...
                                                </>
                                            ) : (
                                                <>
                                                    Confirm &amp; Join Secret Santa <ArrowRight className="w-5 h-5" />
                                                </>
                                            )}
                                        </button>
                                        <p className="text-center text-xs text-gray-500">
                                            By clicking Confirm &amp; Join Secret Santa, you agree to our{' '}
                                            <Link to="/terms" className="text-christmas-red font-semibold underline hover:text-red-800">
                                                Terms and Conditions
                                            </Link>
                                            .
                                        </p>
                                    </>
                                )}
                            </div>
                        </form>

                        {/* Contact Admin on WhatsApp */}
                        <div className="mt-6 pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600">
                            <span>Having trouble verifying your details?</span>
                            <a
                                href={ADMIN_WHATSAPP_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white font-bold px-4 py-2 rounded-lg transition shadow-sm"
                            >
                                <MessageCircle className="w-4 h-4" /> Contact Admin on WhatsApp
                            </a>
                        </div>
                    </div>
                </div>
            </div>

            <SiteFooter />
        </div>
    );
}
