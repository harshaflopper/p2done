import React, { useState, useContext } from 'react';
import ExamContext from '../context/ExamContext';
import { deptRuleLabel } from '../utils/examUtils';

// Department requests for one exam, e.g. a department with regular classes running.
//   Not in this exam   - nobody from the department gets duty in this exam
//   Max N per session  - at most N people from the department in any one session
// The allocator and "Replace with free faculty" follow these like leave.
// Duties a department misses are made up in later exams of the same academic year,
// because everyone is allocated by their year total. Saved on the exam straight away.
const DeptRulesModal = ({ isOpen, onClose, exam, faculty, readOnly, onChanged }) => {
    const { setDeptRules } = useContext(ExamContext);
    const [department, setDepartment] = useState('');
    const [mode, setMode] = useState('limit');
    const [max, setMax] = useState(1);
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (!isOpen || !exam) return null;

    const rules = exam.deptRules || [];
    const active = faculty.filter(f => f.isActive);
    const sizeOf = (dept) => active.filter(f => f.department === dept).length;
    const departments = [...new Set(faculty.map(f => f.department).filter(Boolean))].sort();

    const save = async (next) => {
        setBusy(true);
        setError('');
        try {
            await setDeptRules(exam._id, next);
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
        if (!department) { setError('Choose a department.'); return; }
        const n = Math.max(1, parseInt(max, 10) || 1);
        if (from && to && from > to) { setError('The "to" date is before the "from" date.'); return; }
        // A new rule for the same department replaces the old one
        const kept = rules.filter(r => r.department !== department);
        if (await save([...kept, { department, mode, max: n, from, to, reason: reason.trim() }])) {
            setDepartment('');
            setMode('limit');
            setMax(1);
            setFrom('');
            setTo('');
            setReason('');
        }
    };

    const remove = (rule) => save(rules.filter(r => r !== rule));

    const modeBtn = (key, label) => (
        <button key={key} onClick={() => setMode(key)}
            className={`px-3 py-1.5 rounded-lg border-2 text-[11px] font-black uppercase ${mode === key ? 'bg-retro-blue text-white border-retro-dark' : 'bg-white border-retro-dark/25'}`}>
            {label}
        </button>
    );

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-retro-dark/60 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-retro-white w-full max-w-2xl rounded-xl border-2 border-retro-dark shadow-paper flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b-2 border-retro-dark flex items-center justify-between bg-retro-cream/50 rounded-t-xl">
                    <div>
                        <h3 className="text-lg font-black uppercase tracking-tight">Department Rules</h3>
                        <p className="text-[11px] font-bold text-retro-secondary">{exam.name}: requests from departments, for this exam only. Allocate again after a change.</p>
                    </div>
                    <button onClick={onClose} className="w-9 h-9 rounded-lg hover:bg-retro-dark/5 flex items-center justify-center" aria-label="Close"><i className="bi bi-x-lg"></i></button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto">
                    {!readOnly && (
                        <div className="space-y-3 rounded-xl border-2 border-retro-dark/20 p-4">
                            <select value={department} onChange={(e) => { setDepartment(e.target.value); setError(''); }}
                                className="w-full px-3 py-2 rounded-lg border-2 border-retro-dark bg-white font-bold text-xs outline-none focus:border-retro-blue">
                                <option value="">Choose department</option>
                                {departments.map(d => (
                                    <option key={d} value={d}>{d} ({sizeOf(d)} active)</option>
                                ))}
                            </select>
                            <div className="flex flex-wrap items-center gap-2">
                                {modeBtn('exclude', 'Not in this exam')}
                                {modeBtn('limit', 'Max per session')}
                                {mode === 'limit' && (
                                    <label className="flex items-center gap-1.5 text-[11px] font-black uppercase">
                                        <input type="number" min={1} max={50} value={max} onChange={(e) => setMax(e.target.value)}
                                            className="w-16 px-2 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs text-center" />
                                        per session
                                    </label>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest text-retro-secondary">Only between</span>
                                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Rule from"
                                    className="px-3 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs" />
                                <span className="text-xs font-bold">and</span>
                                <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="Rule to"
                                    className="px-3 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs" />
                                <span className="text-[11px] font-bold text-retro-secondary">(leave empty for the whole exam)</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason, e.g. letter from HoD dated 08/12/2026 (optional)"
                                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs" />
                                <button onClick={add} disabled={busy}
                                    className="px-4 py-1.5 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">
                                    Add Rule
                                </button>
                            </div>
                            <p className="text-[11px] font-bold text-retro-secondary">
                                Deputies and invigilators count together in the limit. Duties the department misses here are made up in later exams of this academic year.
                            </p>
                            {error && <p className="text-xs font-bold text-retro-red">{error}</p>}
                        </div>
                    )}

                    {rules.length === 0 ? (
                        <p className="text-center text-sm font-bold text-retro-secondary py-6">No department rules for this exam.</p>
                    ) : (
                        <ul className="divide-y-2 divide-retro-dark/10 rounded-xl border-2 border-retro-dark/20">
                            {[...rules].sort((a, b) => a.department.localeCompare(b.department)).map(r => (
                                <li key={r.department} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2">
                                    <div className="flex-1 min-w-0">
                                        <div className="text-sm font-bold">{r.department}</div>
                                        <div className="text-[10px] font-bold text-retro-secondary">
                                            {sizeOf(r.department)} active{r.reason ? ` · ${r.reason}` : ''}
                                        </div>
                                    </div>
                                    <span className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border-2 text-[11px] font-black ${r.mode === 'exclude' ? 'bg-red-50 border-red-300 text-red-800' : 'bg-amber-50 border-amber-400 text-amber-900'}`}>
                                        {deptRuleLabel(r)}
                                        {!readOnly && (
                                            <button onClick={() => remove(r)} disabled={busy} className="hover:text-retro-red" aria-label={`Remove rule for ${r.department}`}><i className="bi bi-x"></i></button>
                                        )}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
};

export default DeptRulesModal;
