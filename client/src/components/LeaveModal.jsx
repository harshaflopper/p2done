import React, { useState, useContext } from 'react';
import SearchSelect from './SearchSelect';
import ExamContext from '../context/ExamContext';
import { LEAVE_SESSION_LABELS } from '../utils/examUtils';

const parseDay = (d) => new Date(`${d}T00:00:00`);
const dayLabel = (d) => parseDay(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

// Faculty on leave on some days of the exam. The allocator and "Replace with
// free faculty" skip them on those days only. Saved on the exam straight away.
const LeaveModal = ({ isOpen, onClose, exam, faculty, dates, readOnly, onChanged }) => {
    const { setLeaves } = useContext(ExamContext);
    const [facultyId, setFacultyId] = useState('');
    const [pickedDates, setPickedDates] = useState([]);
    const [session, setSession] = useState('both');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (!isOpen || !exam) return null;

    const leaves = exam.leaves || [];
    const byId = Object.fromEntries(faculty.map(f => [f._id, f]));

    const save = async (next) => {
        setBusy(true);
        setError('');
        try {
            await setLeaves(exam._id, next);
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
        if (pickedDates.length === 0) { setError('Pick at least one day.'); return; }
        // A new entry for the same person and day replaces the old one
        const kept = leaves.filter(l => !(l.facultyId === facultyId && pickedDates.includes(l.date)));
        const added = pickedDates.map(date => ({ facultyId, date, session, reason: reason.trim() }));
        if (await save([...kept, ...added])) {
            setFacultyId('');
            setPickedDates([]);
            setSession('both');
            setReason('');
        }
    };

    const remove = (leave) => save(leaves.filter(l => l !== leave));

    // One row per person, their days listed
    const groups = {};
    leaves.forEach(l => { (groups[l.facultyId] = groups[l.facultyId] || []).push(l); });
    const groupList = Object.entries(groups)
        .map(([id, list]) => ({ id, person: byId[id], list: list.sort((a, b) => a.date.localeCompare(b.date)) }))
        .sort((a, b) => (a.person?.name || '').localeCompare(b.person?.name || ''));

    const toggleDate = (d) => setPickedDates(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort());

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-retro-dark/60 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-retro-white w-full max-w-2xl rounded-xl border-2 border-retro-dark shadow-paper flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b-2 border-retro-dark flex items-center justify-between bg-retro-cream/50 rounded-t-xl">
                    <div>
                        <h3 className="text-lg font-black uppercase tracking-tight">Faculty on Leave</h3>
                        <p className="text-[11px] font-bold text-retro-secondary">{exam.name}: they get no duty on these days. Allocate again after a change.</p>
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
                            {dates.length === 0 ? (
                                <p className="text-xs font-bold text-retro-secondary">Pick the exam dates first.</p>
                            ) : (
                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-retro-secondary">Days on leave</span>
                                        <button onClick={() => setPickedDates(pickedDates.length === dates.length ? [] : [...dates])} className="text-[10px] font-black uppercase text-retro-blue hover:underline">
                                            {pickedDates.length === dates.length ? 'Clear' : 'All days'}
                                        </button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {dates.map(d => {
                                            const on = pickedDates.includes(d);
                                            return (
                                                <button key={d} onClick={() => toggleDate(d)}
                                                    className={`px-2.5 py-1.5 rounded-lg border-2 text-[11px] font-black ${on ? 'bg-retro-dark text-white border-retro-dark' : 'bg-white border-retro-dark/25 hover:border-retro-dark'}`}>
                                                    {dayLabel(d)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                                {Object.entries(LEAVE_SESSION_LABELS).map(([key, label]) => (
                                    <button key={key} onClick={() => setSession(key)}
                                        className={`px-3 py-1.5 rounded-lg border-2 text-[11px] font-black uppercase ${session === key ? 'bg-retro-blue text-white border-retro-dark' : 'bg-white border-retro-dark/25'}`}>
                                        {label}
                                    </button>
                                ))}
                                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason (optional)"
                                    className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs" />
                                <button onClick={add} disabled={busy}
                                    className="px-4 py-1.5 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">
                                    Add Leave
                                </button>
                            </div>
                            {error && <p className="text-xs font-bold text-retro-red">{error}</p>}
                        </div>
                    )}

                    {groupList.length === 0 ? (
                        <p className="text-center text-sm font-bold text-retro-secondary py-6">Nobody is on leave for this exam.</p>
                    ) : (
                        <ul className="divide-y-2 divide-retro-dark/10 rounded-xl border-2 border-retro-dark/20">
                            {groupList.map(g => (
                                <li key={g.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2">
                                    <div className="sm:w-56 shrink-0">
                                        <div className="text-sm font-bold">{g.person?.name || 'Removed faculty'}</div>
                                        <div className="text-[10px] font-bold text-retro-secondary">{g.person?.department}</div>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {g.list.map(l => (
                                            <span key={`${l.date}-${l.session}`} title={l.reason || ''} className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-slate-100 border-2 border-slate-300 text-[11px] font-black">
                                                {dayLabel(l.date)}{l.session !== 'both' ? ` · ${l.session === 'morning' ? 'AM' : 'PM'}` : ''}
                                                {!readOnly && (
                                                    <button onClick={() => remove(l)} disabled={busy} className="text-slate-500 hover:text-retro-red" aria-label="Remove leave"><i className="bi bi-x"></i></button>
                                                )}
                                            </span>
                                        ))}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
};

export default LeaveModal;
