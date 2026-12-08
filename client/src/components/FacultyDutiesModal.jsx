import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import AuthContext from '../context/AuthContext';
import ExamContext from '../context/ExamContext';
import { todaysAcademicYear } from '../utils/examUtils';

// onUpdated(faculty) is called after a manual adjustment is added or removed
const FacultyDutiesModal = ({ faculty, onClose, onUpdated }) => {
    const { user } = useContext(AuthContext);
    const { years } = useContext(ExamContext);
    const isAdmin = user?.role === 'admin';
    const [duties, setDuties] = useState([]);
    const [loading, setLoading] = useState(true);

    // Manual adjustment form
    const yearLabels = [...years.map(y => y.label)].sort().reverse();
    // Start on the year running today, if it exists
    const [adjYear, setAdjYear] = useState(yearLabels.includes(todaysAcademicYear()) ? todaysAcademicYear() : (yearLabels[0] || ''));
    const [adjCount, setAdjCount] = useState(1);
    const [adjReason, setAdjReason] = useState('');
    const [adjBusy, setAdjBusy] = useState(false);
    const [adjError, setAdjError] = useState('');

    const saveAdjustment = async (sign) => {
        setAdjError('');
        if (!adjReason.trim()) { setAdjError('Enter a reason, e.g. the exam these duties are from.'); return; }
        setAdjBusy(true);
        try {
            const res = await axios.post(`/api/faculty/${faculty._id}/adjustments`, { academicYear: adjYear, count: sign * adjCount, reason: adjReason });
            setAdjReason('');
            setAdjCount(1);
            onUpdated?.(res.data);
        } catch (err) {
            setAdjError(err.response?.data?.msg || 'Could not save. Try again.');
        } finally {
            setAdjBusy(false);
        }
    };
    const removeAdjustment = async (adjId) => {
        setAdjBusy(true);
        try {
            const res = await axios.delete(`/api/faculty/${faculty._id}/adjustments/${adjId}`);
            onUpdated?.(res.data);
        } catch (err) {
            setAdjError(err.response?.data?.msg || 'Could not remove. Try again.');
        } finally {
            setAdjBusy(false);
        }
    };
    const adjustments = [...(faculty.adjustments || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    useEffect(() => {
        if (faculty) {
            const computedDuties = faculty.duties ? [...faculty.duties] : [];
            
            // Sort duties by date and session
            computedDuties.sort((a, b) => {
                const dateA = new Date(a.date);
                const dateB = new Date(b.date);
                if (dateA < dateB) return -1;
                if (dateA > dateB) return 1;
                return a.session.localeCompare(b.session);
            });

            setDuties(computedDuties);
            setLoading(false);
        }
    }, [faculty]);

    // Group duties by exam, newest exam first; older duties without an exam go last
    const groupMap = {};
    duties.forEach(d => {
        const key = d.examId || 'none';
        if (!groupMap[key]) groupMap[key] = { key, name: d.examName || 'Earlier allotments', year: d.academicYear || '', duties: [] };
        groupMap[key].duties.push(d);
    });
    const groups = Object.values(groupMap).sort((a, b) => {
        if (a.key === 'none') return 1;
        if (b.key === 'none') return -1;
        return b.duties[b.duties.length - 1].date.localeCompare(a.duties[a.duties.length - 1].date);
    });
    // Year totals: duties from exams plus manual adjustments
    const yearTotals = duties.reduce((acc, d) => {
        if (d.academicYear) acc[d.academicYear] = (acc[d.academicYear] || 0) + 1;
        return acc;
    }, {});
    adjustments.forEach(a => { yearTotals[a.academicYear] = (yearTotals[a.academicYear] || 0) + a.count; });

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-retro-dark/80 backdrop-blur-sm transition-opacity animate-in fade-in duration-200">
            <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark w-full max-w-4xl overflow-hidden transform transition-all scale-100 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                <div className="px-8 py-5 border-b-2 border-retro-dark flex justify-between items-center bg-retro-cream/50">
                    <div>
                        <h3 className="text-xl font-black text-retro-dark uppercase tracking-tight">Exam Duties</h3>
                        <p className="text-xs font-bold text-retro-secondary uppercase tracking-widest mt-1">
                            Schedule for <span className="text-retro-blue">{faculty.name}</span> ({faculty.initials})
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-retro-secondary hover:text-retro-red transition-colors w-10 h-10 flex items-center justify-center rounded-lg hover:bg-retro-dark/5 border-2 border-transparent hover:border-retro-dark"
                    >
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>

                <div className="p-8 overflow-y-auto flex-1 bg-retro-white space-y-6">
                    {/* Year totals and duties added or removed by hand */}
                    {(Object.keys(yearTotals).length > 0 || isAdmin) && (
                        <div className="rounded-xl border-2 border-retro-dark bg-retro-cream/30 p-5 space-y-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest text-retro-secondary mr-1">Year total</span>
                                {Object.entries(yearTotals).sort((a, b) => b[0].localeCompare(a[0])).map(([year, count]) => (
                                    <span key={year} className="px-3 py-1.5 rounded-lg border-2 border-retro-dark bg-retro-white text-xs font-black uppercase tracking-wider">
                                        {year}: {count} {count === 1 ? 'duty' : 'duties'}
                                    </span>
                                ))}
                                {Object.keys(yearTotals).length === 0 && <span className="text-xs font-bold text-retro-secondary">No duties yet</span>}
                            </div>

                            {isAdmin && yearLabels.length > 0 && (
                                <div className="space-y-2">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-retro-secondary">Add or remove duties by hand</p>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <select value={adjYear} onChange={(e) => setAdjYear(e.target.value)}
                                            className="px-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs">
                                            {yearLabels.map(y => <option key={y} value={y}>{y}</option>)}
                                        </select>
                                        <input type="number" min="1" max="100" value={adjCount}
                                            onChange={(e) => setAdjCount(Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
                                            aria-label="Number of duties"
                                            className="w-16 px-2 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-black text-sm text-center" />
                                        <input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} maxLength={200}
                                            placeholder="Reason, e.g. Odd sem end before software"
                                            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs" />
                                        <button disabled={adjBusy} onClick={() => saveAdjustment(1)}
                                            className="px-3 py-2 rounded-lg border-2 border-retro-dark bg-emerald-600 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">
                                            <i className="bi bi-plus-lg"></i> Add
                                        </button>
                                        <button disabled={adjBusy} onClick={() => saveAdjustment(-1)}
                                            className="px-3 py-2 rounded-lg border-2 border-retro-dark bg-white text-retro-red text-xs font-black uppercase tracking-wider disabled:opacity-50">
                                            <i className="bi bi-dash-lg"></i> Remove
                                        </button>
                                    </div>
                                    {adjError && <p className="text-xs font-bold text-retro-red">{adjError}</p>}
                                </div>
                            )}

                            {adjustments.length > 0 && (
                                <ul className="divide-y divide-retro-dark/10 rounded-lg border-2 border-retro-dark/20 bg-retro-white">
                                    {adjustments.map(a => (
                                        <li key={a._id} className="px-4 py-2 flex items-center gap-3 text-xs font-bold">
                                            <span className={`w-12 text-center px-2 py-0.5 rounded-md border-2 font-black ${a.count > 0 ? 'text-emerald-800 border-emerald-500 bg-emerald-50' : 'text-retro-red border-retro-red/60 bg-red-50'}`}>
                                                {a.count > 0 ? `+${a.count}` : a.count}
                                            </span>
                                            <span className="text-retro-secondary">{a.academicYear}</span>
                                            <span className="flex-1">{a.reason}</span>
                                            <span className="text-[10px] text-retro-secondary">{a.createdAt ? new Date(a.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span>
                                            {isAdmin && (
                                                <button disabled={adjBusy} onClick={() => removeAdjustment(a._id)} title="Undo this adjustment" className="text-retro-secondary hover:text-retro-red">
                                                    <i className="bi bi-x-lg"></i>
                                                </button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}

                    {loading ? (
                        <div className="flex justify-center py-12">
                            <div className="animate-spin rounded-full h-12 w-12 border-4 border-retro-dark border-t-retro-blue"></div>
                        </div>
                    ) : duties.length === 0 ? (
                        <div className="text-center py-16 flex flex-col items-center gap-4">
                            <div className="w-20 h-20 rounded-full bg-retro-cream border-2 border-retro-dark flex items-center justify-center text-retro-secondary">
                                <i className="bi bi-calendar-x text-4xl"></i>
                            </div>
                            <div>
                                <h4 className="font-black text-retro-dark text-lg uppercase tracking-tight">No Duties Found</h4>
                                <p className="text-retro-secondary font-bold text-sm">This faculty member has not been assigned any duties yet.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {groups.map(group => (
                                <div key={group.key} className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <h4 className="font-black text-retro-dark text-sm uppercase tracking-tight">{group.name}</h4>
                                        <span className="text-[10px] font-black text-retro-secondary uppercase tracking-widest">
                                            {group.year ? `${group.year} · ` : ''}{group.duties.length} {group.duties.length === 1 ? 'duty' : 'duties'}
                                        </span>
                                    </div>
                            <div className="overflow-x-auto rounded-xl border-2 border-retro-dark shadow-sm">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-retro-cream text-retro-secondary">
                                        <tr>
                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider border-b-2 border-retro-dark">Date</th>
                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider border-b-2 border-retro-dark">Session</th>
                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider border-b-2 border-retro-dark">Role</th>
                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider border-b-2 border-retro-dark">Room</th>
                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider border-b-2 border-retro-dark">Recorded As</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-retro-dark/10 bg-retro-white">
                                        {group.duties.map((duty, idx) => (
                                            <tr key={idx} className="hover:bg-retro-cream/30 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <div className="font-bold text-retro-dark text-sm">
                                                        {new Date(duty.date).toLocaleDateString('en-GB', {
                                                            weekday: 'short',
                                                            day: 'numeric',
                                                            month: 'short'
                                                        })}
                                                    </div>
                                                    <div className="text-[10px] font-bold text-retro-secondary uppercase tracking-wider">
                                                        {new Date(duty.date).getFullYear()}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border-2 ${duty.session === 'morning' || duty.session === 'Morning'
                                                        ? 'bg-retro-blue/10 text-retro-blue border-retro-blue'
                                                        : 'bg-retro-red/10 text-retro-red border-retro-red'
                                                        }`}>
                                                        {duty.session}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`font-black text-xs uppercase tracking-wide ${duty.role === 'Deputy' ? 'text-purple-600' : 'text-retro-dark'
                                                        }`}>
                                                        {duty.role}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="font-mono font-bold text-retro-dark bg-retro-cream px-2 py-1 rounded border border-retro-dark/20 inline-block text-xs">
                                                        {duty.room}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-xs font-bold text-retro-secondary italic">
                                                    {duty.designation}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="px-8 py-5 bg-retro-cream/30 border-t-2 border-retro-dark flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-6 py-3 rounded-lg font-black text-retro-dark bg-retro-white border-2 border-retro-dark hover:bg-retro-dark hover:text-retro-white shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all uppercase tracking-wider text-xs"
                    >
                        Close Window
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FacultyDutiesModal;
