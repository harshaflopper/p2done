import React, { useState } from 'react';
import axios from 'axios';
import { FACULTY_COLUMNS, readFacultyRows } from '../utils/facultyExcel';

const ImportFacultyModal = ({ department, onClose, onImported }) => {
    const [fileName, setFileName] = useState('');
    const [rows, setRows] = useState([]);
    const [preview, setPreview] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleFile = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setFileName(file.name);
        setPreview(null);
        setError('');
        setLoading(true);
        try {
            const parsed = await readFacultyRows(file);
            if (parsed.length === 0) {
                setError('No faculty rows found. Use the template columns: ' + FACULTY_COLUMNS.join(', '));
                return;
            }
            const res = await axios.post('/api/faculty/import', { department, rows: parsed, apply: false });
            setRows(parsed);
            setPreview(res.data);
        } catch (err) {
            console.error(err);
            setError(err.response?.data?.msg || 'Could not read this file. Please use the downloaded template.');
        } finally {
            setLoading(false);
        }
    };

    const handleConfirm = async () => {
        setLoading(true);
        try {
            await axios.post('/api/faculty/import', { department, rows, apply: true });
            onImported();
        } catch (err) {
            console.error(err);
            setError(err.response?.data?.msg || 'Import failed.');
            setLoading(false);
        }
    };

    const hasErrors = preview && preview.errors.length > 0;

    const SummaryBlock = ({ title, names, color }) => (
        <div className={`rounded-lg border-2 p-3 ${color}`}>
            <div className="text-[10px] font-black uppercase tracking-widest">{title}</div>
            <div className="text-2xl font-black mt-1">{names.length}</div>
            {names.length > 0 && (
                <div className="text-[10px] font-bold mt-1 max-h-20 overflow-y-auto leading-relaxed opacity-80">
                    {names.join(', ')}
                </div>
            )}
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-retro-dark/80 backdrop-blur-sm transition-opacity">
            <div className="bg-white rounded-xl shadow-paper w-full max-w-2xl overflow-hidden border-2 border-retro-dark">
                <div className="px-6 py-5 border-b-2 border-retro-dark bg-retro-blue flex justify-between items-center">
                    <div>
                        <h3 className="text-xl font-black text-white uppercase tracking-tight">Upload Faculty List</h3>
                        <p className="text-[10px] font-bold text-white/80 uppercase tracking-widest mt-0.5">{department}</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-white/80 hover:text-white transition-colors w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/20"
                    >
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>

                <div className="p-8 space-y-5 bg-retro-white">
                    <p className="text-xs font-bold text-retro-secondary leading-relaxed">
                        The file must be the <span className="text-retro-dark">complete current list</span> for this department.
                        Faculty with matching initials are replaced, new ones are added, and anyone not in the file is removed.
                    </p>

                    <label className="flex items-center justify-center gap-3 w-full px-4 py-6 rounded-lg border-2 border-dashed border-retro-dark/30 bg-retro-cream/20 hover:border-retro-blue hover:bg-retro-blue/5 cursor-pointer transition-all">
                        <i className="bi bi-file-earmark-excel-fill text-2xl text-emerald-700"></i>
                        <span className="font-bold text-sm text-retro-dark">{fileName || 'Choose an Excel file (.xlsx)'}</span>
                        <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFile} />
                    </label>

                    {loading && !preview && (
                        <p className="text-xs font-black text-retro-secondary uppercase tracking-widest text-center">Reading file...</p>
                    )}

                    {error && (
                        <div className="bg-retro-red/10 border-2 border-retro-red text-retro-red px-4 py-3 rounded-lg text-xs font-bold">{error}</div>
                    )}

                    {preview && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-3 gap-3">
                                <SummaryBlock title="New" names={preview.added} color="border-emerald-300 bg-emerald-50 text-emerald-900" />
                                <SummaryBlock title="Replaced" names={preview.replaced} color="border-retro-blue/40 bg-retro-blue/10 text-retro-dark" />
                                <SummaryBlock title="Removed" names={preview.removed} color="border-retro-red/40 bg-retro-red/10 text-retro-red" />
                            </div>
                            {hasErrors && (
                                <div className="border-2 border-retro-red rounded-lg p-3 bg-retro-red/5">
                                    <div className="text-[10px] font-black uppercase tracking-widest text-retro-red mb-2">
                                        {preview.errors.length} row(s) to fix before importing
                                    </div>
                                    <ul className="text-xs font-bold text-retro-red space-y-1 max-h-32 overflow-y-auto">
                                        {preview.errors.map(e => <li key={e.row}>Row {e.row}: {e.msg}</li>)}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="px-8 py-5 bg-retro-cream/30 border-t-2 border-retro-dark/10 flex justify-end gap-4">
                    <button
                        type="button"
                        className="px-6 py-2.5 rounded-lg font-bold text-retro-secondary hover:text-retro-dark hover:bg-retro-dark/5 transition-colors uppercase tracking-wider text-xs"
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={!preview || hasErrors || loading}
                        className="px-8 py-2.5 rounded-lg font-black text-white bg-emerald-600 hover:bg-emerald-500 shadow-paper hover:translate-y-[-2px] active:translate-y-[0px] transition-all border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center gap-2 disabled:opacity-40 disabled:hover:translate-y-0"
                    >
                        <i className="bi bi-check-lg text-lg"></i>
                        Confirm Import
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ImportFacultyModal;
