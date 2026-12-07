import React, { useState, useContext, useRef, useEffect } from 'react';
import AuthContext from '../context/AuthContext';
import ExamContext from '../context/ExamContext';
import {
    EXAM_TYPES, examTypeLabel, academicYearOptions, guessAcademicYear, defaultExamName
} from '../utils/examUtils';

const formatShort = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const dateRange = (exam) => (exam.firstDate ? `${formatShort(exam.firstDate)} to ${formatShort(exam.lastDate)}` : 'No allotments yet');

// New exam dialog: type, name (filled in from the type until edited) and academic year
const NewExamModal = ({ onClose }) => {
    const { activeExam, createExam } = useContext(ExamContext);
    const [type, setType] = useState('odd_sem_end');
    const [name, setName] = useState(defaultExamName('odd_sem_end'));
    const [nameEdited, setNameEdited] = useState(false);
    const [academicYear, setAcademicYear] = useState(activeExam?.academicYear || guessAcademicYear());
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const years = [...new Set([...academicYearOptions(), academicYear])].sort();

    const submit = async (e) => {
        e.preventDefault();
        if (!name.trim()) {
            setError('Enter a name for the exam');
            return;
        }
        setSaving(true);
        setError('');
        try {
            await createExam({ name: name.trim(), type, academicYear });
            onClose();
        } catch (err) {
            setError(err.response?.data?.msg || 'Could not create the exam. Try again.');
            setSaving(false);
        }
    };

    const fieldClass = 'w-full px-4 py-3 rounded-lg border-2 border-retro-border bg-retro-cream/20 text-retro-dark font-bold focus:border-retro-blue focus:bg-white focus:outline-none transition-all shadow-sm';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-retro-dark/80 backdrop-blur-sm">
            <form onSubmit={submit} className="bg-white rounded-xl shadow-paper w-full max-w-md overflow-hidden border-2 border-retro-dark">
                <div className="px-6 py-5 border-b-2 border-retro-dark bg-retro-blue flex justify-between items-center">
                    <h3 className="text-xl font-black text-white uppercase tracking-tight">New Exam</h3>
                    <button type="button" onClick={onClose} className="text-white/80 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/20">
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>
                <div className="p-6 space-y-4 bg-retro-white">
                    <div>
                        <label className="block text-xs font-black text-retro-dark uppercase tracking-wider mb-2">Type</label>
                        <div className="relative">
                            <select
                                className={`${fieldClass} appearance-none cursor-pointer`}
                                value={type}
                                onChange={(e) => {
                                    setType(e.target.value);
                                    if (!nameEdited) setName(defaultExamName(e.target.value));
                                }}
                            >
                                {EXAM_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                            </select>
                            <i className="bi bi-chevron-down absolute right-4 top-1/2 -translate-y-1/2 text-retro-secondary pointer-events-none text-xs"></i>
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-black text-retro-dark uppercase tracking-wider mb-2">Name</label>
                        <input
                            className={fieldClass}
                            value={name}
                            onChange={(e) => {
                                setName(e.target.value);
                                setNameEdited(true);
                                setError('');
                            }}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-black text-retro-dark uppercase tracking-wider mb-2">Academic Year</label>
                        <div className="relative">
                            <select className={`${fieldClass} appearance-none cursor-pointer`} value={academicYear} onChange={(e) => setAcademicYear(e.target.value)}>
                                {years.map(y => <option key={y} value={y}>{y}</option>)}
                            </select>
                            <i className="bi bi-chevron-down absolute right-4 top-1/2 -translate-y-1/2 text-retro-secondary pointer-events-none text-xs"></i>
                        </div>
                    </div>
                    {activeExam && (
                        <p className="text-xs font-bold text-retro-secondary bg-retro-cream/40 border border-retro-dark/10 rounded-lg px-3 py-2">
                            {activeExam.name} will be archived. Its duties still count for {activeExam.academicYear}.
                        </p>
                    )}
                    {error && <p className="text-xs font-bold text-retro-red">{error}</p>}
                </div>
                <div className="px-6 py-4 bg-retro-cream/30 border-t-2 border-retro-dark/10 flex justify-end gap-4">
                    <button type="button" onClick={onClose} className="px-6 py-2.5 rounded-lg font-bold text-retro-secondary hover:text-retro-dark hover:bg-retro-dark/5 uppercase tracking-wider text-xs">
                        Cancel
                    </button>
                    <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-lg font-black text-white bg-retro-blue hover:bg-retro-blue/90 shadow-paper hover:translate-y-[-2px] transition-all border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50">
                        {saving ? 'Creating...' : 'Create Exam'}
                    </button>
                </div>
            </form>
        </div>
    );
};

