import React, { useState, useContext, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import ExamContext from '../context/ExamContext';
import { STATUS_LABELS, STATUS_STYLES, examDateRange } from '../utils/examUtils';

// Slim bar under the navbar (admins): which exam every page is working on, with a
// quick switch to another exam of the same year or back to Home for other years.
const ExamContextBar = () => {
    const navigate = useNavigate();
    const { user } = useContext(AuthContext);
    const { loaded, exams, selectedExam, selectedYear, selectExam, refresh } = useContext(ExamContext);
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return;
        const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);

    if (user?.role !== 'admin' || !loaded) return null;

    // The chosen exam's year (Home may be showing another year)
    const barYear = selectedExam?.academicYear || selectedYear;
    const yearExams = exams.filter(e => e.academicYear === barYear);

    return (
        <div className="relative z-40 px-8 py-2 bg-retro-white/70 backdrop-blur-sm border-b-2 border-retro-dark/20 flex items-center gap-3">
            <i className="bi bi-calendar-event-fill text-retro-dark/70"></i>
            {selectedExam ? (
                <>
                    <span className="text-xs font-black uppercase tracking-wider text-retro-dark">
                        <span className="text-retro-dark/60">{selectedExam.academicYear}</span>
                        <i className="bi bi-chevron-right text-[9px] mx-1.5 text-retro-dark/50"></i>
                        {selectedExam.name}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border-2 text-[9px] font-black uppercase tracking-wider ${STATUS_STYLES[selectedExam.status]}`}>
                        {STATUS_LABELS[selectedExam.status]}{selectedExam.status === 'completed' ? (selectedExam.unlocked ? ' · Unlocked' : ' · Read only') : ''}
                    </span>
                    <span className="hidden md:inline text-[10px] font-bold text-retro-dark/60">{examDateRange(selectedExam)}</span>
                </>
            ) : (
                <span className="text-xs font-black uppercase tracking-wider text-retro-dark/70">No exam chosen</span>
            )}

            <div className="ml-auto relative" ref={ref}>
                <button
                    onClick={() => { if (!open) refresh(); setOpen(o => !o); }}
                    className="px-3 py-1 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase tracking-wider text-retro-dark hover:bg-retro-cream/40 flex items-center gap-1.5"
                >
                    {selectedExam ? 'Change Exam' : 'Choose Exam'} <i className={`bi bi-chevron-${open ? 'up' : 'down'} text-[9px]`}></i>
                </button>
                {open && (
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border-2 border-retro-dark shadow-paper overflow-hidden">
                        <p className="px-4 pt-3 pb-1 text-[10px] font-black uppercase tracking-widest text-retro-secondary">Exams in {barYear}</p>
                        <ul className="max-h-72 overflow-y-auto py-1">
                            {yearExams.map(exam => (
                                <li key={exam._id}>
                                    <button
                                        onClick={() => { selectExam(exam._id); setOpen(false); }}
                                        className={`w-full text-left px-4 py-2 hover:bg-retro-blue/10 flex items-center justify-between gap-3 ${exam._id === selectedExam?._id ? 'bg-retro-blue/10' : ''}`}
                                    >
                                        <span className="min-w-0">
                                            <span className="block text-sm font-bold text-retro-dark truncate">{exam.name}</span>
                                            <span className="block text-[10px] font-bold text-retro-secondary">{examDateRange(exam)}</span>
                                        </span>
                                        <span className={`shrink-0 px-2 py-0.5 rounded-full border-2 text-[9px] font-black uppercase ${STATUS_STYLES[exam.status]}`}>{STATUS_LABELS[exam.status]}</span>
                                    </button>
                                </li>
                            ))}
                            {yearExams.length === 0 && <li className="px-4 py-2 text-xs font-bold text-retro-secondary">No exams yet</li>}
                        </ul>
                        <button
                            onClick={() => { setOpen(false); navigate('/'); }}
                            className="w-full px-4 py-2.5 border-t-2 border-retro-dark/10 text-left text-[10px] font-black uppercase tracking-wider text-retro-dark hover:bg-retro-cream/40"
                        >
                            <i className="bi bi-house-door mr-1.5"></i> All years and exams
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ExamContextBar;
