import React, { useState, useEffect } from 'react';

// Exam Window date picker: two months side by side, click or drag to pick days,
// add a whole range at once, and a list of the picked dates you can edit.
// Sundays and past days cannot be picked.
const toStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromStr = (s) => new Date(`${s}T00:00:00`);
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const ExamCalendar = ({ selectedDates, onChange, onContinue, readOnly = false }) => {
    const todayStr = toStr(new Date());
    const [viewMonth, setViewMonth] = useState(() => {
        const start = selectedDates[0] ? fromStr(selectedDates[0]) : new Date();
        return new Date(start.getFullYear(), start.getMonth(), 1);
    });
    const [range, setRange] = useState({ start: '', end: '' });
    const [rangeError, setRangeError] = useState('');
    const [dragMode, setDragMode] = useState(null); // 'select' | 'deselect' while dragging

    useEffect(() => {
        const stop = () => setDragMode(null);
        window.addEventListener('mouseup', stop);
        return () => window.removeEventListener('mouseup', stop);
    }, []);

    const selectable = (dateObj) => dateObj.getDay() !== 0 && toStr(dateObj) >= todayStr;
    const setDates = (set) => onChange([...set].sort());

    const applyDay = (dateStr, mode) => {
        const set = new Set(selectedDates);
        if (mode === 'select') set.add(dateStr); else set.delete(dateStr);
        setDates(set);
    };

    const addRange = () => {
        if (!range.start || !range.end) {
            setRangeError('Pick both dates');
            return;
        }
        const start = fromStr(range.start);
        const end = fromStr(range.end);
        if (start > end) {
            setRangeError('The end date is before the start date');
            return;
        }
        const set = new Set(selectedDates);
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            if (selectable(d)) set.add(toStr(d));
        }
        setDates(set);
        setRangeError('');
        setViewMonth(new Date(start.getFullYear(), start.getMonth(), 1));
    };

    const monthDays = (month) => {
        const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
        return Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1));
    };

    const setMonth = (month, select) => {
        const set = new Set(selectedDates);
        monthDays(month).forEach(d => {
            if (select && selectable(d)) set.add(toStr(d));
            if (!select) set.delete(toStr(d));
        });
        setDates(set);
    };

    const months = [viewMonth, new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1)];
    const monthLabel = (m, opts = { month: 'long', year: 'numeric' }) => m.toLocaleString('en-GB', opts);
    const monthKey = (m) => toStr(m).slice(0, 7);
    const shiftMonth = (n) => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + n, 1));

    // Months offered in the "jump to" list: from 2 months back to 2 years ahead
    const now = new Date();
    const jumpMonths = Array.from({ length: 27 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 2 + i, 1));
    if (!jumpMonths.some(m => monthKey(m) === monthKey(viewMonth))) jumpMonths.push(viewMonth);
    jumpMonths.sort((a, b) => a - b);
    const navBtn = 'h-9 px-3 flex items-center gap-1.5 rounded-lg border-2 border-retro-dark bg-white text-[11px] font-black uppercase tracking-wider hover:bg-retro-blue hover:text-white transition-colors';

    // Selected dates grouped by month for the side panel
    const groups = selectedDates.reduce((acc, ds) => {
        const key = ds.slice(0, 7);
        (acc[key] = acc[key] || []).push(ds);
        return acc;
    }, {});

    const smallBtn = 'px-2.5 py-1 text-[10px] font-black uppercase tracking-wider border-2 border-retro-dark rounded-md bg-white transition-colors disabled:opacity-40';

    const renderMonth = (month) => {
        const days = monthDays(month);
        const selectedInMonth = days.filter(d => selectedDates.includes(toStr(d))).length;
        return (
            <div key={toStr(month)} className="border-2 border-retro-dark rounded-xl overflow-hidden bg-retro-white">
                <div className="px-4 py-3 bg-retro-cream border-b-2 border-retro-dark flex items-center justify-between gap-2">
                    <div>
                        <h4 className="font-black text-retro-dark uppercase tracking-widest text-sm">{monthLabel(month)}</h4>
                        <p className="text-[10px] font-bold text-retro-secondary uppercase tracking-wider">{selectedInMonth} selected</p>
                    </div>
                    {!readOnly && (
                        <div className="flex gap-1.5">
                            <button onClick={() => setMonth(month, true)} className={`${smallBtn} hover:bg-retro-blue hover:text-white`} title="Select every Monday to Saturday from today">Weekdays</button>
                            <button onClick={() => setMonth(month, false)} disabled={selectedInMonth === 0} className={`${smallBtn} hover:bg-red-500 hover:text-white`}>Clear</button>
                        </div>
                    )}
                </div>
                <div className="p-3">
                    <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                        {WEEKDAYS.map(w => (
                            <div key={w} className={`text-center text-[10px] font-black uppercase tracking-wider ${w === 'Su' ? 'text-red-300' : 'text-retro-secondary'}`}>{w}</div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5 select-none">
                        {Array.from({ length: days[0].getDay() }).map((_, i) => <div key={`e-${i}`}></div>)}
                        {days.map(d => {
                            const ds = toStr(d);
                            const isSelected = selectedDates.includes(ds);
                            const isToday = ds === todayStr;
                            const isSunday = d.getDay() === 0;
                            const isPast = ds < todayStr;
                            const canPick = !readOnly && selectable(d);
                            const base = 'h-9 w-full rounded-lg text-sm font-bold border-2 transition-colors flex items-center justify-center';
                            const look = isSelected
                                ? 'bg-retro-blue text-white border-retro-dark'
                                : isPast
                                    ? 'bg-gray-50 text-gray-300 border-transparent'
                                    : isSunday
                                        ? 'bg-red-50 text-red-300 border-transparent'
                                        : 'bg-white text-retro-dark border-retro-border hover:border-retro-blue hover:text-retro-blue';
                            return (
                                <button
                                    key={ds}
                                    type="button"
                                    disabled={!canPick}
                                    title={isSunday ? 'Sunday' : isPast ? 'Past date' : undefined}
                                    onMouseDown={() => {
                                        if (!canPick) return;
                                        const mode = isSelected ? 'deselect' : 'select';
                                        setDragMode(mode);
                                        applyDay(ds, mode);
                                    }}
                                    onMouseEnter={() => {
                                        if (dragMode && canPick) applyDay(ds, dragMode);
                                    }}
                                    className={`${base} ${look} ${isToday && !isSelected ? 'ring-2 ring-retro-dark ring-offset-1' : ''} ${canPick ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                                >
                                    {d.getDate()}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="max-w-6xl mx-auto bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
            <div className="bg-retro-cream/30 px-6 py-5 border-b-2 border-retro-dark flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-retro-blue border-2 border-retro-dark flex items-center justify-center text-white shadow-sm">
                        <i className="bi bi-calendar-range-fill text-xl"></i>
                    </div>
                    <div>
                        <h3 className="text-xl font-black text-retro-dark uppercase tracking-tight leading-none">Exam Window</h3>
                        <p className="text-xs font-bold text-retro-secondary uppercase tracking-widest mt-1">
                            Click or drag on the calendar, or add a range
                        </p>
                    </div>
                </div>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-6">
                <div className="space-y-4">
                    {!readOnly && (
                        <div className="flex flex-col sm:flex-row sm:items-end gap-3 p-4 rounded-xl border-2 border-retro-dark/15 bg-retro-cream/20">
                            <div className="flex-1">
                                <label className="block text-[10px] font-black text-retro-dark uppercase tracking-wider mb-1">From</label>
                                <input type="date" min={todayStr} value={range.start} onChange={e => { setRange({ ...range, start: e.target.value }); setRangeError(''); }}
                                    className="w-full px-3 py-2 rounded-lg border-2 border-retro-border bg-white font-bold text-sm text-retro-dark focus:border-retro-blue outline-none" />
                            </div>
                            <div className="flex-1">
                                <label className="block text-[10px] font-black text-retro-dark uppercase tracking-wider mb-1">To</label>
                                <input type="date" min={range.start || todayStr} value={range.end} onChange={e => { setRange({ ...range, end: e.target.value }); setRangeError(''); }}
                                    className="w-full px-3 py-2 rounded-lg border-2 border-retro-border bg-white font-bold text-sm text-retro-dark focus:border-retro-blue outline-none" />
                            </div>
                            <button onClick={addRange} className="px-4 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-blue text-white text-xs font-black uppercase tracking-wider hover:bg-retro-blue/90 shadow-sm">
                                Add Range
                            </button>
                        </div>
                    )}
                    {rangeError && <p className="text-xs font-bold text-retro-red -mt-2">{rangeError}</p>}

                    {/* Month navigation: move the two-month view backward or forward */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border-2 border-retro-dark bg-retro-cream/40">
                        <button onClick={() => shiftMonth(-1)} className={navBtn} aria-label="Previous month">
                            <i className="bi bi-chevron-left"></i> Prev
                        </button>
                        <div className="flex items-center gap-2">
                            <select
                                value={monthKey(viewMonth)}
                                onChange={e => setViewMonth(fromStr(`${e.target.value}-01`))}
                                aria-label="Jump to month"
                                className="h-9 px-2 rounded-lg border-2 border-retro-dark bg-white text-xs font-black uppercase tracking-wider text-retro-dark outline-none focus:border-retro-blue cursor-pointer"
                            >
                                {jumpMonths.map(m => (
                                    <option key={monthKey(m)} value={monthKey(m)}>{monthLabel(m)}</option>
                                ))}
                            </select>
                            <button onClick={() => setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1))} className={navBtn}>
                                Today
                            </button>
                        </div>
                        <button onClick={() => shiftMonth(1)} className={navBtn} aria-label="Next month">
                            Next <i className="bi bi-chevron-right"></i>
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {months.map(renderMonth)}
                    </div>

                    <div className="flex flex-wrap gap-4 text-[10px] font-black uppercase tracking-wider text-retro-secondary">
                        <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-retro-blue border-2 border-retro-dark"></span>Selected</span>
                        <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-white border-2 border-retro-border ring-2 ring-retro-dark ring-offset-1"></span>Today</span>
                        <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-red-50 border-2 border-red-100"></span>Sunday (off)</span>
                        <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-gray-50 border-2 border-gray-100"></span>Past</span>
                    </div>
                </div>

                <div className="flex flex-col rounded-xl border-2 border-retro-dark overflow-hidden bg-retro-white lg:max-h-[620px]">
                    <div className="px-4 py-3 bg-retro-cream border-b-2 border-retro-dark flex items-center justify-between">
                        <h4 className="font-black text-retro-dark uppercase tracking-widest text-sm">Selected ({selectedDates.length})</h4>
                        {!readOnly && selectedDates.length > 0 && (
                            <button onClick={() => onChange([])} className={`${smallBtn} hover:bg-red-500 hover:text-white`}>Clear All</button>
                        )}
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[160px]">
                        {selectedDates.length === 0 ? (
                            <p className="text-xs font-bold text-retro-secondary text-center pt-8">No dates yet. Pick days on the calendar or add a range.</p>
                        ) : (
                            Object.keys(groups).map(key => (
                                <div key={key}>
                                    <p className="text-[10px] font-black text-retro-secondary uppercase tracking-widest mb-2">
                                        {monthLabel(fromStr(`${key}-01`))} · {groups[key].length}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {groups[key].map(ds => (
                                            <span key={ds} className="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-md bg-retro-blue/10 border border-retro-blue/40 text-xs font-bold text-retro-dark">
                                                {fromStr(ds).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}
                                                {!readOnly && (
                                                    <button onClick={() => applyDay(ds, 'deselect')} className="w-4 h-4 flex items-center justify-center rounded hover:bg-retro-red hover:text-white" aria-label={`Remove ${ds}`}>
                                                        <i className="bi bi-x text-sm"></i>
                                                    </button>
                                                )}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                    {!readOnly && (
                        <div className="p-4 border-t-2 border-retro-dark/10">
                            <button
                                onClick={onContinue}
                                disabled={selectedDates.length === 0}
                                className="w-full bg-retro-dark hover:bg-retro-blue text-white py-3 rounded-xl font-black text-sm uppercase tracking-widest shadow-paper hover:translate-y-[-2px] transition-all border-2 border-retro-dark disabled:opacity-40 disabled:hover:translate-y-0"
                            >
                                Continue with {selectedDates.length} day{selectedDates.length === 1 ? '' : 's'}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ExamCalendar;
