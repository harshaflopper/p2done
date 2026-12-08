import React, { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import ExamContext from '../context/ExamContext';

// Shown on Allotment and Reports: asks to choose an exam when none is chosen, and
// explains that a completed exam is read-only (admins can unlock it).
const ExamStatusBanner = () => {
    const navigate = useNavigate();
    const { user } = useContext(AuthContext);
    const { loaded, selectedExam, isReadOnly, unlockExam } = useContext(ExamContext);
    const [busy, setBusy] = useState(false);

    if (!loaded) return null;

    if (!selectedExam) {
        return (
            <div className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-11 h-11 rounded-lg bg-retro-blue border-2 border-retro-dark flex items-center justify-center text-white">
                        <i className="bi bi-calendar-event-fill text-lg"></i>
                    </div>
                    <div>
                        <h4 className="font-black text-retro-dark uppercase tracking-tight">No exam chosen</h4>
                        <p className="text-xs font-bold text-retro-secondary">Choose the academic year and exam on the Home page.</p>
                    </div>
                </div>
                <button onClick={() => navigate('/')} className="px-5 py-2.5 rounded-lg font-black text-white bg-retro-blue border-2 border-retro-dark shadow-paper hover:translate-y-[-2px] transition-all uppercase tracking-wider text-xs">
                    Choose Exam
                </button>
            </div>
        );
    }

    if (!isReadOnly) return null;

    return (
        <div className="px-5 py-3 rounded-xl border-2 border-slate-300 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-bold text-slate-700">
                <i className="bi bi-lock-fill mr-1.5"></i>
                {selectedExam.name} is completed, so it is read-only. You can still view and download its reports.
            </p>
            {user?.role === 'admin' && (
                <button
                    disabled={busy}
                    onClick={async () => { setBusy(true); try { await unlockExam(selectedExam._id); } finally { setBusy(false); } }}
                    className="px-3 py-1.5 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase tracking-wider hover:bg-retro-cream/40 shrink-0 disabled:opacity-50"
                >
                    Unlock to Edit
                </button>
            )}
        </div>
    );
};

export default ExamStatusBanner;
