import { useState, useEffect, useRef } from 'react';
import API_URL from '../config';
import PixelSprite from './PixelSprite';

function formatTimestamp(ts) {
    if (!ts) return 'N/A';
    if (ts._seconds) return new Date(ts._seconds * 1000).toLocaleString();
    return new Date(ts).toLocaleString();
}

export default function ElectoralImportSection() {
    const fileInputRef = useRef(null);
    const [statusData, setStatusData] = useState({ activeList: null });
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
        <section className="x8-card">
            <div className="x8-card__head x8-card__head--green flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <PixelSprite name="tree" scale={2} />
                    <span>Electoral Roll Management</span>
                </div>

                {!loadingStatus && (
                    <div className="flex flex-wrap items-center gap-2">
                        <span className={`x8-badge ${active?.activeVersion ? 'x8-badge--gold' : 'x8-badge--red'}`}>
                            {active?.activeVersion
                                ? `Active: v${active.activeVersion} (${active.activeTotalRecords})`
                                : 'No Active List'}
                        </span>
                        {active?.activeVersion > 0 && (
                            <button
                                type="button"
                                onClick={handleRemoveActiveRoll}
                                disabled={removing}
                                className="x8-btn x8-btn--sm x8-btn--night"
                            >
                                {removing ? 'Removing...' : 'Remove Roll'}
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div className="space-y-5">
                {/* Active Electoral List Details */}
                {active?.activeVersion > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="x8-stat py-3 px-2">
                            <span className="x8-stat__value" style={{ fontSize: '18px' }}>v{active.activeVersion}</span>
                            <span className="x8-stat__label">Active Version</span>
                        </div>
                        <div className="x8-stat py-3 px-2">
                            <span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-green-hi)' }}>{active.activeTotalRecords}</span>
                            <span className="x8-stat__label">Records</span>
                        </div>
                        <div className="x8-px p-3 col-span-1 sm:col-span-2 flex flex-col justify-center gap-1 min-w-0" style={{ '--bd': 'var(--x8-night-600)', background: 'var(--x8-night-900)' }}>
                            <span className="x8-h4 break-words" style={{ color: 'var(--x8-gold)' }}>File: {active.activeFileName}</span>
                            <span className="x8-text-sm x8-muted">Activated: {formatTimestamp(active.activeActivatedAt || active.activeUploadedAt)}</span>
                        </div>
                    </div>
                )}

                {/* Upload Form using Pixel Dropzone */}
                {!preview && (
                    <form onSubmit={handlePreviewUpload} className="space-y-4">
                        <label className={`x8-dropzone ${selectedFile ? 'is-done' : ''}`}>
                            <PixelSprite name="gift" scale={3} />
                            <span className="x8-display" style={{ fontSize: '11px' }}>
                                {selectedFile ? selectedFile.name : 'Click to select Electoral Excel'}
                            </span>
                            <span className="x8-muted x8-text-sm">.xlsx or .xls</span>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".xlsx,.xls"
                                onChange={handleFileSelect}
                                className="x8-sr-only"
                            />
                        </label>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={uploading || !selectedFile}
                                className="x8-btn x8-btn--green w-full sm:w-auto sm:min-w-[240px]"
                            >
                                {uploading ? 'Parsing Excel...' : 'Upload & Preview'}
                            </button>
                        </div>
                    </form>
                )}

                {error && (
                    <div className="x8-alert x8-alert--err">
                        <div>{error}</div>
                    </div>
                )}

                {successMsg && (
                    <div className="x8-alert x8-alert--ok">
                        <div>{successMsg}</div>
                    </div>
                )}

                {/* Staged Preview Panel */}
                {preview && (
                    <div className="x8-px p-4 space-y-5" style={{ '--bd': 'var(--x8-gold)', background: 'var(--x8-night-900)' }}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="x8-h3" style={{ color: 'var(--x8-gold)' }}>
                                    Preview: {preview.fileName}
                                </h3>
                                <p className="x8-text-sm x8-muted">
                                    Sheet: {preview.sheetName} • Mapping: {preview.mappingMode}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={handleCancel}
                                    disabled={activating}
                                    className="x8-btn x8-btn--sm x8-btn--night"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleActivate}
                                    disabled={activating || preview.summary.validRows === 0}
                                    className="x8-btn x8-btn--sm x8-btn--green"
                                >
                                    {activating ? 'Activating...' : `Activate (${preview.summary.validRows})`}
                                </button>
                            </div>
                        </div>

                        {/* Summary Counters */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            <div className="x8-stat py-2"><span className="x8-stat__value" style={{ fontSize: '18px' }}>{preview.summary.totalRows}</span><span className="x8-stat__label">Total</span></div>
                            <div className="x8-stat py-2"><span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-green-hi)' }}>{preview.summary.validRows}</span><span className="x8-stat__label">Valid</span></div>
                            <div className="x8-stat py-2"><span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-gold)' }}>{preview.summary.duplicateRows}</span><span className="x8-stat__label">Duplicates</span></div>
                            <div className="x8-stat py-2"><span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-red-hi)' }}>{preview.summary.missingFieldRows}</span><span className="x8-stat__label">Missing</span></div>
                            <div className="x8-stat py-2 col-span-2 sm:col-span-1"><span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-red-hi)' }}>{preview.summary.invalidRows}</span><span className="x8-stat__label">Invalid</span></div>
                        </div>

                        {/* Flagged Rows */}
                        {preview.issues?.length > 0 && (
                            <div className="x8-alert x8-alert--warn">
                                <div className="w-full space-y-2">
                                    <span className="x8-alert__title">Flagged Rows ({preview.issues.length})</span>
                                    <div className="max-h-36 overflow-y-auto space-y-1 text-base">
                                        {preview.issues.map((issue, idx) => (
                                            <div key={idx} className="flex flex-wrap justify-between gap-2 border-b border-white/10 pb-1">
                                                <span>Row {issue.rowNumber} ({issue.type}): {issue.reason}</span>
                                                <span className="font-mono">{issue.identifier}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Preview Table */}
                        <div className="x8-table-wrap max-h-72 overflow-y-auto">
                            <table className="x8-table">
                                <thead>
                                    <tr>
                                        <th>Sl</th>
                                        <th>Roll</th>
                                        <th>ID</th>
                                        <th>Sem</th>
                                        <th>Dept</th>
                                        <th>Name</th>
                                        <th>Gender</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {preview.previewRows.map((row, i) => (
                                        <tr key={i}>
                                            <td>{row.serialNumber}</td>
                                            <td>{row.rollNumber}</td>
                                            <td>{row.identifier}</td>
                                            <td>{row.semester}</td>
                                            <td>{row.department}</td>
                                            <td>{row.name}</td>
                                            <td>{row.gender}</td>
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
