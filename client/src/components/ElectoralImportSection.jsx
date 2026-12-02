import { useState, useEffect, useRef } from 'react';
import {
    FileSpreadsheet,
    Upload,
    CheckCircle2,
    XCircle,
    AlertTriangle,
    Loader2,
    Database,
    History,
    Trash2,
} from 'lucide-react';
import API_URL from '../config';

function formatTimestamp(ts) {
    if (!ts) return 'N/A';
    if (ts._seconds) return new Date(ts._seconds * 1000).toLocaleString();
    return new Date(ts).toLocaleString();
}

export default function ElectoralImportSection() {
    const fileInputRef = useRef(null);
    const [statusData, setStatusData] = useState({ activeList: null, history: [] });
    const [loadingStatus, setLoadingStatus] = useState(true);

    const [selectedFile, setSelectedFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [activating, setActivating] = useState(false);
    const [removing, setRemoving] = useState(false);
    const [preview, setPreview] = useState(null);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const fetchStatus = async () => {
        try {
            setLoadingStatus(true);
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/electoral/status`, {
                headers: { 'Authorization': `Bearer ${token}` },
            });
            const data = await res.json();
            if (res.ok) {
                setStatusData(data);
            }
        } catch (err) {
            console.error('Failed to fetch electoral status:', err);
        } finally {
            setLoadingStatus(false);
        }
    };

    useEffect(() => {
        fetchStatus();
    }, []);

    const handleFileSelect = (e) => {
        setError('');
        setSuccessMsg('');
        const file = e.target.files?.[0] || null;
        setSelectedFile(file);
    };

    const handlePreviewUpload = async (e) => {
        e.preventDefault();
        if (!selectedFile) {
            setError('Please select an .xlsx or .xls Excel file.');
            return;
        }

        setError('');
        setSuccessMsg('');
        setUploading(true);

        try {
            const token = localStorage.getItem('token');
            const formData = new FormData();
            formData.append('file', selectedFile);

            const res = await fetch(`${API_URL}/admin/electoral/preview`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData,
            });
            const data = await res.json();
            if (res.ok) {
                setPreview(data);
            } else {
                setError(data.message || 'Failed to parse Excel file.');
            }
        } catch {
            setError('Connection failed while uploading Excel file.');
        } finally {
            setUploading(false);
        }
    };

    const handleActivate = async () => {
        if (!preview?.importId || activating) return;
        const replacing = Boolean(statusData.activeList?.activeVersion);
        const msg = replacing
            ? `Replace active Electoral List v${statusData.activeList.activeVersion} with ${preview.summary.validRows} records from "${preview.fileName}"?`
            : `Activate Electoral List with ${preview.summary.validRows} records from "${preview.fileName}"?`;

        if (!window.confirm(msg)) return;

        setActivating(true);
        setError('');
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/electoral/activate`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ importId: preview.importId }),
            });
            const data = await res.json();
            if (res.ok) {
                setSuccessMsg(data.message || 'Electoral list activated successfully.');
                setPreview(null);
                setSelectedFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
                await fetchStatus();
            } else {
                setError(data.message || 'Activation failed.');
            }
        } catch {
            setError('Connection error while activating electoral list.');
        } finally {
            setActivating(false);
        }
    };

    const handleCancel = async () => {
        if (!preview?.importId) return;
        try {
            const token = localStorage.getItem('token');
            await fetch(`${API_URL}/admin/electoral/cancel`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ importId: preview.importId }),
            });
        } finally {
            setPreview(null);
            setSelectedFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleRemoveActiveRoll = async () => {
        if (!active?.activeVersion || removing) return;
        if (!window.confirm(`Remove the active Electoral Roll (v${active.activeVersion})? Students will not be able to verify until a new roll is uploaded.`)) {
            return;
        }
        setRemoving(true);
        setError('');
        setSuccessMsg('');
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/admin/electoral/active`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` },
            });
            const data = await res.json();
            if (res.ok) {
                setSuccessMsg(data.message || 'Active electoral roll removed.');
                await fetchStatus();
            } else {
                setError(data.message || 'Failed to remove electoral roll.');
            }
        } catch {
            setError('Connection error while removing electoral roll.');
        } finally {
            setRemoving(false);
        }
    };

    const active = statusData.activeList;

    return (
        <section className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                        <FileSpreadsheet className="text-christmas-green" /> Electoral Roll Management
                    </h2>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Upload the official college electoral roll (.xlsx / .xls) used as the source of truth for student verification.
                    </p>
                </div>

                {!loadingStatus && (
                    <div className="flex flex-wrap items-center gap-2">
                        <div className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${active?.activeVersion ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                            <Database className="w-3.5 h-3.5" />
                            {active?.activeVersion
                                ? `Active List: v${active.activeVersion} (${active.activeTotalRecords} records)`
                                : 'No Active Electoral List'}
                        </div>
                        {active?.activeVersion > 0 && (
                            <button
                                type="button"
                                onClick={handleRemoveActiveRoll}
                                disabled={removing}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 transition disabled:opacity-50"
                            >
                                {removing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                Remove Roll
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div className="p-6 space-y-6">
                {/* Active Electoral List Details */}
                {active?.activeVersion > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200 text-sm">
                        <div>
                            <span className="text-gray-500 block text-xs uppercase">Active Version</span>
                            <span className="font-bold text-gray-900">v{active.activeVersion}</span>
                        </div>
                        <div>
                            <span className="text-gray-500 block text-xs uppercase">File Name</span>
                            <span className="font-medium text-gray-900 break-all">{active.activeFileName}</span>
                        </div>
                        <div>
                            <span className="text-gray-500 block text-xs uppercase">Total Imported Records</span>
                            <span className="font-bold text-green-700">{active.activeTotalRecords}</span>
                        </div>
                        <div>
                            <span className="text-gray-500 block text-xs uppercase">Activated At</span>
                            <span className="font-medium text-gray-900">{formatTimestamp(active.activeActivatedAt || active.activeUploadedAt)}</span>
                        </div>
                    </div>
                )}

                {/* Upload Form */}
                {!preview && (
                    <form onSubmit={handlePreviewUpload} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".xlsx,.xls"
                            onChange={handleFileSelect}
                            className="flex-1 text-sm text-gray-700 file:mr-4 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-green-50 file:text-green-800 hover:file:bg-green-100 border border-gray-200 rounded-lg p-1.5"
                        />
                        <button
                            type="submit"
                            disabled={uploading || !selectedFile}
                            className="bg-christmas-green hover:bg-green-800 text-white font-bold py-2.5 px-5 rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {uploading ? (
                                <><Loader2 className="w-4 h-4 animate-spin" /> Parsing...</>
                            ) : (
                                <><Upload className="w-4 h-4" /> Upload &amp; Preview</>
                            )}
                        </button>
                    </form>
                )}

                {error && (
                    <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded-lg text-sm flex items-center gap-2">
                        <XCircle className="w-4 h-4 shrink-0 text-red-600" />
                        <span>{error}</span>
                    </div>
                )}

                {successMsg && (
                    <div className="bg-green-50 border border-green-200 text-green-800 p-3 rounded-lg text-sm flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-green-600" />
                        <span>{successMsg}</span>
                    </div>
                )}

                {/* Staged Preview Panel */}
                {preview && (
                    <div className="border-2 border-christmas-green/40 rounded-xl p-5 bg-green-50/30 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">
                                    Import Preview: {preview.fileName}
                                </h3>
                                <p className="text-xs text-gray-600">
                                    Worksheet: <strong>{preview.sheetName}</strong> • Column Mapping: <strong>{preview.mappingMode}</strong>
                                </p>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={handleCancel}
                                    disabled={activating}
                                    className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 font-semibold text-sm hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleActivate}
                                    disabled={activating || preview.summary.validRows === 0}
                                    className="px-4 py-2 rounded-lg bg-christmas-green hover:bg-green-800 text-white font-bold text-sm flex items-center gap-2 disabled:opacity-50"
                                >
                                    {activating ? (
                                        <><Loader2 className="w-4 h-4 animate-spin" /> Activating...</>
                                    ) : (
                                        <><CheckCircle2 className="w-4 h-4" /> Confirm &amp; Activate ({preview.summary.validRows})</>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Summary Counters */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                            <div className="bg-white p-3 rounded-lg border border-gray-200">
                                <div className="text-xs text-gray-500">Total Rows</div>
                                <div className="text-xl font-bold text-gray-800">{preview.summary.totalRows}</div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border border-green-200">
                                <div className="text-xs text-green-700">Valid Records</div>
                                <div className="text-xl font-bold text-green-700">{preview.summary.validRows}</div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border border-amber-200">
                                <div className="text-xs text-amber-700">Duplicates</div>
                                <div className="text-xl font-bold text-amber-700">{preview.summary.duplicateRows}</div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border border-red-200">
                                <div className="text-xs text-red-700">Missing Fields</div>
                                <div className="text-xl font-bold text-red-700">{preview.summary.missingFieldRows}</div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border border-red-200">
                                <div className="text-xs text-red-700">Invalid Rows</div>
                                <div className="text-xl font-bold text-red-700">{preview.summary.invalidRows}</div>
                            </div>
                        </div>

                        {/* Detected Column Mapping */}
                        <div className="bg-white p-3 rounded-lg border border-gray-200 text-xs">
                            <span className="font-bold text-gray-700 mr-2">Detected Columns:</span>
                            {Object.entries(preview.detectedColumns || {}).map(([k, v]) => (
                                <span key={k} className="inline-block bg-gray-100 text-gray-700 px-2 py-0.5 rounded mr-2 mb-1">
                                    <strong>{k}</strong> ← {v}
                                </span>
                            ))}
                        </div>

                        {/* Validation Issues */}
                        {preview.issues?.length > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
                                <h4 className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                                    Flagged Rows ({preview.issues.length})
                                </h4>
                                <div className="max-h-40 overflow-y-auto text-xs space-y-1">
                                    {preview.issues.map((issue, idx) => (
                                        <div key={idx} className="bg-white p-2 rounded border border-amber-100 flex justify-between gap-2">
                                            <span>
                                                <strong>Row {issue.rowNumber}</strong> ({issue.type}): {issue.reason}
                                            </span>
                                            <span className="font-mono text-gray-500 shrink-0">{issue.identifier}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Sample Extracted Rows */}
                        <div>
                            <h4 className="text-xs font-bold text-gray-600 uppercase mb-2">
                                Preview (First {preview.previewRows.length} Valid Records)
                            </h4>
                            <div className="overflow-x-auto bg-white rounded-lg border border-gray-200 max-h-72">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-gray-50 text-gray-600 sticky top-0">
                                        <tr>
                                            <th className="p-2.5">Sl</th>
                                            <th className="p-2.5">Roll</th>
                                            <th className="p-2.5">KTU ID / Admn No</th>
                                            <th className="p-2.5">Sem</th>
                                            <th className="p-2.5">Dept</th>
                                            <th className="p-2.5">Name</th>
                                            <th className="p-2.5">Gender</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {preview.previewRows.map((row, i) => (
                                            <tr key={i}>
                                                <td className="p-2.5 text-gray-500">{row.serialNumber}</td>
                                                <td className="p-2.5 font-mono">{row.rollNumber}</td>
                                                <td className="p-2.5 font-mono font-semibold">{row.identifier}</td>
                                                <td className="p-2.5">{row.semester}</td>
                                                <td className="p-2.5">{row.department}</td>
                                                <td className="p-2.5 font-medium">{row.name}</td>
                                                <td className="p-2.5 text-gray-500">{row.gender}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* Import History */}
                {statusData.history?.length > 0 && (
                    <div>
                        <h3 className="text-xs font-bold text-gray-500 uppercase mb-2 flex items-center gap-1.5">
                            <History className="w-3.5 h-3.5" /> Import History
                        </h3>
                        <div className="overflow-x-auto border border-gray-200 rounded-lg">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-gray-50 text-gray-600">
                                    <tr>
                                        <th className="p-2.5">File Name</th>
                                        <th className="p-2.5">Version</th>
                                        <th className="p-2.5">Total</th>
                                        <th className="p-2.5">Imported</th>
                                        <th className="p-2.5">Dup / Missing / Invalid</th>
                                        <th className="p-2.5">Uploaded</th>
                                        <th className="p-2.5">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {statusData.history.map((item) => (
                                        <tr key={item.id}>
                                            <td className="p-2.5 font-medium">{item.fileName}</td>
                                            <td className="p-2.5">{item.activeVersion ? `v${item.activeVersion}` : '-'}</td>
                                            <td className="p-2.5">{item.totalRows}</td>
                                            <td className="p-2.5 font-semibold text-green-700">{item.importedRows}</td>
                                            <td className="p-2.5 text-gray-500">
                                                {item.duplicateRows || 0} / {item.missingFieldRows || 0} / {item.invalidRows || 0}
                                            </td>
                                            <td className="p-2.5 text-gray-500">{formatTimestamp(item.uploadedAt)}</td>
                                            <td className="p-2.5">
                                                <span className={`px-2 py-0.5 rounded-full font-semibold ${item.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
