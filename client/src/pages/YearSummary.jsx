import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { Link } from 'react-router-dom';
import ExamContext from '../context/ExamContext';

// Duties per faculty for each exam of an academic year, plus duties added or
// removed by hand, and the year total used for fairness. Opened from Home.
const YearSummary = () => {
    const { loaded, years, selectedYear, selectYear } = useContext(ExamContext);
    const [summary, setSummary] = useState(null);
    const [search, setSearch] = useState('');
    const [dept, setDept] = useState('ALL');

    useEffect(() => {
        if (!selectedYear) return;
        let live = true;
        axios.get(`/api/years/${selectedYear}/summary`)
            .then(res => { if (live) setSummary(res.data); })
            .catch(err => console.error('Error loading year summary:', err));
        return () => { live = false; };
    }, [selectedYear]);

    if (!loaded) return null;

    const sortedYears = [...years].sort((a, b) => a.label.localeCompare(b.label));
    const rows = (summary?.rows || []).filter(r => r.isActive || r.total > 0);
    const hasManual = rows.some(r => r.manual);
    const departments = [...new Set(rows.map(r => r.department))].filter(Boolean).sort();
    const visibleRows = rows.filter(r => {
        if (dept !== 'ALL' && r.department !== dept) return false;
        const q = search.trim().toLowerCase();
        return !q || [r.name, r.initials, r.department].some(v => (v || '').toLowerCase().includes(q));
    });

    const downloadSummary = () => {
        const data = rows.map(r => {
            const row = { Name: r.name, Initials: r.initials, Department: r.department, Designation: r.designation };
            summary.exams.forEach(e => { row[e.name] = r.counts[e._id] || 0; });
            if (hasManual) row['Added by hand'] = r.manual || 0;
            row[`Total ${summary.year}`] = r.total;
            return row;
        });
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data), `Duties ${summary.year}`);
        XLSX.writeFile(book, `Duty_Summary_${summary.year}.xlsx`);
    };

    return (
        <div className="space-y-6 pb-20 font-sans text-retro-dark">
            <nav className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-retro-dark/70">
                <Link to="/" className="flex items-center gap-1.5 px-2 py-1 -ml-2 rounded-md hover:bg-retro-white/60 hover:text-retro-dark">
                    <i className="bi bi-house-door-fill"></i> Home
                </Link>
                <i className="bi bi-chevron-right text-[9px]"></i>
                <span className="text-retro-dark">Year Summary</span>
            </nav>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                <div>
                    <h1 className="text-3xl font-black tracking-tight uppercase">Year Duty Summary</h1>
                    <p className="text-sm font-bold text-retro-dark/70 mt-1">Duties per exam, plus any added by hand. The total is what fairness uses.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {sortedYears.map(y => (
                        <button
                            key={y.label}
                            onClick={() => selectYear(y.label)}
                            className={`px-4 py-2 rounded-lg border-2 text-sm font-black transition-all ${y.label === selectedYear
                                ? 'bg-retro-dark text-white border-retro-dark shadow-paper'
                                : 'bg-retro-white border-retro-dark/30 hover:border-retro-dark'}`}
                        >
                            {y.label}
                        </button>
                    ))}
                </div>
            </div>

            <section className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper overflow-hidden">
                <div className="px-5 py-4 border-b-2 border-retro-dark flex flex-col md:flex-row md:items-center gap-3">
                    <div className="relative">
                        <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or initials"
                            className="w-64 pl-8 pr-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs outline-none focus:border-retro-blue" />
                    </div>
                    <select value={dept} onChange={(e) => setDept(e.target.value)}
                        className="px-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs outline-none focus:border-retro-blue">
                        <option value="ALL">All departments</option>
                        {departments.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <span className="text-xs font-bold text-retro-secondary">{visibleRows.length} faculty</span>
                    <button onClick={downloadSummary} disabled={!summary} className="md:ml-auto px-4 py-2 rounded-lg border-2 border-retro-dark bg-white hover:bg-green-50 text-green-800 text-xs font-black uppercase tracking-wider disabled:opacity-40">
                        <i className="bi bi-file-earmark-excel-fill mr-1"></i> Download Excel
                    </button>
                </div>

                {!summary ? (
                    <p className="px-5 py-10 text-center text-sm font-bold text-retro-secondary">Loading...</p>
                ) : summary.exams.length === 0 && !hasManual ? (
                    <p className="px-5 py-10 text-center text-sm font-bold text-retro-secondary">No exams in {summary.year} yet.</p>
                ) : (
                    <div className="overflow-auto max-h-[640px]">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-retro-dark text-white sticky top-0">
                                <tr className="text-[10px] font-black uppercase tracking-widest">
                                    <th className="px-5 py-3">Faculty</th>
                                    <th className="px-5 py-3">Department</th>
                                    {summary.exams.map(e => <th key={e._id} className="px-3 py-3 text-center whitespace-nowrap">{e.name}</th>)}
                                    {hasManual && <th className="px-3 py-3 text-center whitespace-nowrap" title="Added or removed by hand in Faculty Details">By hand</th>}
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
                                        {hasManual && (
                                            <td className="px-3 py-2.5 text-center text-sm font-bold">
                                                {r.manual ? (r.manual > 0 ? `+${r.manual}` : r.manual) : 0}
                                            </td>
                                        )}
                                        <td className="px-4 py-2.5 text-center">
                                            <span className="inline-flex items-center justify-center min-w-8 h-8 px-2 rounded-lg bg-retro-blue text-white border-2 border-retro-dark text-sm font-black">{r.total}</span>
                                        </td>
                                    </tr>
                                ))}
                                {visibleRows.length === 0 && (
                                    <tr><td colSpan={summary.exams.length + 4} className="px-5 py-6 text-center text-xs font-bold text-retro-secondary">No faculty match</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
};

export default YearSummary;
