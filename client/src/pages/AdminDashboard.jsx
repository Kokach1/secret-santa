import { useState, useEffect, useMemo } from 'react';
import API_URL from '../config';
import ChristmasHeader from '../components/ChristmasHeader';
import ElectoralImportSection from '../components/ElectoralImportSection';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';
import { encryptAdminCredentials } from '../utils/adminCrypto';

function toDatetimeLocalValue(val) {
    if (!val) return '';
    // Keep YYYY-MM-DDTHH:mm directly if already formatted, otherwise parse
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val)) {
        return val.slice(0, 16);
    }
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminDashboard() {
    const [students, setStudents] = useState([]);
    const [stats, setStats] = useState({ total: 0, approved: 0, verified: 0 });
    const [registrationClosed, setRegistrationClosed] = useState(false);
    const [togglingReg, setTogglingReg] = useState(false);
    const [revealSantas, setRevealSantas] = useState(false);
    const [togglingReveal, setTogglingReveal] = useState(false);

    // Controlled Event Timeline fields (loads existing preset settings)
    const [timeline, setTimeline] = useState({
        registration_deadline: '',
        pairing_date: '',
        gift_ready_deadline: '',
        event_date: '',
    });

    // Manual Drag & Drop Pairing state: Map-like array { giverId -> receiverId }
    const [draftPairingMap, setDraftPairingMap] = useState({});
    const [pairingDirty, setPairingDirty] = useState(false);
    const [savingPairings, setSavingPairings] = useState(false);
    const [dragItem, setDragItem] = useState(null); // { studentId, fromGiverId | null }
    const [selectedTouchStudent, setSelectedTouchStudent] = useState(null);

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

                if (data.settings) {
                    setTimeline({
                        registration_deadline: toDatetimeLocalValue(data.settings.registration_deadline),
                        pairing_date: toDatetimeLocalValue(data.settings.pairing_date),
                        gift_ready_deadline: toDatetimeLocalValue(data.settings.gift_ready_deadline),
                        event_date: toDatetimeLocalValue(data.settings.event_date),
                    });
                }

                const initialMap = {};
                data.students.forEach((s) => {
                    if (s.paired_to?._id) {
                        initialMap[s._id] = s.paired_to._id;
                    }
                });
                setDraftPairingMap(initialMap);
                setPairingDirty(false);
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

    const studentById = useMemo(() => {
        const m = new Map();
        students.forEach((s) => m.set(s._id, s));
        return m;
    }, [students]);

    // Students who currently have no Santa giving to them OR no Child assigned to them
    const unpairedStudents = useMemo(() => {
        const assignedAsReceiver = new Set(Object.values(draftPairingMap).filter(Boolean));
        return students.filter((s) => !draftPairingMap[s._id] || !assignedAsReceiver.has(s._id));
    }, [students, draftPairingMap]);

    const applyReceiverDrop = (targetGiverId, draggedStudentId, fromGiverId = null) => {
        if (!targetGiverId || !draggedStudentId) return;
        if (targetGiverId === draggedStudentId) {
            alert('A student cannot be paired to themselves.');
            return;
        }

        setDraftPairingMap((prev) => {
            const next = { ...prev };
            const existingTargetReceiver = next[targetGiverId] || null;

            // If dragged from another Santa slot, swap if possible (preventing self-pair on source)
            if (fromGiverId && fromGiverId !== targetGiverId) {
                if (existingTargetReceiver && existingTargetReceiver !== fromGiverId) {
                    next[fromGiverId] = existingTargetReceiver;
                } else {
                    delete next[fromGiverId];
                }
            }

            next[targetGiverId] = draggedStudentId;
            return next;
        });
        setPairingDirty(true);
        setSelectedTouchStudent(null);
        setDragItem(null);
    };

    const unpairGiver = (giverId) => {
        setDraftPairingMap((prev) => {
            const next = { ...prev };
            delete next[giverId];
            return next;
        });
        setPairingDirty(true);
    };

    const saveManualPairings = async () => {
        setSavingPairings(true);
        try {
            const pairings = Object.entries(draftPairingMap)
                .filter(([, receiverId]) => Boolean(receiverId))
                .map(([giverId, receiverId]) => ({ giverId, receiverId }));

            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/update-pairings`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ pairings }),
            });
            const data = await res.json();
            if (res.ok) {
                alert(data.message || 'Pairings saved!');
                await fetchStudents();
            } else {
                alert(data.message || 'Failed to save pairings');
            }
        } catch {
            alert('Connection error while saving pairings');
        } finally {
            setSavingPairings(false);
        }
    };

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

                {/* Event Timeline Settings (Controlled inputs reflecting saved preset dates) */}
                <div className="x8-card">
                    <div className="x8-card__head">
                        <PixelSprite name="bell" scale={2} />
                        <span>Event Timeline Settings</span>
                    </div>
                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            const token = localStorage.getItem('token');
                            const res = await fetch(`${API_URL}/admin/update-settings`, {
                                method: 'POST',
                                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                                body: JSON.stringify(timeline)
                            });
                            if (res.ok) alert('Dates Updated!');
                        }}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
                    >
                        <label className="x8-field">
                            <span className="x8-field__label">Registration Deadline</span>
                            <input
                                type="datetime-local"
                                name="registration_deadline"
                                value={timeline.registration_deadline}
                                onChange={(e) => setTimeline((t) => ({ ...t, registration_deadline: e.target.value }))}
                                className="x8-input"
                            />
                        </label>
                        <label className="x8-field">
                            <span className="x8-field__label">Pairing Date</span>
                            <input
                                type="datetime-local"
                                name="pairing_date"
                                value={timeline.pairing_date}
                                onChange={(e) => setTimeline((t) => ({ ...t, pairing_date: e.target.value }))}
                                className="x8-input"
                            />
                        </label>
                        <label className="x8-field">
                            <span className="x8-field__label">Gift Ready Deadline</span>
                            <input
                                type="datetime-local"
                                name="gift_ready_deadline"
                                value={timeline.gift_ready_deadline}
                                onChange={(e) => setTimeline((t) => ({ ...t, gift_ready_deadline: e.target.value }))}
                                className="x8-input"
                            />
                        </label>
                        <label className="x8-field">
                            <span className="x8-field__label">Event Date</span>
                            <input
                                type="datetime-local"
                                name="event_date"
                                value={timeline.event_date}
                                onChange={(e) => setTimeline((t) => ({ ...t, event_date: e.target.value }))}
                                className="x8-input"
                            />
                        </label>
                        <div className="col-span-1 sm:col-span-2 lg:col-span-4 flex justify-end">
                            <button type="submit" className="x8-btn x8-btn--green w-full sm:w-auto">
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

                {/* Drag-and-Drop Manual Pairing List + Unpaired Students */}
                <div className="x8-card space-y-5">
                    <div className="x8-card__head x8-card__head--gold flex flex-wrap items-center justify-between gap-3">
                        <span className="flex items-center gap-2">
                            <PixelSprite name="gift" scale={2} />
                            <span>Pairing List (Drag &amp; Drop)</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                            {pairingDirty && (
                                <button
                                    type="button"
                                    onClick={saveManualPairings}
                                    disabled={savingPairings}
                                    className="x8-btn x8-btn--sm x8-btn--green"
                                >
                                    {savingPairings ? 'Saving...' : 'Save Manual Pairings'}
                                </button>
                            )}
                        </div>
                    </div>

                    <p className="x8-text-sm x8-muted" style={{ marginBottom: 0 }}>
                        Drag any Child (Receiver) or Unpaired student onto a Santa slot to swap or assign. (On touchscreens, tap a student chip then tap a Santa slot.)
                    </p>

                    {students.length > 0 ? (
                        <div className="x8-table-wrap">
                            <table className="x8-table">
                                <thead>
                                    <tr>
                                        <th>Santa (Giver)</th>
                                        <th>Child (Receiver — Drop Target)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {students.map((giver) => {
                                        const receiverId = draftPairingMap[giver._id];
                                        const receiver = receiverId ? studentById.get(receiverId) : null;
                                        return (
                                            <tr
                                                key={giver._id}
                                                onDragOver={(e) => e.preventDefault()}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    if (dragItem) {
                                                        applyReceiverDrop(giver._id, dragItem.studentId, dragItem.fromGiverId);
                                                    }
                                                }}
                                                onClick={() => {
                                                    if (selectedTouchStudent && selectedTouchStudent.studentId !== giver._id) {
                                                        applyReceiverDrop(giver._id, selectedTouchStudent.studentId, selectedTouchStudent.fromGiverId);
                                                    }
                                                }}
                                                style={{
                                                    cursor: selectedTouchStudent ? 'pointer' : 'default',
                                                }}
                                            >
                                                <td>
                                                    <strong>{giver.name || giver.email}</strong>{' '}
                                                    <span className="x8-muted">({giver.department || '-'})</span>
                                                </td>
                                                <td>
                                                    {receiver ? (
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span
                                                                draggable
                                                                onDragStart={() => setDragItem({ studentId: receiver._id, fromGiverId: giver._id })}
                                                                onDragEnd={() => setDragItem(null)}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedTouchStudent(
                                                                        selectedTouchStudent?.studentId === receiver._id
                                                                            ? null
                                                                            : { studentId: receiver._id, fromGiverId: giver._id }
                                                                    );
                                                                }}
                                                                className={`x8-badge cursor-grab select-none ${
                                                                    selectedTouchStudent?.studentId === receiver._id
                                                                        ? 'x8-badge--gold'
                                                                        : 'x8-badge--green'
                                                                }`}
                                                            >
                                                                {receiver.name} ({receiver.department || '-'})
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    unpairGiver(giver._id);
                                                                }}
                                                                className="x8-btn x8-btn--sm x8-btn--night"
                                                                title="Clear receiver"
                                                            >
                                                                ×
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="x8-badge x8-badge--red">
                                                            Unassigned (Drop here)
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="text-center py-6 x8-muted">No students registered yet.</div>
                    )}

                    {/* Unpaired Students List */}
                    <div className="x8-px p-4 space-y-3" style={{ '--bd': 'var(--x8-night-600)', background: 'var(--x8-night-900)' }}>
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="x8-h4" style={{ color: 'var(--x8-gold)', marginBottom: 0 }}>
                                Unpaired Students ({unpairedStudents.length})
                            </h3>
                        </div>
                        {unpairedStudents.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                                {unpairedStudents.map((u) => {
                                    const hasChild = Boolean(draftPairingMap[u._id]);
                                    const hasSanta = Object.values(draftPairingMap).includes(u._id);
                                    const statusLabel = !hasChild && !hasSanta
                                        ? 'No Santa & No Child'
                                        : !hasChild
                                            ? 'No Child'
                                            : 'No Santa';
                                    return (
                                        <span
                                            key={u._id}
                                            draggable
                                            onDragStart={() => setDragItem({ studentId: u._id, fromGiverId: null })}
                                            onDragEnd={() => setDragItem(null)}
                                            onClick={() =>
                                                setSelectedTouchStudent(
                                                    selectedTouchStudent?.studentId === u._id
                                                        ? null
                                                        : { studentId: u._id, fromGiverId: null }
                                                )
                                            }
                                            className={`x8-badge cursor-grab select-none ${
                                                selectedTouchStudent?.studentId === u._id ? 'x8-badge--gold' : 'x8-badge--ice'
                                            }`}
                                        >
                                            {u.name || u.email} ({u.department || '-'}) • {statusLabel}
                                        </span>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="x8-text-sm" style={{ color: 'var(--x8-green-hi)', marginBottom: 0 }}>
                                All students are paired with both a Santa and a Child!
                            </p>
                        )}
                    </div>
                </div>
            </main>

            <SiteFooter />

            {/* Change Admin PIN Window Modal */}
            {passwordOpen && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4">
                    <div className="x8-window max-w-md w-full max-h-[90vh] overflow-y-auto">
                        <div className="x8-window__bar">
                            <span>Change_PIN.exe</span>
                            <button type="button" onClick={() => setPasswordOpen(false)} className="x8-btn x8-btn--sm x8-btn--night shrink-0">X</button>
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
                                <div className="flex flex-wrap justify-end gap-2">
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
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4">
                    <div className="x8-window max-w-lg w-full max-h-[90vh] overflow-y-auto">
                        <div className="x8-window__bar">
                            <span>Terms_Editor.txt</span>
                            <button type="button" onClick={() => setTermsOpen(false)} className="x8-btn x8-btn--sm x8-btn--night shrink-0">X</button>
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
                                <div className="flex flex-wrap justify-end gap-2">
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
