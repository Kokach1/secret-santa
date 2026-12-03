import { useState, useEffect } from 'react';
import API_URL from '../config';
import ChristmasHeader from '../components/ChristmasHeader';
import ElectoralImportSection from '../components/ElectoralImportSection';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';
import { encryptAdminCredentials } from '../utils/adminCrypto';

export default function AdminDashboard() {
    const [students, setStudents] = useState([]);
    const [stats, setStats] = useState({ total: 0, approved: 0, verified: 0 });
    const [registrationClosed, setRegistrationClosed] = useState(false);
    const [togglingReg, setTogglingReg] = useState(false);
    const [revealSantas, setRevealSantas] = useState(false);
    const [togglingReveal, setTogglingReveal] = useState(false);
    const [termsOpen, setTermsOpen] = useState(false);
    const [termsContent, setTermsContent] = useState('');
    const [savingTerms, setSavingTerms] = useState(false);
    const [passwordOpen, setPasswordOpen] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);

    const fetchStudents = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/students`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await res.json();
            if (res.ok && data.students) {
                setStudents(data.students);
                setStats({
                    total: data.students.length,
                    approved: data.students.filter(s => s.approved).length,
                    verified: data.students.filter(s => s.verified || s.isVerified).length,
                });
                setRegistrationClosed(Boolean(data.settings?.registration_closed));
                setRevealSantas(Boolean(data.settings?.reveal_santas));
            } else {
                console.error('Failed to fetch students:', data);
            }
        } catch (error) {
            console.error('Dashboard Load Error:', error);
            alert('Failed to load dashboard data. Please check connection.');
        }
    };

    useEffect(() => {
        fetchStudents();
    }, []);

    const deleteStudent = async (id) => {
        if (!window.confirm('Are you sure you want to remove this student? This will also release their electoral claim.')) return;

        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/admin/student/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.ok) {
            fetchStudents();
        } else {
            alert('Failed to delete student');
        }
    };

    const triggerPairing = async () => {
        if (!window.confirm('Are you sure? This will SHUFFLE and RE-ASSIGN all Santas. Previous pairings will be overwritten.')) return;

        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/admin/pair-students`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        alert(data.message);
        fetchStudents();
    };

    const toggleRegistration = async () => {
        const nextClosed = !registrationClosed;
        const msg = nextClosed
            ? 'Stop new registrations? Existing registered users will still be able to sign in and use the dashboard.'
            : 'Reopen registration for new students?';
        if (!window.confirm(msg)) return;

        setTogglingReg(true);
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/toggle-registration`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ closed: nextClosed }),
            });
            const data = await res.json();
            if (res.ok) {
                setRegistrationClosed(Boolean(data.registration_closed));
                alert(data.message);
            } else {
                alert(data.message || 'Failed to update registration status');
            }
        } catch {
            alert('Connection error');
        } finally {
            setTogglingReg(false);
        }
    };

    const toggleRevealSantas = async () => {
        const nextReveal = !revealSantas;
        const msg = nextReveal
            ? 'Reveal every student’s Secret Santa on their dashboard? (Perform this after the final event day!)'
            : 'Hide Secret Santas again from student dashboards?';
        if (!window.confirm(msg)) return;

        setTogglingReveal(true);
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/toggle-reveal-santas`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ revealed: nextReveal }),
            });
            const data = await res.json();
            if (res.ok) {
                setRevealSantas(Boolean(data.reveal_santas));
                alert(data.message);
            } else {
                alert(data.message || 'Failed to update reveal status');
            }
        } catch {
            alert('Connection error');
        } finally {
            setTogglingReveal(false);
        }
    };

    const openTermsModal = async () => {
        setTermsOpen(true);
        try {
            const res = await fetch(`${API_URL}/auth/terms`);
            const data = await res.json();
            if (res.ok) setTermsContent(data.content || '');
        } catch {
            alert('Failed to load Terms & Conditions');
        }
    };

    const saveTerms = async (e) => {
        e.preventDefault();
        setSavingTerms(true);
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/update-terms`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ content: termsContent }),
            });
            const data = await res.json();
            if (res.ok) {
                alert(data.message || 'Terms & Conditions updated!');
                setTermsOpen(false);
            } else {
                alert(data.message || 'Failed to update Terms & Conditions');
            }
        } catch {
            alert('Connection error');
        } finally {
            setSavingTerms(false);
        }
    };

    const handlePasswordUpdate = async (e) => {
        e.preventDefault();
        if (newPassword.length < 4) {
            alert('PIN must be at least 4 characters.');
            return;
        }
        setSavingPassword(true);
        try {
            const encryptedPayload = await encryptAdminCredentials({
                email: 'admin',
                password: newPassword,
            });
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/change-password`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ encryptedPayload }),
            });
            const data = await res.json();
            if (res.ok) {
                alert(data.message || 'Admin PIN updated!');
                setNewPassword('');
                setPasswordOpen(false);
            } else {
                alert(data.message || 'Failed to update PIN');
            }
        } catch (err) {
            alert('Failed to update PIN: ' + err.message);
        } finally {
            setSavingPassword(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col justify-between">
            <ChristmasHeader user={{ name: 'Admin', role: 'admin' }} />

            <main className="flex-1 w-full max-w-6xl mx-auto p-3 sm:p-6 space-y-6 sm:space-y-8">
                {/* Quick Admin Toolbar */}
                <div className="flex flex-wrap justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setPasswordOpen(true)}
                        className="x8-btn x8-btn--sm x8-btn--night"
                    >
                        Change PIN
                    </button>
                    <button
                        type="button"
                        onClick={openTermsModal}
                        className="x8-btn x8-btn--sm x8-btn--night"
                    >
                        T&amp;C
                    </button>
                </div>

                {/* Electoral Roll Management Section */}
                <ElectoralImportSection />

                {/* Stats + Pairing Controls */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                    <div className="x8-stat">
                        <span className="x8-stat__value">{stats.total}</span>
                        <span className="x8-stat__label">Registered Students</span>
                    </div>

                    <div className="x8-stat">
                        <span className="x8-stat__value" style={{ color: 'var(--x8-green-hi)' }}>{stats.verified}</span>
                        <span className="x8-stat__label">Electoral Verified</span>
                    </div>

                    <div className="x8-card flex flex-col justify-center gap-3">
                        <button
                            type="button"
                            onClick={triggerPairing}
                            className="x8-btn x8-btn--gold x8-btn--glow x8-btn--block"
                        >
                            Trigger Random Pairing
                        </button>
                        <button
                            type="button"
                            onClick={toggleRegistration}
                            disabled={togglingReg}
                            className={`x8-btn x8-btn--sm x8-btn--block ${registrationClosed ? 'x8-btn--green' : 'x8-btn--night'}`}
                        >
                            {togglingReg
                                ? 'Updating...'
                                : registrationClosed
                                    ? 'Reopen Registration (Closed)'
                                    : 'Stop Registration'}
                        </button>
                        <button
                            type="button"
                            onClick={toggleRevealSantas}
                            disabled={togglingReveal}
                            className={`x8-btn x8-btn--sm x8-btn--block ${revealSantas ? 'x8-btn--night' : 'x8-btn--shine'}`}
                        >
                            {togglingReveal
                                ? 'Updating...'
                                : revealSantas
                                    ? 'Hide Santas (Revealed)'
                                    : 'Reveal Santas to All'}
                        </button>
                    </div>
                </div>

                {/* Event Timeline Settings */}
                <div className="x8-card">
                    <div className="x8-card__head">
                        <PixelSprite name="bell" scale={2} />
                        <span>Event Timeline Settings</span>
                    </div>
                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            const formData = new FormData(e.target);
                            const updates = Object.fromEntries(formData.entries());
                            const token = localStorage.getItem('token');
                            const res = await fetch(`${API_URL}/admin/update-settings`, {
                                method: 'POST',
                                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                                body: JSON.stringify(updates)
                            });
                            if (res.ok) alert('Dates Updated!');
                        }}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
                    >
                        <label className="x8-field">
                            <span className="x8-field__label">Registration Deadline</span>
                            <input type="datetime-local" name="registration_deadline" className="x8-input" />
                        </label>
                        <label className="x8-field">
                            <span className="x8-field__label">Pairing Date</span>
                            <input type="datetime-local" name="pairing_date" className="x8-input" />
                        </label>
                        <label className="x8-field">
                            <span className="x8-field__label">Gift Ready Deadline</span>
                            <input type="datetime-local" name="gift_ready_deadline" className="x8-input" />
                        </label>
                        <label className="x8-field">
                            <span className="x8-field__label">Event Date</span>
                            <input type="datetime-local" name="event_date" className="x8-input" />
                        </label>
                        <div className="col-span-1 sm:col-span-2 lg:col-span-4 flex justify-end">
                            <button type="submit" className="x8-btn x8-btn--green">
                                Save Timeline
                            </button>
                        </div>
                    </form>
                </div>

                {/* Registered Students Table */}
                <div className="x8-card">
                    <div className="x8-card__head x8-card__head--green">
                        <PixelSprite name="santa" scale={2} />
                        <span>Registered Students</span>
                    </div>

                    {students.length > 0 ? (
                        <div className="x8-table-wrap">
                            <table className="x8-table">
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Email</th>
                                        <th>Roll / ID</th>
                                        <th>Dept / Sem</th>
                                        <th>Mobile</th>
                                        <th>Status</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {students.map(student => (
                                        <tr key={student._id}>
                                            <td>{student.name || 'No Name'}</td>
                                            <td>{student.email}</td>
                                            <td>
                                                {student.rollNumber ? `#${student.rollNumber}` : '-'}
                                                {student.identifierEntered ? ` • ${student.identifierEntered}` : ''}
                                            </td>
                                            <td>{student.department || '-'} / {student.semester || '-'}</td>
                                            <td>{student.mobile || '-'}</td>
                                            <td>
                                                {student.verified || student.isVerified ? (
                                                    <span className="x8-badge x8-badge--green">Verified</span>
                                                ) : (
                                                    <span className="x8-badge x8-badge--red">Pending</span>
                                                )}
                                            </td>
                                            <td>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteStudent(student._id)}
                                                    className="x8-btn x8-btn--sm"
                                                >
                                                    Remove
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="text-center py-6 x8-muted">No students registered yet.</div>
                    )}
                </div>

                {/* Pairing List Table */}
                <div className="x8-card">
                    <div className="x8-card__head x8-card__head--gold">
                        <PixelSprite name="gift" scale={2} />
                        <span>Pairing List</span>
                    </div>

                    {students.some(s => s.paired_to) ? (
                        <div className="x8-table-wrap">
                            <table className="x8-table">
                                <thead>
                                    <tr>
                                        <th>Santa (Giver)</th>
                                        <th>Child (Receiver)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {students.filter(s => s.paired_to).map(s => (
                                        <tr key={s._id}>
                                            <td>{s.name} ({s.department})</td>
                                            <td>{s.paired_to?.name || 'Unknown'} ({s.paired_to?.department})</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="text-center py-6 x8-muted">No pairings generated yet.</div>
                    )}
                </div>
            </main>

            <SiteFooter />

            {/* Change Admin PIN Window Modal */}
            {passwordOpen && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                    <div className="x8-window max-w-md w-full">
                        <div className="x8-window__bar">
                            <span>Change_PIN.exe</span>
                            <button type="button" onClick={() => setPasswordOpen(false)} className="x8-btn x8-btn--sm x8-btn--night">X</button>
                        </div>
                        <div className="x8-window__body">
                            <form onSubmit={handlePasswordUpdate} className="space-y-4">
                                <label className="x8-field">
                                    <span className="x8-field__label" style={{ color: 'var(--x8-red-lo)' }}>
                                        New Admin PIN (min 4 chars)
                                    </span>
                                    <input
                                        type="password"
                                        required
                                        minLength={4}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="x8-input"
                                        placeholder="Enter new PIN"
                                    />
                                </label>
                                <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => setPasswordOpen(false)} className="x8-btn x8-btn--sm x8-btn--night">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={savingPassword} className="x8-btn x8-btn--sm x8-btn--green">
                                        {savingPassword ? 'Updating...' : 'Update PIN'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Terms & Conditions Window Modal */}
            {termsOpen && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                    <div className="x8-window max-w-lg w-full">
                        <div className="x8-window__bar">
                            <span>Terms_Editor.txt</span>
                            <button type="button" onClick={() => setTermsOpen(false)} className="x8-btn x8-btn--sm x8-btn--night">X</button>
                        </div>
                        <div className="x8-window__body">
                            <form onSubmit={saveTerms} className="space-y-4">
                                <textarea
                                    rows={10}
                                    required
                                    value={termsContent}
                                    onChange={(e) => setTermsContent(e.target.value)}
                                    className="x8-textarea"
                                    placeholder="Enter Terms and Conditions..."
                                />
                                <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => setTermsOpen(false)} className="x8-btn x8-btn--sm x8-btn--night">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={savingTerms} className="x8-btn x8-btn--sm x8-btn--green">
                                        {savingTerms ? 'Saving...' : 'Save T&C'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
