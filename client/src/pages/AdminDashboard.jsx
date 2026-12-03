import { useState, useEffect } from 'react';
import { Shuffle, Calendar, Users, ShieldCheck, FileText, X, KeyRound } from 'lucide-react';
import API_URL from '../config';
import ChristmasHeader from '../components/ChristmasHeader';
import ElectoralImportSection from '../components/ElectoralImportSection';
import SiteFooter from '../components/SiteFooter';
import { encryptAdminCredentials } from '../utils/adminCrypto';

export default function AdminDashboard() {
    const [students, setStudents] = useState([]);
    const [stats, setStats] = useState({ total: 0, approved: 0, verified: 0 });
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
            } else {
                console.error("Failed to fetch students:", data);
            }
        } catch (error) {
            console.error("Dashboard Load Error:", error);
            alert("Failed to load dashboard data. Please check connection.");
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
        if (newPassword.length < 8) {
            alert('Password must be at least 8 characters.');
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
                alert(data.message || 'Admin password updated!');
                setNewPassword('');
                setPasswordOpen(false);
            } else {
                alert(data.message || 'Failed to update password');
            }
        } catch (err) {
            alert('Failed to update password: ' + err.message);
        } finally {
            setSavingPassword(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col justify-between bg-gray-50 overflow-x-hidden">
            <ChristmasHeader user={{ name: 'Admin', role: 'admin' }} />

            <main className="flex-1 w-full max-w-6xl mx-auto p-3 sm:p-6 space-y-6 sm:space-y-8">
                {/* Quick Admin Toolbar */}
                <div className="flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setPasswordOpen(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 px-3 py-1.5 rounded-lg shadow-sm transition"
                    >
                        <KeyRound className="w-3.5 h-3.5 text-christmas-green" /> Change Password
                    </button>
                    <button
                        type="button"
                        onClick={openTermsModal}
                        className="inline-flex items-center gap-1.5 text-xs font-bold bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 px-3 py-1.5 rounded-lg shadow-sm transition"
                    >
                        <FileText className="w-3.5 h-3.5 text-christmas-red" /> T&amp;C
                    </button>
                </div>

                {/* Electoral Roll Management Section */}
                <ElectoralImportSection />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Stats Card */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h3 className="text-gray-500 font-medium mb-2">Total Registered Students</h3>
                        <div className="text-4xl font-bold text-gray-800">{stats.total}</div>
                        <div className="text-sm text-green-600 mt-2">{stats.verified} Electoral Verified</div>
                    </div>

                    {/* Pairing Actions */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col justify-center">
                        <button
                            onClick={triggerPairing}
                            className="flex items-center justify-center gap-2 bg-christmas-gold text-yellow-900 font-bold px-6 py-3 rounded-lg hover:bg-yellow-400 transition"
                        >
                            <Shuffle className="w-5 h-5" /> Trigger Random Pairing
                        </button>
                    </div>

                    {/* Event Timeline Settings */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 md:col-span-2">
                        <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2"><Calendar className="text-red-500" /> Event Timeline Settings</h2>
                        <form onSubmit={async (e) => {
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
                        }} className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <label className="block text-sm font-medium text-gray-700">
                                Registration Deadline
                                <input type="datetime-local" name="registration_deadline" className="mt-1 block w-full border-gray-300 rounded-md shadow-sm p-2 bg-gray-50" />
                            </label>
                            <label className="block text-sm font-medium text-gray-700">
                                Pairing Date
                                <input type="datetime-local" name="pairing_date" className="mt-1 block w-full border-gray-300 rounded-md shadow-sm p-2 bg-gray-50" />
                            </label>
                            <label className="block text-sm font-medium text-gray-700">
                                Gift Ready Deadline
                                <input type="datetime-local" name="gift_ready_deadline" className="mt-1 block w-full border-gray-300 rounded-md shadow-sm p-2 bg-gray-50" />
                            </label>
                            <label className="block text-sm font-medium text-gray-700">
                                Event Date (The Big Day)
                                <input type="datetime-local" name="event_date" className="mt-1 block w-full border-gray-300 rounded-md shadow-sm p-2 bg-gray-50" />
                            </label>
                            <div className="col-span-1 md:col-span-4 flex justify-end">
                                <button type="submit" className="bg-green-600 text-white font-bold py-2 px-6 rounded hover:bg-green-700">
                                    Save Timeline
                                </button>
                            </div>
                        </form>
                    </div>
                </div>

                {/* Student List */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                        <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                            <Users className="text-christmas-red" /> Registered Students
                        </h2>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
                                <tr>
                                    <th className="p-4">Name</th>
                                    <th className="p-4">Gmail</th>
                                    <th className="p-4">Roll / Identifier</th>
                                    <th className="p-4">Dept / Sem</th>
                                    <th className="p-4">Mobile</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {Array.isArray(students) && students.map(student => (
                                    <tr key={student._id} className="hover:bg-gray-50">
                                        <td className="p-4 font-medium">{student.name || 'No Name'}</td>
                                        <td className="p-4 text-gray-500">{student.email}</td>
                                        <td className="p-4 text-gray-600 font-mono text-xs">
                                            {student.rollNumber ? `#${student.rollNumber}` : '-'}
                                            {student.identifierEntered ? ` • ${student.identifierEntered}` : ''}
                                        </td>
                                        <td className="p-4 text-gray-600">{student.department || '-'} / {student.semester || '-'}</td>
                                        <td className="p-4 text-gray-600">{student.mobile || '-'}</td>
                                        <td className="p-4">
                                            {student.verified || student.isVerified ? (
                                                <span className="inline-flex items-center gap-1 text-xs font-semibold bg-green-100 text-green-800 px-2.5 py-0.5 rounded-full">
                                                    <ShieldCheck className="w-3.5 h-3.5" /> Verified
                                                </span>
                                            ) : (
                                                <span className="inline-flex text-xs font-semibold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                                                    Unverified
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-4">
                                            <button
                                                onClick={() => deleteStudent(student._id)}
                                                className="text-red-600 hover:text-red-800 font-bold text-xs bg-red-50 px-3 py-1 rounded-full border border-red-100"
                                            >
                                                Remove
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {students.length === 0 && (
                            <div className="p-10 text-center text-gray-400">No students registered yet.</div>
                        )}
                    </div>
                </div>

                {/* Pairs List */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="p-6 border-b border-gray-100">
                        <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                            🎁 Pairing List
                        </h2>
                    </div>
                    <div className="overflow-x-auto p-6">
                        {students.some(s => s.paired_to) ? (
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 text-gray-600 uppercase">
                                    <tr>
                                        <th className="p-4">Santa (Giver)</th>
                                        <th className="p-4">Child (Receiver)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {students.filter(s => s.paired_to).map(s => (
                                        <tr key={s._id} className="hover:bg-gray-50">
                                            <td className="p-4 font-bold text-red-600">{s.name} <span className="text-gray-400 font-normal">({s.department})</span></td>
                                            <td className="p-4 font-bold text-green-600">➜ {s.paired_to?.name || 'Unknown'} <span className="text-gray-400 font-normal">({s.paired_to?.department})</span></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <p className="text-gray-400">No pairings generated yet.</p>
                        )}
                    </div>
                </div>
            </main>

            <SiteFooter />

            {/* Change Admin Password Modal */}
            {passwordOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                <KeyRound className="w-5 h-5 text-christmas-green" /> Change Admin Password
                            </h3>
                            <button
                                type="button"
                                onClick={() => setPasswordOpen(false)}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handlePasswordUpdate} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    New Strong Password (min 8 chars)
                                </label>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-christmas-green outline-none"
                                    placeholder="Enter new password"
                                />
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPasswordOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingPassword}
                                    className="px-4 py-2 rounded-lg bg-christmas-green hover:bg-green-800 text-white text-sm font-bold disabled:opacity-60"
                                >
                                    {savingPassword ? 'Updating...' : 'Update Password'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Terms & Conditions Editor Modal */}
            {termsOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-christmas-red" /> Edit Terms &amp; Conditions
                            </h3>
                            <button
                                type="button"
                                onClick={() => setTermsOpen(false)}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={saveTerms} className="space-y-4">
                            <textarea
                                rows={10}
                                required
                                value={termsContent}
                                onChange={(e) => setTermsContent(e.target.value)}
                                className="w-full p-3 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-christmas-green outline-none"
                                placeholder="Enter Terms and Conditions..."
                            />
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setTermsOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingTerms}
                                    className="px-4 py-2 rounded-lg bg-christmas-green hover:bg-green-800 text-white text-sm font-bold disabled:opacity-60"
                                >
                                    {savingTerms ? 'Saving...' : 'Save T&C'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
