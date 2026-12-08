import React, { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import ExamContext from '../context/ExamContext';
import { STATUS_LABELS, STATUS_STYLES, examDateRange } from '../utils/examUtils';

// Page header for Allotment and Reports: where you are (Home > year > exam),
// the page title, and a note when the exam is completed and read-only.
// The exam itself is only ever chosen or changed on Home.
const ExamPageHeader = ({ title, subtitle, children }) => {
    const { selectedExam, isReadOnly, unlockExam } = useContext(ExamContext);
    const [busy, setBusy] = useState(false);
    if (!selectedExam) return null;

    return (
        <div className="space-y-4">
            <nav className="flex flex-wrap items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-retro-dark/70">
                <Link to="/" className="flex items-center gap-1.5 px-2 py-1 -ml-2 rounded-md hover:bg-retro-white/60 hover:text-retro-dark transition-colors" title="Change the year or exam on Home">
                    <i className="bi bi-house-door-fill"></i> Home
                </Link>
                <i className="bi bi-chevron-right text-[9px]"></i>
                <span>{selectedExam.academicYear}</span>
                <i className="bi bi-chevron-right text-[9px]"></i>
                <span className="text-retro-dark">{selectedExam.name}</span>
                <span className={`ml-2 px-2 py-0.5 rounded-full border-2 text-[9px] ${STATUS_STYLES[selectedExam.status]}`}>
                    {STATUS_LABELS[selectedExam.status]}{selectedExam.status === 'completed' && selectedExam.unlocked ? ' · Unlocked' : ''}
                </span>
                <span className="ml-1 normal-case tracking-normal font-bold text-retro-dark/60">{examDateRange(selectedExam)}</span>
            </nav>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b-2 border-retro-dark/10 pb-5">
                <div>
                    <h1 className="text-3xl font-black text-retro-dark tracking-tight uppercase">{title}</h1>
                    {subtitle && <p className="text-retro-secondary text-sm font-bold mt-1 tracking-wide uppercase">{subtitle}</p>}
                </div>
                {children}
            </div>

            {isReadOnly && (
                <div className="px-5 py-3 rounded-xl border-2 border-slate-300 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs font-bold text-slate-700">
                        <i className="bi bi-lock-fill mr-1.5"></i>
                        {selectedExam.name} is completed, so it is read-only. You can still view and download its reports.
                    </p>
                    <button
                        disabled={busy}
                        onClick={async () => { setBusy(true); try { await unlockExam(selectedExam._id); } finally { setBusy(false); } }}
                        className="px-3 py-1.5 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase tracking-wider hover:bg-retro-cream/40 shrink-0 disabled:opacity-50"
                    >
                        Unlock to Edit
                    </button>
                </div>
            )}
        </div>
    );
};

export default ExamPageHeader;
