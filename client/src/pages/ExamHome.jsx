import React, { useState, useEffect, useContext, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import ExamContext from '../context/ExamContext';
import PasswordConfirmationModal from '../components/PasswordConfirmationModal';
import { EXAM_NAME_SUGGESTIONS, STATUS_LABELS, STATUS_STYLES, examDateRange } from '../utils/examUtils';

const nextYearLabel = (label) => {
    const start = parseInt(label.slice(0, 4), 10) + 1;
    return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};

// Small menu on an exam card: Rename, Unlock / Lock Again, Delete
const CardMenu = ({ items }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    useEffect(() => {
        if (!open) return;
        const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);
    return (
        <div className="relative" ref={ref}>
            <button
                onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
                className="w-8 h-8 rounded-lg border-2 border-transparent hover:border-retro-dark/30 hover:bg-retro-cream/40 flex items-center justify-center"
                title="More"
                aria-label="More actions"
            >
                <i className="bi bi-three-dots-vertical"></i>
            </button>
            {open && (
                <div className="absolute right-0 mt-1 w-44 bg-white rounded-xl border-2 border-retro-dark shadow-paper overflow-hidden z-30">
                    {items.map(item => (
                        <button
                            key={item.label}
                            onClick={(e) => { e.stopPropagation(); setOpen(false); item.onClick(); }}
                            className={`w-full text-left px-4 py-2.5 text-xs font-black uppercase tracking-wider flex items-center gap-2 hover:bg-retro-cream/40 ${item.danger ? 'text-retro-red' : 'text-retro-dark'}`}
                        >
                            <i className={`bi ${item.icon}`}></i> {item.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

// Home: pick the academic year, then open an exam. Opening an exam is what
// enables Allotment and Reports; coming back here closes it.
const ExamHome = () => {
    const navigate = useNavigate();
    const { user } = useContext(AuthContext);
    const {
        loaded, years, exams, yearExams, selectedYear,
        selectYear, selectExam, closeExam, createYear, createExam, renameExam, unlockExam, lockExam, deleteExam
    } = useContext(ExamContext);
    const isAdmin = user?.role === 'admin';

    const [adding, setAdding] = useState(false);
    const [newName, setNewName] = useState('');
    const [renamingId, setRenamingId] = useState(null);
    const [renameValue, setRenameValue] = useState('');
    const [confirmYear, setConfirmYear] = useState(false);
    const [deleting, setDeleting] = useState(null); // exam being deleted
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    // Back on Home: no exam is open
    useEffect(() => { closeExam(); }, [closeExam]);

    const run = async (fn) => {
        setBusy(true);
        setError('');
        try {
            await fn();
            return true;
        } catch (err) {
            setError(err.response?.data?.msg || 'Something went wrong. Try again.');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const open = (exam, page) => {
        selectExam(exam._id);
        navigate(page);
    };

    if (!loaded) return null;

    // Oldest to newest, so a new year always appears at the end
    const sortedYears = [...years].sort((a, b) => a.label.localeCompare(b.label));
    const upcomingYear = sortedYears.length ? nextYearLabel(sortedYears[sortedYears.length - 1].label) : null;
    const suggestions = [...new Set([...EXAM_NAME_SUGGESTIONS, ...exams.map(e => e.name)])];

    return (
        <div className="space-y-6 pb-20 font-sans text-retro-dark">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Exams</h1>
                    <p className="text-sm font-bold text-retro-dark/70 mt-1">Choose the academic year, then open an exam to allot duties or download reports.</p>
                </div>
                {years.length > 0 && (
                    <button
                        onClick={() => navigate('/year-summary')}
                        className="px-4 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-white shadow-paper hover:-translate-y-0.5 transition-all text-xs font-black uppercase tracking-wider flex items-center gap-2"
                    >
                        <i className="bi bi-table"></i> Year Summary
                    </button>
                )}
            </div>

            {error && (
                <div className="bg-retro-red/10 border-2 border-retro-red text-retro-red px-4 py-3 rounded-lg text-xs font-bold flex justify-between gap-3">
                    <span>{error}</span>
                    <button onClick={() => setError('')}><i className="bi bi-x-lg"></i></button>
                </div>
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
                    {/* Year tabs */}
                    <div className="flex flex-wrap items-center gap-2 border-b-2 border-retro-dark/15 pb-4">
                        <span className="text-[10px] font-black uppercase tracking-widest text-retro-dark/70 mr-1">Academic year</span>
                        {sortedYears.map(y => {
                            const active = y.label === selectedYear;
                            return (
                                <button
                                    key={y.label}
                                    onClick={() => { selectYear(y.label); setAdding(false); }}
                                    className={`px-4 py-2 rounded-lg border-2 text-sm font-black transition-all flex items-center gap-2 ${active
                                        ? 'bg-retro-dark text-white border-retro-dark shadow-paper'
                                        : 'bg-retro-white/70 border-retro-dark/30 hover:border-retro-dark hover:bg-retro-white'}`}
                                >
                                    {y.label}
                                    <span className={`text-[10px] px-1.5 rounded-full ${active ? 'bg-white/20' : 'bg-retro-cream'}`}>{y.exams}</span>
                                </button>
                            );
                        })}
                        {isAdmin && (confirmYear ? (
                            <span className="flex items-center gap-2 px-3 py-1.5 rounded-lg border-2 border-retro-blue bg-retro-white text-xs font-black">
                                Start {upcomingYear}?
                                <button
                                    disabled={busy}
                                    onClick={() => run(async () => { await createYear(); setConfirmYear(false); })}
                                    className="px-2.5 py-1 rounded-md bg-retro-blue text-white border-2 border-retro-dark uppercase text-[10px]"
                                >Yes</button>
                                <button onClick={() => setConfirmYear(false)} className="px-2.5 py-1 rounded-md border-2 border-retro-dark/30 uppercase text-[10px]">No</button>
                            </span>
                        ) : (
                            <button
                                onClick={() => setConfirmYear(true)}
                                className="px-3 py-2 rounded-lg border-2 border-dashed border-retro-dark/40 text-xs font-black uppercase tracking-wider text-retro-dark/80 hover:border-retro-dark hover:bg-retro-white/60"
                            >
                                <i className="bi bi-plus-lg mr-1"></i> Next year
                            </button>
                        ))}
                    </div>

                    {/* Exam cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {yearExams.map(exam => {
                            const menu = [
                                { label: 'Rename', icon: 'bi-pencil', onClick: () => { setRenamingId(exam._id); setRenameValue(exam.name); } },
                                ...(exam.status === 'completed' && !exam.unlocked ? [{ label: 'Unlock', icon: 'bi-unlock', onClick: () => run(() => unlockExam(exam._id)) }] : []),
                                ...(exam.status === 'completed' && exam.unlocked ? [{ label: 'Lock again', icon: 'bi-lock', onClick: () => run(() => lockExam(exam._id)) }] : []),
                                { label: 'Delete', icon: 'bi-trash3', danger: true, onClick: () => setDeleting(exam) }
                            ];
                            return (
                                <div key={exam._id} className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper p-5 flex flex-col gap-4">
                                    <div className="flex items-start justify-between gap-2">
                                        {renamingId === exam._id ? (
                                            <form
                                                className="flex-1 flex gap-2"
                                                onSubmit={(e) => { e.preventDefault(); run(async () => { await renameExam(exam._id, renameValue); setRenamingId(null); }); }}
                                            >
                                                <input autoFocus value={renameValue} onChange={(e) => setRenameValue(e.target.value)}
                                                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border-2 border-retro-blue font-bold text-sm" />
                                                <button type="submit" className="px-2.5 rounded-lg border-2 border-retro-dark bg-retro-blue text-white text-[10px] font-black uppercase">Save</button>
                                                <button type="button" onClick={() => setRenamingId(null)} className="px-2.5 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase">Cancel</button>
                                            </form>
                                        ) : (
                                            <div className="min-w-0">
                                                <span className={`inline-block mb-2 px-2.5 py-0.5 rounded-full border-2 text-[10px] font-black uppercase tracking-wider ${STATUS_STYLES[exam.status]}`}>
                                                    {STATUS_LABELS[exam.status]}{exam.status === 'completed' ? (exam.unlocked ? ' · Unlocked' : ' · Read only') : ''}
                                                </span>
                                                <h3 className="text-xl font-black leading-tight break-words">{exam.name}</h3>
                                            </div>
                                        )}
                                        {isAdmin && renamingId !== exam._id && <CardMenu items={menu} />}
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                                        <div className="rounded-lg bg-retro-cream/50 px-3 py-2">
                                            <div className="text-[9px] font-black uppercase tracking-widest text-retro-secondary">Dates</div>
                                            <div className="mt-0.5">{examDateRange(exam)}</div>
                                        </div>
                                        <div className="rounded-lg bg-retro-cream/50 px-3 py-2">
                                            <div className="text-[9px] font-black uppercase tracking-widest text-retro-secondary">Sessions</div>
                                            <div className="mt-0.5">{exam.sessions || 'Not allotted'}</div>
                                        </div>
                                    </div>

                                    <div className="flex gap-2 mt-auto">
                                        <button onClick={() => open(exam, '/exam-allotment')} className="flex-1 px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider hover:bg-retro-blue transition-colors">
                                            <i className="bi bi-clipboard-data mr-1"></i> Allotment
                                        </button>
                                        <button onClick={() => open(exam, '/room-allotment')} disabled={exam.sessions === 0} title={exam.sessions === 0 ? 'Save an allotment first' : ''} className="flex-1 px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-white text-xs font-black uppercase tracking-wider hover:bg-retro-cream/40 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                                            <i className="bi bi-building mr-1"></i> Reports
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        {isAdmin && (adding ? (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    run(async () => { await createExam(newName, selectedYear); setAdding(false); setNewName(''); });
                                }}
                                className="bg-retro-white rounded-xl border-2 border-retro-blue shadow-paper p-5 flex flex-col gap-3"
                            >
                                <label className="text-[10px] font-black uppercase tracking-widest">New exam in {selectedYear}</label>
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
                                <p className="text-[10px] font-bold text-retro-secondary">Any name works, e.g. a makeup or university exam.</p>
                                <div className="flex gap-2 mt-auto">
                                    <button type="submit" disabled={busy || !newName.trim()} className="flex-1 px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-blue text-white text-xs font-black uppercase tracking-wider disabled:opacity-40">Add Exam</button>
                                    <button type="button" onClick={() => { setAdding(false); setNewName(''); }} className="px-3 py-2.5 rounded-lg border-2 border-retro-dark bg-white text-xs font-black uppercase tracking-wider">Cancel</button>
                                </div>
                            </form>
                        ) : (
                            <button onClick={() => setAdding(true)} className="min-h-[200px] rounded-xl border-2 border-dashed border-retro-dark/40 bg-retro-white/40 hover:bg-retro-white hover:border-retro-dark flex flex-col items-center justify-center gap-2 transition-colors">
                                <i className="bi bi-plus-lg text-2xl"></i>
                                <span className="text-xs font-black uppercase tracking-wider">Add Exam</span>
                            </button>
                        ))}

                        {yearExams.length === 0 && !isAdmin && (
                            <p className="text-sm font-bold text-retro-dark/70">No exams in {selectedYear} yet.</p>
                        )}
                    </div>
                </>
            )}

            {/* Delete: always needs the admin password; with allotments it also removes them */}
            <PasswordConfirmationModal
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async (password) => {
                    const exam = deleting;
                    await run(() => deleteExam(exam._id, password));
                    setDeleting(null); // any error shows on the page
                }}
                loading={busy}
                title={`Delete ${deleting?.name || ''}`}
                message={deleting?.sessions
                    ? `This deletes the exam and its saved allotment (${deleting.sessions} sessions). The duties from it are removed from every faculty member's count. This cannot be undone. Enter your admin password to confirm.`
                    : 'This exam has no allotment yet. Enter your admin password to delete it.'}
                confirmText="Delete Exam"
                confirmColor="bg-retro-red"
                icon="bi-trash3-fill"
            />
        </div>
    );
};

export default ExamHome;