// Bar at the top of Allotment and Reports: which exam you are working on
const ExamBar = () => {
    const { user } = useContext(AuthContext);
    const { exams, loaded, selectedExam, isReadOnly, selectExam, activateExam, refresh } = useContext(ExamContext);
    const [showNew, setShowNew] = useState(false);
    const [switchOpen, setSwitchOpen] = useState(false);
    const [confirmActivate, setConfirmActivate] = useState(false);
    const switchRef = useRef(null);
    const isAdmin = user?.role === 'admin';

    useEffect(() => {
        if (!switchOpen) return;
        const close = (e) => { if (!switchRef.current?.contains(e.target)) setSwitchOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [switchOpen]);

    if (!loaded) return null;

    if (exams.length === 0) {
        return (
            <>
                <div className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <div className="w-11 h-11 rounded-lg bg-retro-blue border-2 border-retro-dark flex items-center justify-center text-white">
                            <i className="bi bi-calendar-plus-fill text-lg"></i>
                        </div>
                        <div>
                            <h4 className="font-black text-retro-dark uppercase tracking-tight">No exam yet</h4>
                            <p className="text-xs font-bold text-retro-secondary">Create the first exam to start allotting duties.</p>
                        </div>
                    </div>
                    {isAdmin && (
                        <button onClick={() => setShowNew(true)} className="px-5 py-2.5 rounded-lg font-black text-white bg-retro-blue border-2 border-retro-dark shadow-paper hover:translate-y-[-2px] transition-all uppercase tracking-wider text-xs flex items-center gap-2">
                            <i className="bi bi-plus-lg"></i> New Exam
                        </button>
                    )}
                </div>
                {showNew && <NewExamModal onClose={() => setShowNew(false)} />}
            </>
        );
    }

    return (
        <>
            <div className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper px-5 py-4 flex flex-col lg:flex-row lg:items-center gap-4">
                <div className="flex items-center gap-4 flex-1 min-w-0">
                    <div className={`w-11 h-11 shrink-0 rounded-lg border-2 border-retro-dark flex items-center justify-center ${isReadOnly ? 'bg-slate-200 text-slate-600' : 'bg-retro-blue text-white'}`}>
                        <i className={`bi ${isReadOnly ? 'bi-archive-fill' : 'bi-calendar-event-fill'} text-lg`}></i>
                    </div>
                    <div className="min-w-0">
                        <p className="text-[10px] font-black text-retro-secondary uppercase tracking-widest">{isReadOnly ? 'Viewing exam' : 'Current exam'}</p>
                        <h4 className="font-black text-retro-dark text-lg leading-tight truncate">{selectedExam?.name}</h4>
                    </div>
                    <div className="hidden md:flex items-center gap-2 shrink-0">
                        <span className="px-2.5 py-1 rounded-lg border-2 border-retro-dark/15 bg-retro-cream/40 text-[10px] font-black uppercase tracking-wider text-retro-dark">
                            {examTypeLabel(selectedExam?.type)}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg border-2 border-retro-dark/15 bg-retro-cream/40 text-[10px] font-black uppercase tracking-wider text-retro-dark">
                            Year {selectedExam?.academicYear}
                        </span>
                        <span className={`px-2.5 py-1 rounded-full border-2 text-[10px] font-black uppercase tracking-wider ${isReadOnly ? 'bg-slate-100 text-slate-600 border-slate-300' : 'bg-emerald-100 text-emerald-800 border-emerald-600'}`}>
                            {isReadOnly ? 'Archived' : 'Active'}
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    <div className="relative" ref={switchRef}>
                        <button
                            onClick={() => {
                                // Reload so session counts and dates reflect the latest saves
                                if (!switchOpen) refresh();
                                setSwitchOpen(o => !o);
                            }}
                            className="px-4 py-2.5 rounded-lg font-black text-xs uppercase tracking-wider border-2 border-retro-dark bg-white text-retro-dark hover:bg-retro-cream/40 flex items-center gap-2"
                        >
                            Switch Exam <i className={`bi bi-chevron-${switchOpen ? 'up' : 'down'} text-[10px]`}></i>
                        </button>
                        {switchOpen && (
                            <ul className="absolute right-0 mt-2 w-80 max-h-80 overflow-y-auto z-40 bg-white rounded-xl border-2 border-retro-dark shadow-paper py-1">
                                {exams.map(exam => (
                                    <li key={exam._id}>
                                        <button
                                            onClick={() => { selectExam(exam._id); setSwitchOpen(false); }}
                                            className={`w-full text-left px-4 py-2.5 hover:bg-retro-blue/10 flex items-start gap-3 ${exam._id === selectedExam?._id ? 'bg-retro-blue/10' : ''}`}
                                        >
                                            <i className={`bi ${exam.status === 'active' ? 'bi-calendar-event-fill text-retro-blue' : 'bi-archive text-slate-500'} mt-0.5`}></i>
                                            <span className="flex-1 min-w-0">
                                                <span className="block text-sm font-bold text-retro-dark truncate">{exam.name}</span>
                                                <span className="block text-[10px] font-bold text-retro-secondary uppercase tracking-wider">
                                                    {exam.academicYear} · {dateRange(exam)}{exam.status === 'active' ? ' · Active' : ''}
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    {isAdmin && (
                        <button onClick={() => setShowNew(true)} className="px-4 py-2.5 rounded-lg font-black text-white bg-retro-blue border-2 border-retro-dark shadow-paper hover:translate-y-[-2px] transition-all uppercase tracking-wider text-xs flex items-center gap-2">
                            <i className="bi bi-plus-lg"></i> New Exam
                        </button>
                    )}
                </div>
            </div>

            {isReadOnly && (
                <div className="mt-3 px-5 py-3 rounded-xl border-2 border-slate-300 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs font-bold text-slate-700">
                        <i className="bi bi-lock-fill mr-1.5"></i>
                        This exam is archived. You can view and download it, but not change it.
                    </p>
                    {isAdmin && (
                        confirmActivate ? (
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-retro-dark">Make it the active exam again?</span>
                                <button onClick={() => setConfirmActivate(false)} className="px-3 py-1.5 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase tracking-wider">Cancel</button>
                                <button
                                    onClick={async () => { await activateExam(selectedExam._id); setConfirmActivate(false); }}
                                    className="px-3 py-1.5 rounded-lg border-2 border-retro-dark bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider"
                                >
                                    Make Active
                                </button>
                            </div>
                        ) : (
                            <button onClick={() => setConfirmActivate(true)} className="px-3 py-1.5 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase tracking-wider hover:bg-retro-cream/40 shrink-0">
                                Reopen for editing
                            </button>
                        )
                    )}
                </div>
            )}

            {showNew && <NewExamModal onClose={() => setShowNew(false)} />}
        </>
    );
};

export default ExamBar;
