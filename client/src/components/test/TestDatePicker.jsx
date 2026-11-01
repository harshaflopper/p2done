import React, { useState, useEffect } from 'react';

// Calendar picker for the Test Portal, same look and behaviour as the
// Exam Window card on the Exam Allotment page.
const toDateStr = (dateObj) => {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const TestDatePicker = ({ selectedDates, setSelectedDates, onContinue }) => {
    const [dateRange, setDateRange] = useState({ start: '', end: '' });
    const [calendarMonth, setCalendarMonth] = useState(() => {
        const first = selectedDates[0] ? new Date(selectedDates[0]) : new Date();
        return new Date(first.getFullYear(), first.getMonth(), 1);
    });
    const [isDragging, setIsDragging] = useState(false);
    const [dragMode, setDragMode] = useState(null);

    const todayStr = toDateStr(new Date());

    const handleRangeChange = (field, value) => {
        const nextRange = { ...dateRange, [field]: value };
        setDateRange(nextRange);
        if (!nextRange.start || !nextRange.end) return;

        const start = new Date(nextRange.start);
        const end = new Date(nextRange.end);
        if (start > end) return;

        const dateArray = [];
        let current = new Date(start);
        while (current <= end) {
            if (current.getDay() !== 0) { // Exclude Sundays by default
                dateArray.push(new Date(current).toISOString().split('T')[0]);
            }
            current.setDate(current.getDate() + 1);
        }
        setSelectedDates(dateArray);
        setCalendarMonth(new Date(start.getFullYear(), start.getMonth(), 1));
    };

    useEffect(() => {
        const handleGlobalMouseUp = () => {
            setIsDragging(false);
            setDragMode(null);
        };
        window.addEventListener('mouseup', handleGlobalMouseUp);
        return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
    }, []);

    const handleDragSelect = (dateStr, mode) => {
        setSelectedDates(prev => {
            if (mode === 'select' && !prev.includes(dateStr)) {
                return [...prev, dateStr].sort();
            } else if (mode === 'deselect' && prev.includes(dateStr)) {
                return prev.filter(d => d !== dateStr).sort();
            }
            return prev;
        });
    };

    const handleSelectAllMonth = () => {
        const year = calendarMonth.getFullYear();
        const month = calendarMonth.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const newDates = new Set(selectedDates);
        for (let i = 1; i <= daysInMonth; i++) {
            const dateObj = new Date(year, month, i);
            const dateStr = toDateStr(dateObj);
            if (dateObj.getDay() !== 0 && dateStr >= todayStr) newDates.add(dateStr);
        }
        setSelectedDates(Array.from(newDates).sort());
    };

    const firstWeekday = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay();
    const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();

    return (
        <div className="max-w-xl mx-auto bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden mt-4">
            <div className="bg-retro-cream/30 px-8 py-6 border-b-2 border-retro-dark flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg bg-retro-blue border-2 border-retro-dark flex items-center justify-center text-white shadow-sm">
                    <i className="bi bi-calendar-range-fill text-xl"></i>
                </div>
                <div>
                    <h3 className="text-xl font-black text-retro-dark uppercase tracking-tight leading-none">Test Window</h3>
                    <p className="text-xs font-bold text-retro-secondary uppercase tracking-widest mt-1">Select Test Dates</p>
                </div>
            </div>

            <div className="p-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {[
                        { key: 'start', label: 'Start Date', icon: 'bi-calendar' },
                        { key: 'end', label: 'End Date', icon: 'bi-calendar-fill' }
                    ].map(field => (
                        <div key={field.key} className="space-y-2">
                            <label className="text-xs font-black text-retro-dark uppercase tracking-wider pl-1">{field.label}</label>
                            <div className="relative">
                                <input type="date" className="w-full px-4 py-3 rounded-lg border-2 border-retro-border bg-retro-white focus:border-retro-blue focus:bg-white focus:shadow-paper focus:translate-y-[-2px] outline-none transition-all font-bold text-retro-dark cursor-pointer hover:bg-retro-cream/20"
                                    value={dateRange[field.key]}
                                    onChange={e => handleRangeChange(field.key, e.target.value)}
                                />
                                <i className={`bi ${field.icon} absolute right-4 top-1/2 -translate-y-1/2 text-retro-secondary pointer-events-none`}></i>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="mt-8 border-2 border-retro-dark rounded-xl overflow-hidden bg-retro-white">
                    <div className="flex flex-col sm:flex-row items-center justify-between px-6 py-4 bg-retro-cream border-b-2 border-retro-dark gap-4">
                        <div className="flex items-center gap-4">
                            <button onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} className="w-8 h-8 flex items-center justify-center rounded-lg border-2 border-retro-dark bg-white hover:bg-retro-blue hover:text-white transition-colors">
                                <i className="bi bi-chevron-left"></i>
                            </button>
                            <h4 className="font-black text-retro-dark uppercase tracking-widest text-sm w-32 text-center">
                                {calendarMonth.toLocaleString('default', { month: 'long' })} {calendarMonth.getFullYear()}
                            </h4>
                            <button onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} className="w-8 h-8 flex items-center justify-center rounded-lg border-2 border-retro-dark bg-white hover:bg-retro-blue hover:text-white transition-colors">
                                <i className="bi bi-chevron-right"></i>
                            </button>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={handleSelectAllMonth} className="px-3 py-1.5 text-xs font-black uppercase tracking-wider border-2 border-retro-dark rounded-lg bg-white hover:bg-retro-blue hover:text-white transition-colors shadow-sm active:translate-y-[1px]">
                                Select All
                            </button>
                            <button onClick={() => setSelectedDates([])} className="px-3 py-1.5 text-xs font-black uppercase tracking-wider border-2 border-retro-dark rounded-lg bg-white hover:bg-red-500 hover:text-white transition-colors shadow-sm active:translate-y-[1px]">
                                Clear All
                            </button>
                        </div>
                    </div>
                    <div className="p-6">
                        <div className="grid grid-cols-7 gap-2 mb-2">
                            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
                                <div key={day} className="text-center text-xs font-black text-retro-secondary uppercase tracking-wider">{day}</div>
                            ))}
                        </div>
                        <div className="grid grid-cols-7 gap-2">
                            {Array.from({ length: firstWeekday }).map((_, i) => (
                                <div key={`empty-${i}`} className="p-2"></div>
                            ))}
                            {Array.from({ length: daysInMonth }).map((_, i) => {
                                const dateObj = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), i + 1);
                                const dateStr = toDateStr(dateObj);
                                const isSelected = selectedDates.includes(dateStr);
                                const isSunday = dateObj.getDay() === 0;
                                const isPast = dateStr < todayStr;

                                if (isPast) {
                                    return <div key={dateStr} className="h-10 w-full rounded-lg border-2 border-retro-border/30 bg-gray-50 flex items-center justify-center text-gray-300 font-bold text-sm cursor-not-allowed select-none">{i + 1}</div>;
                                }

                                return (
                                    <button
                                        key={dateStr}
                                        onMouseDown={() => {
                                            if (isSunday) return;
                                            setIsDragging(true);
                                            const willSelect = !selectedDates.includes(dateStr);
                                            setDragMode(willSelect ? 'select' : 'deselect');
                                            handleDragSelect(dateStr, willSelect ? 'select' : 'deselect');
                                        }}
                                        onMouseEnter={() => {
                                            if (isDragging && !isSunday) handleDragSelect(dateStr, dragMode);
                                        }}
                                        className={`h-10 w-full rounded-lg font-bold text-sm transition-all border-2 ${isSelected
                                            ? 'bg-retro-blue text-white border-retro-dark shadow-sm hover:bg-blue-600'
                                            : isSunday
                                                ? 'bg-red-50 text-red-300 border-red-100 opacity-50 cursor-not-allowed hover:bg-red-50'
                                                : 'bg-retro-white text-retro-dark border-retro-border hover:border-retro-blue hover:text-retro-blue'
                                            }`}
                                    >
                                        {i + 1}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div className="px-6 py-4 bg-retro-cream/50 border-t-2 border-retro-dark flex justify-between items-center text-xs font-bold text-retro-secondary uppercase tracking-widest select-none">
                        <span>Selected: {selectedDates.length} Days</span>
                        <span>Click & Drag to select multiple</span>
                    </div>
                </div>

                <div className="mt-8 pt-6 border-t-2 border-retro-border/50">
                    <button
                        className="w-full bg-retro-dark hover:bg-retro-blue text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-paper hover:translate-y-[-2px] active:translate-y-[0px] active:shadow-sm transition-all flex items-center justify-center gap-3 border-2 border-retro-dark group"
                        onClick={onContinue}
                    >
                        Continue
                    </button>
                </div>
            </div>
        </div>
    );
};

export default TestDatePicker;
