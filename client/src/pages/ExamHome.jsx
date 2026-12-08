import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { useNavigate } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import ExamContext from '../context/ExamContext';
import { EXAM_NAME_SUGGESTIONS, STATUS_LABELS, STATUS_STYLES, examDateRange } from '../utils/examUtils';

// Home: choose the academic year and the exam to work on; see the year's duty counts
const ExamHome = () => {
    const navigate = useNavigate();
    const { user } = useContext(AuthContext);
    const {
        loaded, years, exams, yearExams, selectedYear, selectedExam,
        selectYear, selectExam, createYear, createExam, renameExam, unlockExam, lockExam, deleteExam
    } = useContext(ExamContext);
    const isAdmin = user?.role === 'admin';

    const [adding, setAdding] = useState(false);
    const [newName, setNewName] = useState('');
    const [renamingId, setRenamingId] = useState(null);
    const [renameValue, setRenameValue] = useState('');
    const [confirmRemoveId, setConfirmRemoveId] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const [summary, setSummary] = useState(null);
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (!selectedYear) return;
        axios.get(`/api/years/${selectedYear}/summary`)
            .then(res => setSummary(res.data))
            .catch(err => console.error('Error loading year summary:', err));
    }, [selectedYear, exams]);

    const run = async (fn) => {
        setBusy(true);
        setError('');
        try {
            await fn();
        } catch (err) {
            setError(err.response?.data?.msg || 'Something went wrong. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const open = (exam, page) => {
        selectExam(exam._id);
        navigate(page);
    };

    const usedNames = [...new Set(exams.map(e => e.name))];
    const suggestions = [...new Set([...EXAM_NAME_SUGGESTIONS, ...usedNames])];

    const visibleRows = (summary?.rows || []).filter(r => {
        if (!r.isActive && r.total === 0) return false;
        const q = search.trim().toLowerCase();
        return !q || r.name.toLowerCase().includes(q) || (r.initials || '').toLowerCase().includes(q) || (r.department || '').toLowerCase().includes(q);
    });

    const downloadSummary = () => {
        const rows = (summary?.rows || []).filter(r => r.isActive || r.total > 0).map(r => {
            const row = { Name: r.name, Initials: r.initials, Department: r.department, Designation: r.designation };
            summary.exams.forEach(e => { row[e.name] = r.counts[e._id] || 0; });
            row[`Total ${summary.year}`] = r.total;
            return row;
        });
        const sheet = XLSX.utils.json_to_sheet(rows);
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, sheet, `Duties ${summary.year}`);
        XLSX.writeFile(book, `Duty_Summary_${summary.year}.xlsx`);
    };

    if (!loaded) return null;

    const btn = 'px-3 py-1.5 rounded-lg border-2 border-retro-dark text-[10px] font-black uppercase tracking-wider transition-colors';

    return (
        <div className="space-y-8 pb-20 font-sans text-retro-dark">
            {/* Header and year */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b-2 border-retro-dark/10 pb-6">
                <div>
                    <h1 className="text-4xl font-black text-retro-dark tracking-tight">Choose Your Exam</h1>
                    <p className="text-sm font-bold text-retro-dark/70 mt-1">Pick the academic year, then open the exam you want to work on.</p>
                </div>
                {years.length > 0 && (
                    <div className="flex items-center gap-3">
                        <label className="text-[10px] font-black uppercase tracking-widest text-retro-dark/70">Academic Year</label>
                        <div className="relative">
                            <select
                                value={selectedYear || ''}
                                onChange={(e) => selectYear(e.target.value)}
                                className="pl-4 pr-10 py-2.5 rounded-lg border-2 border-retro-dark bg-white font-black text-sm text-retro-dark appearance-none cursor-pointer shadow-paper"
                            >
                                {years.map(y => <option key={y.label} value={y.label}>{y.label}</option>)}
                            </select>
                            <i className="bi bi-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-xs pointer-events-none"></i>
                        </div>
                        {isAdmin && (
                            <button onClick={() => run(createYear)} disabled={busy} className={`${btn} bg-white hover:bg-retro-cream/40 py-2.5`}>
                                <i className="bi bi-calendar-plus mr-1"></i> Start Next Year
                            </button>
                        )}
                    </div>
                )}
            </div>

            {error && (
                <div className="bg-retro-red/10 border-2 border-retro-red text-retro-red px-4 py-3 rounded-lg text-xs font-bold">{error}</div>
            )}

            {years.length === 0 ? (
                <div className="max-w-xl mx-auto bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper p-8 text-center">
                    <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-retro-blue border-2 border-retro-dark flex items-center justify-center text-white text-2xl">
                        <i className="bi bi-calendar-plus-fill"></i>
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">No academic year yet</h3>
                    <p className="text-xs font-bold text-retro-secondary mt-1 mb-6">Start the current academic year, then add its exams.</p>
                    {isAdmin && (
                        <button onClick={() => run(createYear)} disabled={busy} className="px-6 py-3 rounded-lg font-black text-white bg-retro-blue border-2 border-retro-dark shadow-paper uppercase tracking-wider text-xs">
                            Start Academic Year
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* Exam cards */}
                    <section className="space-y-3">
                        <h2 className="text-[10px] font-black uppercase tracking-widest text-retro-dark/70">Exams in {selectedYear}</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {yearExams.map(exam => {
                                const isSelected = selectedExam?._id === exam._id;
                                return (
                                    <div key={exam._id} className={`bg-retro-white rounded-xl border-2 border-retro-dark p-5 flex flex-col gap-3 transition-all ${isSelected ? 'shadow-paper ring-4 ring-retro-blue/30' : 'hover:shadow-paper'}`}>
                                        <div className="flex items-start justify-between gap-2">
                                            {renamingId === exam._id ? (
                                                <div className="flex-1 flex gap-2">
                                                    <input
                                                        autoFocus
                                                        value={renameValue}
                                                        onChange={(e) => setRenameValue(e.target.value)}
                                                        className="flex-1 min-w-0 px-2 py-1 rounded-lg border-2 border-retro-blue font-bold text-sm"
                                                    />
                                                    <button onClick={() => run(async () => { await renameExam(exam._id, renameValue); setRenamingId(null); })} className={`${btn} bg-retro-blue text-white`}>Save</button>
                                                    <button onClick={() => setRenamingId(null)} className={`${btn} bg-white`}>Cancel</button>
                                                </div>
                                            ) : (
                                                <h3 className="text-lg font-black leading-tight">{exam.name}</h3>
                                            )}
                                            <span className={`shrink-0 px-2.5 py-0.5 rounded-full border-2 text-[10px] font-black uppercase tracking-wider ${STATUS_STYLES[exam.status]}`}>
                                                {STATUS_LABELS[exam.status]}{exam.status === 'completed' && exam.unlocked ? ' · Unlocked' : ''}
                                            </span>
                                        </div>
                                        <p className="text-xs font-bold text-retro-secondary">
                                            <i className="bi bi-calendar3 mr-1.5"></i>{examDateRange(exam)}
                                            {exam.sessions > 0 && <span> · {exam.sessions} sessions</span>}
                                        </p>
                                        <div className="flex gap-2 mt-auto">
                                            <button onClick={() => open(exam, '/exam-allotment')} className="flex-1 px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider hover:bg-retro-blue transition-colors">
                                                Allotment
                                            </button>
                                            <button onClick={() => open(exam, '/room-allotment')} disabled={exam.sessions === 0} className="flex-1 px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-white text-retro-dark text-xs font-black uppercase tracking-wider hover:bg-retro-cream/40 transition-colors disabled:opacity-40">
                                                Reports
                                            </button>
                                        </div>
                                        {isAdmin && renamingId !== exam._id && (
                                            <div className="flex flex-wrap gap-3 pt-2 border-t-2 border-retro-dark/10 text-[10px] font-black uppercase tracking-wider">
                                                <button onClick={() => { setRenamingId(exam._id); setRenameValue(exam.name); }} className="text-retro-secondary hover:text-retro-dark">Rename</button>
                                                {exam.status === 'completed' && !exam.unlocked && (
                                                    <button onClick={() => run(() => unlockExam(exam._id))} className="text-retro-secondary hover:text-retro-dark">Unlock</button>
                                                )}
                                                {exam.status === 'completed' && exam.unlocked && (
                                                    <button onClick={() => run(() => lockExam(exam._id))} className="text-retro-secondary hover:text-retro-dark">Lock Again</button>
                                                )}
                                                {exam.sessions === 0 && (
                                                    confirmRemoveId === exam._id ? (
                                                        <span className="flex items-center gap-2 text-retro-red">
                                                            Remove this exam?
                                                            <button onClick={() => run(async () => { await deleteExam(exam._id); setConfirmRemoveId(null); })} className="underline">Yes</button>
                                                            <button onClick={() => setConfirmRemoveId(null)} className="underline text-retro-secondary">No</button>
                                                        </span>
                                                    ) : (
                                                        <button onClick={() => setConfirmRemoveId(exam._id)} className="text-retro-secondary hover:text-retro-red">Remove</button>
                                                    )
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {isAdmin && (
                                adding ? (
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            run(async () => {
                                                const exam = await createExam(newName, selectedYear);
                                                selectExam(exam._id);
                                                setAdding(false);
                                                setNewName('');
                                            });
                                        }}
                                        className="bg-retro-white rounded-xl border-2 border-retro-blue p-5 flex flex-col gap-3"
                                    >
                                        <label className="text-[10px] font-black uppercase tracking-widest">Exam name</label>
                                        <input
                                            autoFocus
                                            list="exam-name-suggestions"
                                            value={newName}
                                            onChange={(e) => setNewName(e.target.value)}
                                            placeholder="Odd sem end"
                                            className="px-3 py-2.5 rounded-lg border-2 border-retro-border focus:border-retro-blue outline-none font-bold text-sm"
                                        />
                                        <datalist id="exam-name-suggestions">
                                            {suggestions.map(s => <option key={s} value={s} />)}
                                        </datalist>
                                        <p className="text-[10px] font-bold text-retro-secondary">Added to {selectedYear}. Type any name, e.g. a revaluation or makeup exam.</p>
                                        <div className="flex gap-2 mt-auto">
                                            <button type="submit" disabled={busy || !newName.trim()} className="flex-1 px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-blue text-white text-xs font-black uppercase tracking-wider disabled:opacity-40">Add Exam</button>
                                            <button type="button" onClick={() => { setAdding(false); setNewName(''); }} className="px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-white text-xs font-black uppercase tracking-wider">Cancel</button>
                                        </div>
                                    </form>
                                ) : (
                                    <button onClick={() => setAdding(true)} className="min-h-[170px] rounded-xl border-2 border-dashed border-retro-dark/40 bg-retro-white/50 hover:bg-retro-white hover:border-retro-dark flex flex-col items-center justify-center gap-2 text-retro-dark transition-colors">
                                        <i className="bi bi-plus-lg text-2xl"></i>
                                        <span className="text-xs font-black uppercase tracking-wider">Add Exam</span>
                                    </button>
                                )
                            )}

                            {yearExams.length === 0 && !isAdmin && (
                                <p className="text-sm font-bold text-retro-dark/70">No exams in {selectedYear} yet.</p>
                            )}
                        </div>
                    </section>

                    {/* Year duty summary */}
                    {summary && summary.exams.length > 0 && (
                        <section className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper overflow-hidden">
                            <div className="px-6 py-4 border-b-2 border-retro-dark bg-retro-cream/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-black uppercase tracking-widest">Year Duty Summary · {summary.year}</h2>
                                    <p className="text-[10px] font-bold text-retro-secondary uppercase tracking-wider">Duties per exam and the year total used for fairness</p>
                                </div>
                                <div className="flex gap-2">
                                    <div className="relative">
                                        <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, initials, dept..."
                                            className="w-56 pl-8 pr-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs outline-none focus:border-retro-blue" />
                                    </div>
                                    <button onClick={downloadSummary} className={`${btn} bg-white hover:bg-green-50 text-green-800 py-2`}>
                                        <i className="bi bi-file-earmark-excel-fill mr-1"></i> Excel
                                    </button>
                                </div>
                            </div>
                            <div className="overflow-auto max-h-[480px]">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-retro-dark text-white sticky top-0">
                                        <tr className="text-[10px] font-black uppercase tracking-widest">
                                            <th className="px-5 py-3">Faculty</th>
                                            <th className="px-5 py-3">Department</th>
                                            {summary.exams.map(e => <th key={e._id} className="px-3 py-3 text-center whitespace-nowrap">{e.name}</th>)}
                                            <th className="px-4 py-3 text-center bg-retro-blue">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-retro-border/60">
                                        {visibleRows.map(r => (
                                            <tr key={r._id} className={`hover:bg-retro-cream/30 ${r.isActive ? '' : 'opacity-60'}`}>
                                                <td className="px-5 py-2.5">
                                                    <div className="text-sm font-bold">{r.name}</div>
                                                    <div className="text-[10px] font-bold text-retro-secondary">{r.initials} · {r.designation}{r.isActive ? '' : ' · Inactive'}</div>
                                                </td>
                                                <td className="px-5 py-2.5 text-xs font-bold text-retro-secondary">{r.department}</td>
                                                {summary.exams.map(e => (
                                                    <td key={e._id} className="px-3 py-2.5 text-center text-sm font-bold">{r.counts[e._id] || 0}</td>
                                                ))}
                                                <td className="px-4 py-2.5 text-center">
                                                    <span className="inline-flex items-center justify-center min-w-8 h-8 px-2 rounded-lg bg-retro-blue text-white border-2 border-retro-dark text-sm font-black">{r.total}</span>
                                                </td>
                                            </tr>
                                        ))}
                                        {visibleRows.length === 0 && (
                                            <tr><td colSpan={summary.exams.length + 3} className="px-5 py-6 text-center text-xs font-bold text-retro-secondary">No faculty match</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}
                </>
            )}
        </div>
    );
};

export default ExamHome;
