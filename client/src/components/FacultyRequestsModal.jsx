import React, { useState, useContext } from 'react';
import SearchSelect from './SearchSelect';
import ExamContext from '../context/ExamContext';
import { requestLabel, SEMESTERS } from '../utils/examUtils';

// Approved requests of individual faculty for one exam (for example through the Principal):
//   Available only from / to  - duties only inside these dates
//   Only these semesters      - duties only in sessions tagged with these semesters (Step 2)
// Both can be combined. The allocator and "Replace with free faculty" follow them like leave,
// and people with a request may be given duties on back-to-back days, because their
// available days are limited. Saved on the exam straight away.
const FacultyRequestsModal = ({ isOpen, onClose, exam, faculty, readOnly, onChanged }) => {
    const { setFacultyRequests } = useContext(ExamContext);
    const [facultyId, setFacultyId] = useState('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [semesters, setSemesters] = useState([]);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (!isOpen || !exam) return null;

    const requests = exam.facultyRequests || [];
    const byId = Object.fromEntries(faculty.map(f => [f._id, f]));

    const save = async (next) => {
        setBusy(true);
        setError('');
        try {
            await setFacultyRequests(exam._id, next);
            onChanged?.();
            return true;
        } catch (err) {
            setError(err.response?.data?.msg || 'Could not save. Try again.');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const add = async () => {
        if (!facultyId) { setError('Choose a faculty member.'); return; }
        if (!from && !to && semesters.length === 0) { setError('Give the available dates, the semesters, or both.'); return; }
        if (from && to && from > to) { setError('The "to" date is before the "from" date.'); return; }
        // A new request for the same person replaces the old one
        const kept = requests.filter(r => r.facultyId !== facultyId);
        if (await save([...kept, { facultyId, from, to, semesters, reason: reason.trim() }])) {
            setFacultyId('');
            setFrom('');
            setTo('');
            setSemesters([]);
            setReason('');
        }
    };

    const remove = (request) => save(requests.filter(r => r !== request));
    const toggleSem = (n) => setSemesters(prev => prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n].sort((a, b) => a - b));

    const list = [...requests].sort((a, b) => (byId[a.facultyId]?.name || '').localeCompare(byId[b.facultyId]?.name || ''));
    const dateField = 'px-3 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs';

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-retro-dark/60 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-retro-white w-full max-w-2xl rounded-xl border-2 border-retro-dark shadow-paper flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b-2 border-retro-dark flex items-center justify-between bg-retro-cream/50 rounded-t-xl">
                    <div>
                        <h3 className="text-lg font-black uppercase tracking-tight">Faculty Requests</h3>
                        <p className="text-[11px] font-bold text-retro-secondary">{exam.name}: approved requests of individual faculty. Allocate again after a change.</p>
                    </div>
                    <button onClick={onClose} className="w-9 h-9 rounded-lg hover:bg-retro-dark/5 flex items-center justify-center" aria-label="Close"><i className="bi bi-x-lg"></i></button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto">
                    {!readOnly && (
                        <div className="space-y-3 rounded-xl border-2 border-retro-dark/20 p-4">
                            <SearchSelect
                                options={faculty.filter(f => f.isActive).map(f => ({
                                    value: f._id,
                                    label: `${f.name} (${f.initials || 'N/A'})`,
                                    detail: f.department,
                                    keywords: f.designation
                                }))}
                                value={facultyId}
                                onChange={setFacultyId}
                                placeholder="Choose faculty member"
                                searchPlaceholder="Search name, initials or dept..."
                                buttonClassName="px-3 py-2 rounded-lg border-2 border-retro-dark font-bold text-xs"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest text-retro-secondary w-36">Available only</span>
                                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Available from" className={dateField} />
                                <span className="text-xs font-bold">to</span>
                                <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="Available to" className={dateField} />
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-black uppercase tracking-widest text-retro-secondary w-36">Only semesters</span>
                                {SEMESTERS.map(n => (
                                    <button key={n} onClick={() => toggleSem(n)}
                                        className={`w-9 py-1.5 rounded-lg border-2 text-[11px] font-black ${semesters.includes(n) ? 'bg-retro-blue text-white border-retro-dark' : 'bg-white border-retro-dark/25 hover:border-retro-dark'}`}>
                                        {n}
                                    </button>
                                ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason, e.g. approved by Principal on 16/12/2026 (optional)"
                                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs" />
                                <button onClick={add} disabled={busy}
                                    className="px-4 py-1.5 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">
                                    Add Request
                                </button>
                            </div>
                            <p className="text-[11px] font-bold text-retro-secondary">
                                Leave either part empty if it does not apply. Semester requests need the semester set for each session in Step 2. People with a request can be given duties on back-to-back days.
                            </p>
                            {error && <p className="text-xs font-bold text-retro-red">{error}</p>}
                        </div>
                    )}

                    {list.length === 0 ? (
                        <p className="text-center text-sm font-bold text-retro-secondary py-6">No faculty requests for this exam.</p>
                    ) : (
                        <ul className="divide-y-2 divide-retro-dark/10 rounded-xl border-2 border-retro-dark/20">
                            {list.map(r => {
                                const person = byId[r.facultyId];
                                return (
                                    <li key={r.facultyId} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2">
                                        <div className="flex-1 min-w-0">
                                            <div className="text-sm font-bold">{person?.name || 'Removed faculty'}</div>
                                            <div className="text-[10px] font-bold text-retro-secondary">
                                                {person?.department}{r.reason ? ` · ${r.reason}` : ''}
                                            </div>
                                        </div>
                                        <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border-2 text-[11px] font-black bg-sky-50 border-sky-300 text-sky-900">
                                            {requestLabel(r)}
                                            {!readOnly && (
                                                <button onClick={() => remove(r)} disabled={busy} className="hover:text-retro-red" aria-label={`Remove request of ${person?.name || ''}`}><i className="bi bi-x"></i></button>
                                            )}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
};

export default FacultyRequestsModal;
