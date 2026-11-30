import { useState, useEffect } from 'react';
import { Shuffle, Calendar, Bell, Users, ShieldCheck } from 'lucide-react';
import API_URL from '../config';
import ChristmasHeader from '../components/ChristmasHeader';
import ElectoralImportSection from '../components/ElectoralImportSection';

export default function AdminDashboard() {
    const [students, setStudents] = useState([]);
    const [stats, setStats] = useState({ total: 0, approved: 0, verified: 0 });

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

    return (
        <div className="min-h-screen bg-gray-50">
            <ChristmasHeader user={{ name: 'Admin', role: 'admin' }} />

            <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-8">
                {/* Electoral Roll Management Section */}
                <ElectoralImportSection />

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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

                    {/* Broadcast Action */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col justify-center">
                        <h3 className="text-gray-500 font-medium mb-2">Announcements</h3>
                        <form onSubmit={(e) => {
                            e.preventDefault();
                            const form = e.target;
                            const title = form.title.value;
                            const message = form.message.value;
                            const send = async () => {
                                const token = localStorage.getItem('token');
                                await fetch(`${API_URL}/admin/send-notification`, {
                                    method: 'POST',
                                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ title, message })
                                });
                                alert('Notification Sent!');
                                form.reset();
                            };
                            if (confirm('Send this broadcast to ALL students?')) send();
                        }} className="space-y-2">
                            <input name="title" placeholder="Title (e.g. Event Tomorrow)" className="w-full p-2 border rounded" required />
                            <input name="message" placeholder="Message" className="w-full p-2 border rounded" required />
                            <button type="submit" className="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 flex items-center justify-center gap-2">
                                <Bell className="w-4 h-4" /> Send Broadcast
                            </button>
                        </form>
                    </div>

                    {/* Event Timeline Settings */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 md:col-span-2 lg:col-span-3">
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
        </div>
    );
}
