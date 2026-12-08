import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import useExamAllocation from '../hooks/useExamAllocation';
import { generateDeputyReport } from '../utils/exportUtils';
import { useLocation, useNavigate } from 'react-router-dom';
import PasswordConfirmationModal from '../components/PasswordConfirmationModal';
import StatusModal from '../components/StatusModal';
import ExamPageHeader from '../components/ExamPageHeader';
import ExamCalendar from '../components/ExamCalendar';
import ExamContext from '../context/ExamContext';
import { yearBaseline } from '../utils/examUtils';

// 'YYYY-MM-DD' as a local date (new Date('YYYY-MM-DD') would be UTC)
const parseDay = (d) => new Date(`${d}T00:00:00`);
const formatDay = (d) => parseDay(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const ExamAllotmentPage = () => {
    const location = useLocation();
    const { selectedExam, isReadOnly, refresh } = useContext(ExamContext);
    // Allotments are loaded from and saved to the selected exam
    const examParams = selectedExam ? { params: { examId: selectedExam._id } } : {};
    const navigate = useNavigate();
    const [faculty, setFaculty] = useState([]);
    const [dates, setDates] = useState([]);
    const [config, setConfig] = useState({});
    const {
        allocations,
        setAllocations,
        startAllocation
    } = useExamAllocation(faculty);

    useEffect(() => {
        fetchFaculty();
        restoreStateFromDB();
    }, []);

    const fetchFaculty = async () => {
        try {
            const res = await axios.get('/api/faculty');
            setFaculty(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const restoreStateFromDB = async () => {
        try {
            const res = await axios.get('/api/allocations', examParams);
            const data = res.data;

            if (data && Object.keys(data).length > 0) {
                console.log('Restoring state from DB...');
                const restoredDates = Object.keys(data).sort();
                const restoredConfig = {};
                const restoredAllocations = {};

                restoredDates.forEach(date => {
                    restoredConfig[date] = {};
                    restoredAllocations[date] = {};

                    ['morning', 'afternoon'].forEach(session => {
                        if (data[date][session]) {
                            const sData = data[date][session];

                            // Restore Config
                            restoredConfig[date][session] = {
                                rooms: sData.examInfo?.rooms || 0,
                                relievers: sData.examInfo?.relievers || 0,
                                roomsPerProf: 7, // Default/Assumed
                                required: (sData.examInfo?.rooms || 0) + (sData.examInfo?.relievers || 0)
                            };

                            // Restore Allocations
                            restoredAllocations[date][session] = {
                                deputies: sData.deputies || [],
                                invigilators: sData.invigilators || []
                            };
                        } else {
                            // Default empty config if session missing but date exists
                            restoredConfig[date][session] = { rooms: 0, roomsPerProf: 7, relievers: 0 };
                        }
                    });
                });

                setDates(restoredDates);
                setConfig(restoredConfig);
                setAllocations(restoredAllocations);
                setStep(3); // Jump to Allocation View

                setSelectedDates(restoredDates);
            }
        } catch (err) {
            console.error('Failed to restore state:', err);
        }
    };

    // AI Automation Effect
    useEffect(() => {
        if (location.state?.aiMacro && faculty.length > 0) {
            console.log("AI Macro detected!", location.state.aiMacro);
            const macro = location.state.aiMacro;
            if (macro.dates && macro.dates.length > 0) {
                const newDates = macro.dates.sort();
                setSelectedDates(newDates);
                setDates(newDates);
                
                const fullConfig = {};
                newDates.forEach(d => {
                    const amRooms = macro.config?.[d]?.morning?.rooms || 0;
                    const pmRooms = macro.config?.[d]?.afternoon?.rooms || 0;
                    
                    fullConfig[d] = {
                        morning: {
                            rooms: amRooms,
                            roomsPerProf: 7,
                            relievers: Math.ceil((amRooms / 5) + (amRooms * 0.1)),
                        },
                        afternoon: {
                            rooms: pmRooms,
                            roomsPerProf: 7,
                            relievers: Math.ceil((pmRooms / 5) + (pmRooms * 0.1)),
                        }
                    };
                });
                setConfig(fullConfig);
                
                // Auto-Allocate and Save immediately
                setTimeout(async () => {
                    const newAllocations = startAllocation(fullConfig, faculty, yearBaseline(faculty, selectedExam));
                    setStep(3); 
                    
                    try {
                        const sessionData = {};
                        Object.keys(newAllocations).forEach(date => {
                            sessionData[date] = {};
                            ['morning', 'afternoon'].forEach(session => {
                                if (newAllocations[date][session]) {
                                    sessionData[date][session] = {
                                        examInfo: {
                                            rooms: fullConfig[date][session].rooms,
                                            relievers: fullConfig[date][session].relievers
                                        },
                                        deputies: newAllocations[date][session].deputies || [],
                                        invigilators: newAllocations[date][session].invigilators || []
                                    };
                                }
                            });
                        });
                        
                        console.log('AI Auto-Saving sessionData...');
                        await axios.post('/api/allocations', { ...sessionData, password: 'AUTO_SAVE_BYPASS' }, examParams);
                        
                        // Clear the room allotment flag so it auto-assigns rooms upon loading!
                        sessionStorage.removeItem('hasAutoAllocated_rooms_v3');
                        
                        // Successfully saved, navigate to Room Allotment for further AI actions!
                        navigate('/room-allotment');
                    } catch (err) {
                        console.error('AI Auto-Save failed', err);
                        setNotice({ type: 'error', text: 'Auto-allocation succeeded but auto-save failed. Please save manually.' });
                    }
                    
                }, 100);
                
                // Clear the state so it doesn't re-run on refresh
                window.history.replaceState({}, document.title);
            }
        }
    }, [location.state, faculty]);

    const [statusModal, setStatusModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'success'
    });
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);

    const [selectedDates, setSelectedDates] = useState([]);
    const [step, setStep] = useState(1); // 1: Dates, 2: Rooms, 3: Allocate and confirm
    // Inline message shown under the steps: { type: 'success' | 'warning' | 'error', text }
    const [notice, setNotice] = useState(null);
    // Dates or rooms changed after the last allocation, so it must be run again
    const [allocStale, setAllocStale] = useState(false);
    // Rooms typed in the "same rooms every day" boxes
    const [fillAm, setFillAm] = useState('');
    const [fillPm, setFillPm] = useState('');

    // Faculty Table Filters State
    const [desigFilter, setDesigFilter] = useState('ALL');
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    const hasAllocations = Object.keys(allocations).length > 0;

    const buildSessionData = (allocs, cfg) => {
        const sessionData = {};
        Object.keys(allocs).forEach(date => {
            if (!cfg[date]) return;
            sessionData[date] = {};
            ['morning', 'afternoon'].forEach(session => {
                // A session with no rooms has no exam, so nothing is saved for it
                if (allocs[date][session] && (cfg[date][session]?.rooms || 0) > 0) {
                    sessionData[date][session] = {
                        examInfo: {
                            rooms: cfg[date][session]?.rooms || 0,
                            relievers: cfg[date][session]?.relievers || 0
                        },
                        deputies: allocs[date][session].deputies || [],
                        invigilators: allocs[date][session].invigilators || []
                    };
                }
            });
        });
        return sessionData;
    };

    const handleSaveAllotment = async (password) => {
        if (!password) return;

        setSaveLoading(true);
        try {
            const payload = { ...buildSessionData(allocations, config), password, replaceAll: true };
            await axios.post('/api/allocations', payload, examParams);

            setIsConfirmModalOpen(false);
            refresh(); // exam dates and status come from the saved sessions
            setNotice({ type: 'success', text: `Allotment for ${selectedExam.name} is saved. Reports can now be downloaded from the Reports page.` });
            setStatusModal({
                isOpen: true,
                title: 'Saved',
                message: 'Allotment confirmed and saved.',
                type: 'success'
            });
        } catch (err) {
            console.error(err);
            const errMsg = err.response?.data?.msg || "Failed to save to database.";
            setStatusModal({
                isOpen: true,
                title: 'Error',
                message: errMsg,
                type: 'error'
            });
        } finally {
            setSaveLoading(false);
        }
    };

    // ---- Who can be allotted ----
    const isTrueProfessor = (f) => {
        const desig = (f.designation || '').toLowerCase();
        return desig.includes('professor') && !desig.includes('assistant') && !desig.includes('associate');
    };
    const activeFaculty = faculty.filter(f => f.isActive);
    const profsAvailable = activeFaculty.filter(isTrueProfessor).length;
    const othersAvailable = activeFaculty.length - profsAvailable;

    // Deputies (professors) and invigilators (everyone else) a session needs
    const sessionNeeds = (date, session) => {
        const c = config[date]?.[session] || {};
        const rooms = c.rooms || 0;
        return { rooms, deputies: Math.ceil(rooms / 7), invigilators: rooms + (c.relievers || 0) };
    };

    const totals = dates.reduce((t, date) => {
        ['morning', 'afternoon'].forEach(s => {
            const n = sessionNeeds(date, s);
            t.rooms += n.rooms;
            t.deputies += n.deputies;
            t.invigilators += n.invigilators;
            if (n.rooms > 0) t.sessions += 1;
        });
        return t;
    }, { rooms: 0, deputies: 0, invigilators: 0, sessions: 0 });

    // Days that need more people than there are (AM and PM workers must differ)
    const shortDays = dates.filter(date => {
        const am = sessionNeeds(date, 'morning');
        const pm = sessionNeeds(date, 'afternoon');
        return am.deputies + pm.deputies > profsAvailable || am.invigilators + pm.invigilators > othersAvailable;
    });

    // ---- Step navigation ----
    const handleContinue = () => {
        if (selectedDates.length === 0) {
            setNotice({ type: 'warning', text: 'Pick at least one exam date on the calendar.' });
            return;
        }
        const newDates = [...selectedDates].sort();
        const changed = newDates.join() !== dates.join();

        // Keep the rooms already entered for dates that are still selected
        const newConfig = {};
        newDates.forEach(date => {
            newConfig[date] = config[date] || {
                morning: { rooms: 0, roomsPerProf: 7, relievers: 0 },
                afternoon: { rooms: 0, roomsPerProf: 7, relievers: 0 }
            };
        });
        setDates(newDates);
        setConfig(newConfig);
        if (changed && hasAllocations) setAllocStale(true);
        setNotice(null);
        setStep(2);
    };

    const goToStep = (target) => {
        setNotice(null);
        if (target === 1) { setStep(1); return; }
        if (step === 1) { handleContinue(); return; }
        if (target === 2) { setStep(2); return; }
        if (totals.sessions === 0) {
            setNotice({ type: 'warning', text: 'Enter the number of rooms for at least one session first.' });
            return;
        }
        setStep(3);
    };

    const relieversFor = (rooms) => Math.ceil((rooms / 5) + (rooms * 0.1));

    const handleRoomChange = (date, session, value) => {
        const rooms = Math.max(0, parseInt(value) || 0);
        setConfig(prev => ({
            ...prev,
            [date]: {
                ...prev[date],
                [session]: { ...prev[date][session], rooms, relievers: relieversFor(rooms) }
            }
        }));
        if (hasAllocations) setAllocStale(true);
    };

    // Same room count for every day, AM and/or PM
    const fillAllDays = () => {
        const am = fillAm === '' ? null : Math.max(0, parseInt(fillAm) || 0);
        const pm = fillPm === '' ? null : Math.max(0, parseInt(fillPm) || 0);
        if (am === null && pm === null) return;
        setConfig(prev => {
            const next = { ...prev };
            dates.forEach(date => {
                next[date] = { ...next[date] };
                if (am !== null) next[date].morning = { ...next[date].morning, rooms: am, relievers: relieversFor(am) };
                if (pm !== null) next[date].afternoon = { ...next[date].afternoon, rooms: pm, relievers: relieversFor(pm) };
            });
            return next;
        });
        if (hasAllocations) setAllocStale(true);
        setFillAm('');
        setFillPm('');
    };

    const handleAllocate = () => {
        if (totals.sessions === 0) {
            setNotice({ type: 'warning', text: 'Enter the number of rooms for at least one session first.' });
            return;
        }
        const result = startAllocation(config, faculty, yearBaseline(faculty, selectedExam));
        setAllocStale(false);

        const short = [];
        dates.forEach(date => {
            ['morning', 'afternoon'].forEach(s => {
                const need = sessionNeeds(date, s);
                const got = result[date]?.[s];
                const missing = (need.deputies - (got?.deputies?.length || 0)) + (need.invigilators - (got?.invigilators?.length || 0));
                if (missing > 0) short.push(`${formatDay(date)} ${s === 'morning' ? 'AM' : 'PM'} (${missing} short)`);
            });
        });
        setNotice(short.length
            ? { type: 'warning', text: `Allocated, but some sessions could not be filled: ${short.join(', ')}.` }
            : { type: 'success', text: `Allocated ${totals.deputies + totals.invigilators} duties across ${totals.sessions} sessions. Check the table, then Confirm and Save.` });
    };

    // ---- Duty counts ----
    const baseline = yearBaseline(faculty, selectedExam);
    const examCounts = {};
    Object.values(allocations).forEach(day => {
        ['morning', 'afternoon'].forEach(sess => {
            (day[sess]?.deputies || []).forEach(p => { examCounts[p._id] = (examCounts[p._id] || 0) + 1; });
            (day[sess]?.invigilators || []).forEach(p => { examCounts[p._id] = (examCounts[p._id] || 0) + 1; });
        });
    });
    const totalAssigned = Object.values(examCounts).reduce((a, b) => a + b, 0);
    const peopleWithDuty = Object.keys(examCounts).length;

    // Year totals (other exams plus this one), for the fairness cards
    const yearRange = (list) => {
        if (list.length === 0) return '-';
        const vals = list.map(f => (baseline[f._id] || 0) + (examCounts[f._id] || 0));
        const min = Math.min(...vals), max = Math.max(...vals);
        return min === max ? `${min}` : `${min} to ${max}`;
    };

    // ---- Faculty table filters ----
    const matchesDesignation = (facultyDesignation, filterKey) => {
        if (filterKey === 'ALL') return true;
        const desig = (facultyDesignation || '').toLowerCase().trim();

        if (filterKey === 'PROFESSOR') {
            return (desig.includes('professor') || desig.includes('prof')) &&
                !desig.includes('assistant') && !desig.includes('asst') &&
                !desig.includes('associate') && !desig.includes('assoc');
        }
        if (filterKey === 'ASSOCIATE') return desig.includes('associate') || desig.includes('assoc');
        if (filterKey === 'ASSISTANT') return desig.includes('assistant') || desig.includes('asst');
        if (filterKey === 'OTHER') {
            const isProf = desig.includes('professor') || desig.includes('prof') ||
                desig.includes('assistant') || desig.includes('asst') ||
                desig.includes('associate') || desig.includes('assoc');
            return !isProf;
        }
        return true;
    };

    const matchesFilters = (prof) => {
        if (!matchesDesignation(prof.designation, desigFilter)) return false;
        if (deptFilter !== 'ALL' && prof.department !== deptFilter) return false;
        if (searchQuery.trim() !== '') {
            const q = searchQuery.toLowerCase().trim();
            return [prof.name, prof.initials, prof.department, prof.designation]
                .some(v => (v || '').toLowerCase().includes(q));
        }
        return true;
    };
    const visibleFaculty = faculty.filter(matchesFilters).sort((a, b) => {
        const pa = isTrueProfessor(a), pb = isTrueProfessor(b);
        if (pa && !pb) return -1;
        if (!pa && pb) return 1;
        if (a.department < b.department) return -1;
        if (a.department > b.department) return 1;
        return a.name.localeCompare(b.name);
    });

    const STEPS = [
        { n: 1, label: 'Exam Dates', hint: dates.length ? `${dates.length} day${dates.length === 1 ? '' : 's'}` : 'Pick the days' },
        { n: 2, label: 'Rooms', hint: totals.sessions ? `${totals.rooms} rooms, ${totals.sessions} sessions` : 'Rooms per session' },
        { n: 3, label: 'Allocate and Confirm', hint: hasAllocations ? (allocStale ? 'Needs a re-run' : `${totalAssigned} duties`) : 'Assign faculty' }
    ];
    const canOpen = (n) => n === 1 || dates.length > 0 || (n === 2 && selectedDates.length > 0);

    const NOTICE_STYLES = {
        success: 'bg-emerald-50 border-emerald-500 text-emerald-900',
        warning: 'bg-amber-50 border-amber-500 text-amber-900',
        error: 'bg-red-50 border-retro-red text-red-900'
    };
    const NOTICE_ICONS = { success: 'bi-check-circle-fill', warning: 'bi-exclamation-triangle-fill', error: 'bi-x-circle-fill' };

    return (
        <div className="space-y-6 pb-20 font-sans text-retro-dark">
            <ExamPageHeader title="Exam Allotment" subtitle="Pick the exam days, enter the rooms, then allot deputies and invigilators.">
                <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-retro-white border-2 border-retro-dark text-[11px] font-black uppercase tracking-wider">
                        <i className="bi bi-mortarboard-fill text-purple-700"></i> {profsAvailable} Professors
                    </span>
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-retro-white border-2 border-retro-dark text-[11px] font-black uppercase tracking-wider">
                        <i className="bi bi-people-fill text-retro-blue"></i> {othersAvailable} Invigilators
                    </span>
                </div>
            </ExamPageHeader>

            {/* Stepper */}
            <ol className="grid grid-cols-3 gap-3">
                {STEPS.map(s => {
                    const current = step === s.n;
                    const done = step > s.n;
                    const open = canOpen(s.n);
                    return (
                        <li key={s.n}>
                            <button
                                onClick={() => open && !current && goToStep(s.n)}
                                disabled={!open}
                                className={`w-full h-full text-left flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${current
                                    ? 'bg-retro-blue text-white border-retro-dark shadow-paper'
                                    : open
                                        ? 'bg-retro-white border-retro-dark hover:-translate-y-0.5 hover:shadow-paper'
                                        : 'bg-retro-white/50 border-retro-dark/20 text-retro-dark/40 cursor-not-allowed'}`}
                            >
                                <span className={`w-8 h-8 shrink-0 rounded-full border-2 flex items-center justify-center font-black text-sm ${current
                                    ? 'bg-white text-retro-blue border-retro-dark'
                                    : done ? 'bg-emerald-600 text-white border-retro-dark' : 'bg-retro-cream border-retro-dark/40'}`}>
                                    {done ? <i className="bi bi-check-lg"></i> : s.n}
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-xs font-black uppercase tracking-wider truncate">{s.label}</span>
                                    <span className={`block text-[11px] font-bold truncate ${current ? 'text-white/80' : 'text-retro-secondary'}`}>{s.hint}</span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>

            {notice && (
                <div className={`px-4 py-3 rounded-xl border-2 flex items-start gap-3 text-sm font-bold ${NOTICE_STYLES[notice.type]}`}>
                    <i className={`bi ${NOTICE_ICONS[notice.type]} mt-0.5`}></i>
                    <p className="flex-1">{notice.text}</p>
                    <button onClick={() => setNotice(null)} className="opacity-60 hover:opacity-100" title="Dismiss"><i className="bi bi-x-lg"></i></button>
                </div>
            )}

            {/* Step 1: Dates */}
            {step === 1 && (
                <ExamCalendar
                    selectedDates={selectedDates}
                    onChange={setSelectedDates}
                    onContinue={handleContinue}
                    readOnly={isReadOnly}
                />
            )}

            {/* Step 2: Rooms */}
            {step === 2 && (
                <div className="grid lg:grid-cols-[1fr_300px] gap-6 items-start animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="space-y-4 min-w-0">
                        {!isReadOnly && (
                            <div className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper px-5 py-4 flex flex-wrap items-end gap-4">
                                <div className="mr-auto">
                                    <h4 className="font-black uppercase tracking-tight">Same rooms every day</h4>
                                    <p className="text-[11px] font-bold text-retro-secondary">Fill all {dates.length} days at once, then adjust single days below.</p>
                                </div>
                                <label className="flex flex-col gap-1">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-retro-blue">AM rooms</span>
                                    <input type="number" min="0" value={fillAm} onChange={e => setFillAm(e.target.value)} placeholder="-"
                                        className="w-20 px-2 py-1.5 rounded-lg border-2 border-retro-blue/30 focus:border-retro-blue outline-none font-bold text-sm text-center bg-white" />
                                </label>
                                <label className="flex flex-col gap-1">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-retro-red">PM rooms</span>
                                    <input type="number" min="0" value={fillPm} onChange={e => setFillPm(e.target.value)} placeholder="-"
                                        className="w-20 px-2 py-1.5 rounded-lg border-2 border-retro-red/30 focus:border-retro-red outline-none font-bold text-sm text-center bg-white" />
                                </label>
                                <button
                                    onClick={fillAllDays}
                                    disabled={fillAm === '' && fillPm === ''}
                                    className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-retro-cream font-black text-xs uppercase tracking-wider hover:bg-retro-cream/60 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Apply to all days
                                </button>
                            </div>
                        )}

                        <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[560px]">
                                <thead>
                                    <tr className="bg-retro-cream border-b-2 border-retro-dark">
                                        <th className="px-5 py-3 font-black text-xs uppercase tracking-widest w-1/4">Date</th>
                                        <th className="px-5 py-3 font-black text-retro-blue text-xs uppercase tracking-widest border-l-2 border-retro-dark bg-retro-blue/5">Morning (AM)</th>
                                        <th className="px-5 py-3 font-black text-retro-red text-xs uppercase tracking-widest border-l-2 border-retro-dark bg-retro-red/5">Afternoon (PM)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y-2 divide-retro-dark/10">
                                    {dates.map(date => {
                                        const short = shortDays.includes(date);
                                        return (
                                            <tr key={date} className={`transition-colors ${short ? 'bg-red-50' : 'hover:bg-retro-cream/10'}`}>
                                                <td className="px-5 py-3 align-middle">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-9 w-9 rounded-lg bg-retro-dark text-retro-cream flex items-center justify-center font-black text-sm">
                                                            {parseDay(date).getDate()}
                                                        </div>
                                                        <div>
                                                            <div className="font-black text-sm uppercase leading-none">{parseDay(date).toLocaleDateString('en-GB', { weekday: 'short' })}</div>
                                                            <div className="text-[10px] font-bold text-retro-secondary uppercase tracking-widest mt-0.5">{parseDay(date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</div>
                                                            {short && <div className="text-[10px] font-black text-retro-red uppercase mt-0.5">Not enough faculty</div>}
                                                        </div>
                                                    </div>
                                                </td>
                                                {['morning', 'afternoon'].map(s => {
                                                    const n = sessionNeeds(date, s);
                                                    const am = s === 'morning';
                                                    return (
                                                        <td key={s} className={`px-5 py-3 align-middle border-l-2 border-retro-dark/10 ${am ? 'bg-retro-blue/5' : 'bg-retro-red/5'}`}>
                                                            <div className="flex items-center gap-5">
                                                                <input
                                                                    type="number" min="0"
                                                                    disabled={isReadOnly}
                                                                    aria-label={`${am ? 'AM' : 'PM'} rooms on ${date}`}
                                                                    className={`w-16 px-2 py-1.5 rounded-lg border-2 outline-none font-bold text-sm text-center bg-white disabled:bg-slate-50 ${am ? 'border-retro-blue/30 focus:border-retro-blue' : 'border-retro-red/30 focus:border-retro-red'}`}
                                                                    value={config[date]?.[s]?.rooms || ''}
                                                                    placeholder="0"
                                                                    onChange={(e) => handleRoomChange(date, s, e.target.value)}
                                                                />
                                                                {n.rooms > 0 ? (
                                                                    <div className="flex gap-4 text-[10px] font-bold text-retro-secondary uppercase">
                                                                        <span title="Deputies (professors): 1 per 7 rooms">Dep <span className="text-sm font-black text-retro-dark">{n.deputies}</span></span>
                                                                        <span title="Invigilators: 1 per room plus relievers">Inv <span className="text-sm font-black text-retro-dark">{n.invigilators}</span></span>
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-[10px] font-bold text-retro-secondary/60 uppercase">No exam</span>
                                                                )}
                                                            </div>
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Summary */}
                    <aside className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper p-5 space-y-4 lg:sticky lg:top-4">
                        <h4 className="font-black uppercase tracking-tight">Needed for this exam</h4>
                        <dl className="space-y-2 text-sm">
                            {[
                                ['Sessions with exams', totals.sessions],
                                ['Rooms', totals.rooms],
                                ['Deputy duties', totals.deputies],
                                ['Invigilator duties', totals.invigilators]
                            ].map(([k, v]) => (
                                <div key={k} className="flex justify-between font-bold">
                                    <dt className="text-retro-secondary">{k}</dt>
                                    <dd className="font-black">{v}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="border-t-2 border-retro-dark/10 pt-3 space-y-1.5 text-xs font-bold text-retro-secondary">
                            <p>About <span className="font-black text-retro-dark">{profsAvailable ? (totals.deputies / profsAvailable).toFixed(1) : '-'}</span> duties per professor</p>
                            <p>About <span className="font-black text-retro-dark">{othersAvailable ? (totals.invigilators / othersAvailable).toFixed(1) : '-'}</span> duties per invigilator</p>
                        </div>
                        {shortDays.length > 0 && (
                            <p className="text-xs font-bold text-retro-red">
                                <i className="bi bi-exclamation-triangle-fill mr-1"></i>
                                {shortDays.length} day{shortDays.length === 1 ? ' needs' : 's need'} more people than are active. Reduce rooms or activate more faculty.
                            </p>
                        )}
                        <div className="flex flex-col gap-2 pt-1">
                            <button
                                onClick={() => goToStep(3)}
                                className="w-full px-5 py-3 rounded-lg font-black text-white bg-retro-blue hover:bg-retro-blue/90 shadow-paper hover:-translate-y-0.5 transition-all border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center justify-center gap-2"
                            >
                                Next: Allocate <i className="bi bi-arrow-right"></i>
                            </button>
                            <button onClick={() => goToStep(1)} className="w-full px-5 py-2 rounded-lg font-bold text-retro-secondary hover:text-retro-dark hover:bg-retro-dark/5 uppercase tracking-wider text-xs">
                                <i className="bi bi-arrow-left mr-1"></i> Back to dates
                            </button>
                        </div>
                    </aside>
                </div>
            )}

            {/* Step 3: Allocate and confirm */}
            {step === 3 && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div>
                            <h4 className="font-black text-lg uppercase tracking-tight">
                                {hasAllocations ? 'Review the allocation' : 'Ready to allocate'}
                            </h4>
                            <p className="text-xs font-bold text-retro-secondary">
                                {dates.length} days, {totals.sessions} sessions, {totals.deputies + totals.invigilators} duties to fill
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            <button
                                className="px-4 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-white font-black text-xs uppercase tracking-wider hover:bg-retro-cream/40 flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                                onClick={() => generateDeputyReport(allocations, config)}
                                disabled={!hasAllocations || allocStale}
                                title="Official allocation report (.doc)"
                            >
                                <i className="bi bi-file-earmark-word-fill text-blue-700"></i> Report
                            </button>
                            {!isReadOnly && (
                                <>
                                    <button
                                        className="px-6 py-2.5 rounded-lg font-black text-white bg-retro-dark hover:bg-retro-blue shadow-paper hover:-translate-y-0.5 transition-all border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center gap-2"
                                        onClick={handleAllocate}
                                    >
                                        <i className="bi bi-lightning-charge-fill"></i> {hasAllocations ? 'Allocate Again' : 'Allocate'}
                                    </button>
                                    <button
                                        className="px-6 py-2.5 rounded-lg font-black text-white bg-emerald-600 hover:bg-emerald-500 shadow-paper hover:-translate-y-0.5 transition-all border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                                        onClick={() => setIsConfirmModalOpen(true)}
                                        disabled={!hasAllocations || allocStale}
                                    >
                                        <i className="bi bi-cloud-check-fill"></i> Confirm and Save
                                    </button>
                                </>
                            )}
                        </div>
                    </div>

                    {allocStale && (
                        <div className="px-4 py-3 rounded-xl border-2 bg-amber-50 border-amber-500 text-amber-900 text-sm font-bold flex items-center gap-3">
                            <i className="bi bi-arrow-repeat"></i>
                            Dates or rooms changed since the last allocation. Click Allocate Again before saving.
                        </div>
                    )}

                    {!hasAllocations ? (
                        <div className="bg-retro-white/80 rounded-xl border-2 border-dashed border-retro-dark/40 py-16 text-center">
                            <i className="bi bi-lightning-charge text-4xl text-retro-dark/40"></i>
                            <p className="mt-3 font-black uppercase tracking-wider">No allocation yet</p>
                            <p className="text-xs font-bold text-retro-secondary mt-1">
                                {isReadOnly ? 'This exam has no saved allocation.' : 'Click Allocate to share duties fairly, counting the whole academic year.'}
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Summary cards */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                {[
                                    { icon: 'bi-clipboard-check-fill', color: 'text-retro-blue', label: 'Duties assigned', value: totalAssigned, sub: `of ${totals.deputies + totals.invigilators} needed` },
                                    { icon: 'bi-people-fill', color: 'text-emerald-700', label: 'Faculty on duty', value: peopleWithDuty, sub: `of ${activeFaculty.length} active` },
                                    { icon: 'bi-person-badge-fill', color: 'text-retro-dark', label: 'Invigilators, year', value: yearRange(activeFaculty.filter(f => !isTrueProfessor(f))), sub: `duties each in ${selectedExam.academicYear}` },
                                    { icon: 'bi-mortarboard-fill', color: 'text-purple-700', label: 'Professors, year', value: yearRange(activeFaculty.filter(isTrueProfessor)), sub: `duties each in ${selectedExam.academicYear}` }
                                ].map(card => (
                                    <div key={card.label} className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper p-4">
                                        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-retro-secondary">
                                            <i className={`bi ${card.icon} ${card.color} text-sm`}></i> {card.label}
                                        </div>
                                        <div className="mt-2 text-2xl font-black">{card.value}</div>
                                        <div className="text-[11px] font-bold text-retro-secondary">{card.sub}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Filter Bar */}
                            <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark p-4 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4">
                                <div className="flex flex-wrap gap-2 items-center">
                                    {[
                                        { key: 'ALL', label: 'All' },
                                        { key: 'PROFESSOR', label: 'Professors' },
                                        { key: 'ASSOCIATE', label: 'Associate' },
                                        { key: 'ASSISTANT', label: 'Assistant' },
                                        { key: 'OTHER', label: 'Others' }
                                    ].map(pill => {
                                        const isActive = desigFilter === pill.key;
                                        const count = faculty.filter(f => matchesDesignation(f.designation, pill.key)).length;
                                        return (
                                            <button
                                                key={pill.key}
                                                onClick={() => setDesigFilter(pill.key)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-all border-2 flex items-center gap-1.5 ${isActive
                                                    ? 'bg-retro-blue text-white border-retro-dark shadow-sm'
                                                    : 'bg-white text-retro-dark border-retro-dark/30 hover:border-retro-blue hover:bg-retro-cream/20'}`}
                                            >
                                                <span>{pill.label}</span>
                                                <span className={`text-[9px] px-1.5 rounded-full font-black ${isActive ? 'bg-white text-retro-blue' : 'bg-retro-cream text-retro-dark'}`}>{count}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="flex flex-col sm:flex-row items-center gap-3">
                                    <select
                                        value={deptFilter}
                                        onChange={(e) => setDeptFilter(e.target.value)}
                                        className="w-full sm:w-auto px-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs uppercase outline-none focus:border-retro-blue cursor-pointer"
                                    >
                                        <option value="ALL">All Departments</option>
                                        {[...new Set(faculty.map(f => f.department))].filter(Boolean).sort().map(d => (
                                            <option key={d} value={d}>{d}</option>
                                        ))}
                                    </select>
                                    <div className="relative w-full sm:w-52">
                                        <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                                        <input
                                            type="text"
                                            placeholder="Search name or initials"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="w-full pl-8 pr-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs outline-none focus:border-retro-blue"
                                        />
                                    </div>
                                    <span className="text-xs font-bold text-retro-secondary whitespace-nowrap">
                                        <span className="font-black text-retro-dark">{visibleFaculty.length}</span> of {faculty.length}
                                    </span>
                                    {(desigFilter !== 'ALL' || deptFilter !== 'ALL' || searchQuery !== '') && (
                                        <button
                                            onClick={() => { setDesigFilter('ALL'); setDeptFilter('ALL'); setSearchQuery(''); }}
                                            className="px-3 py-2 text-xs font-bold text-retro-red hover:bg-red-50 rounded-lg border-2 border-red-300 uppercase shrink-0"
                                        >
                                            Clear
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Legend */}
                            <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-retro-dark/80 px-1">
                                <span className="flex items-center gap-1.5"><span className="px-1.5 py-0.5 rounded text-[9px] font-black border bg-retro-cream border-retro-dark">DEP</span> Deputy</span>
                                <span className="flex items-center gap-1.5"><i className="bi bi-check-lg"></i> Invigilator</span>
                                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-retro-cream border border-retro-dark/30"></span> AM</span>
                                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-retro-blue border border-retro-dark/30"></span> PM</span>
                                <span className="sm:ml-auto">Year = duties in all exams of {selectedExam.academicYear}, including this one</span>
                            </div>

                            {/* Table */}
                            <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
                                <div className="overflow-auto max-h-[700px]">
                                    <table className="w-full text-left border-collapse bg-retro-white">
                                        <thead className="bg-retro-dark text-white sticky top-0 z-20 shadow-md">
                                            <tr>
                                                <th className="px-5 py-3 text-[10px] font-black uppercase tracking-widest text-retro-border/60 sticky left-0 bg-retro-dark z-10">Faculty Member</th>
                                                <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-retro-border/60">Department</th>
                                                <th className="px-3 py-3 text-center text-[10px] font-black uppercase tracking-widest bg-retro-blue w-20">This Exam</th>
                                                <th className="px-3 py-3 text-center text-[10px] font-black uppercase tracking-widest w-20" title="All exams of this academic year, including this one">Year</th>
                                                {dates.map(date => (
                                                    <th key={date} colSpan="2" className="text-center px-2 py-2 border-l border-retro-secondary/50 bg-retro-secondary/20">
                                                        <span className="block text-[9px] uppercase tracking-wider text-retro-border">{parseDay(date).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                                                        <span className="block text-[10px] font-black uppercase whitespace-nowrap">{formatDay(date)}</span>
                                                    </th>
                                                ))}
                                            </tr>
                                            <tr>
                                                <th colSpan="4" className="bg-retro-dark h-1"></th>
                                                {dates.map(date => (
                                                    <React.Fragment key={date}>
                                                        <th className="px-1 py-1 text-[8px] text-center uppercase font-black text-retro-cream bg-retro-dark border-l border-retro-secondary/30">AM</th>
                                                        <th className="px-1 py-1 text-[8px] text-center uppercase font-black text-retro-blue bg-retro-dark">PM</th>
                                                    </React.Fragment>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-retro-border/50">
                                            {visibleFaculty.map((prof, idx) => {
                                                const desigLower = (prof.designation || '').toLowerCase();
                                                const isProf = isTrueProfessor(prof);
                                                const isAssoc = desigLower.includes('associate') || desigLower.includes('assoc');
                                                const isAsst = desigLower.includes('assistant') || desigLower.includes('asst');
                                                const count = examCounts[prof._id] || 0;
                                                const rowBg = idx % 2 === 0 ? 'bg-retro-white' : 'bg-[#f7f3e8]';
                                                const dutyOf = (date, s) => allocations[date]?.[s]?.deputies?.some(p => p._id === prof._id)
                                                    ? 'DEP'
                                                    : allocations[date]?.[s]?.invigilators?.some(p => p._id === prof._id) ? 'INV' : null;

                                                return (
                                                    <tr key={prof._id} className={`${rowBg} hover:bg-retro-cream/40 transition-colors ${prof.isActive ? '' : 'opacity-50'}`}>
                                                        <td className={`px-5 py-2.5 whitespace-nowrap sticky left-0 z-10 ${rowBg}`}>
                                                            <div className="flex items-center gap-3">
                                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${isProf
                                                                    ? 'bg-purple-100 border-purple-800 text-purple-900'
                                                                    : isAssoc ? 'bg-blue-100 border-blue-800 text-blue-900' : 'bg-retro-white border-retro-border text-retro-secondary'}`}>
                                                                    {prof.name.charAt(0)}
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold text-sm">{prof.name}</div>
                                                                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black border mt-0.5 uppercase tracking-wide ${isProf
                                                                        ? 'bg-purple-100 text-purple-800 border-purple-300'
                                                                        : isAssoc ? 'bg-blue-100 text-blue-800 border-blue-300'
                                                                            : isAsst ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                                                                : 'bg-retro-cream/80 text-retro-dark border-retro-dark/20'}`}>
                                                                        {prof.designation || 'Lecturer'}
                                                                    </span>
                                                                    {!prof.isActive && <span className="ml-1 text-[9px] font-black uppercase text-retro-secondary">Inactive</span>}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                                            <span className="px-2 py-1 rounded-md text-[10px] font-bold bg-retro-white text-retro-secondary border-2 border-retro-border">{prof.department}</span>
                                                        </td>
                                                        <td className="px-3 py-2.5 text-center">
                                                            <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-black text-sm border-2 ${count > 0 ? 'bg-retro-blue text-white border-retro-dark' : 'text-retro-border bg-retro-white border-retro-border'}`}>
                                                                {count}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2.5 text-center">
                                                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg font-black text-sm border-2 border-retro-dark/20 bg-retro-cream">
                                                                {(baseline[prof._id] || 0) + count}
                                                            </span>
                                                        </td>
                                                        {dates.map(date => (
                                                            <React.Fragment key={date}>
                                                                <DutyCell session="morning" allocated={dutyOf(date, 'morning')} />
                                                                <DutyCell session="afternoon" allocated={dutyOf(date, 'afternoon')} />
                                                            </React.Fragment>
                                                        ))}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                        <tfoot className="sticky bottom-0 bg-retro-white font-bold z-20 shadow-[0_-4px_20px_rgba(0,0,0,0.1)] border-t-2 border-retro-dark">
                                            <tr className="bg-[#f1ead6]">
                                                <td className="p-3 pl-5 font-black text-retro-secondary text-xs uppercase tracking-widest sticky left-0 bg-[#f1ead6]">Totals</td>
                                                <td></td>
                                                <td className="p-3 text-center">
                                                    <span className="inline-flex px-3 py-1 rounded-full bg-retro-dark text-white text-xs font-black">{totalAssigned}</span>
                                                </td>
                                                <td></td>
                                                {dates.map(date => (
                                                    <React.Fragment key={date}>
                                                        {['morning', 'afternoon'].map(s => {
                                                            const a = allocations[date]?.[s];
                                                            const got = (a?.deputies?.length || 0) + (a?.invigilators?.length || 0);
                                                            const need = sessionNeeds(date, s);
                                                            const want = need.deputies + need.invigilators;
                                                            return (
                                                                <td key={s} className={`p-2 text-center ${s === 'morning' ? 'border-l border-retro-border' : ''}`}>
                                                                    <span
                                                                        title={`${got} of ${want} filled`}
                                                                        className={`text-xs font-black px-2 py-1 rounded-md border ${got < want
                                                                            ? 'bg-red-100 text-red-800 border-red-400'
                                                                            : s === 'morning' ? 'bg-retro-cream text-retro-dark border-retro-dark/20' : 'bg-retro-blue text-white border-retro-dark/20'}`}
                                                                    >
                                                                        {got}
                                                                    </span>
                                                                </td>
                                                            );
                                                        })}
                                                    </React.Fragment>
                                                ))}
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* Password Confirmation Modal */}
            <PasswordConfirmationModal
                isOpen={isConfirmModalOpen}
                onClose={() => setIsConfirmModalOpen(false)}
                onConfirm={handleSaveAllotment}
                loading={saveLoading}
                title="Save & Publish"
                message="This will save the current allocation to the database, effectively publishing it. Please enter your administrator password to confirm."
                confirmText="Save Allotment"
                confirmColor="bg-emerald-600"
                icon="bi-cloud-upload-fill"
            />

            {/* Status Modal */}
            <StatusModal
                isOpen={statusModal.isOpen}
                onClose={() => setStatusModal({ ...statusModal, isOpen: false })}
                title={statusModal.title}
                message={statusModal.message}
                type={statusModal.type}
            />
        </div>
    );
};

// Helper sub-component for cleaner table cells
const DutyCell = ({ session, allocated }) => {
    if (!allocated) return <td className="p-2 border-l border-retro-border/50"></td>;

    const isDep = allocated === 'DEP';
    const isAm = session === 'morning';

    // AM colors: Cream/Dark, PM colors: Blue/White
    // Deputy: Solid Badge, Invigilator: Check Icon

    return (
        <td className={`p-2 text-center border-l border-retro-border/50 bg-retro-white`}>
            {isDep ? (
                <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-black tracking-wide shadow-sm border ${isAm ? 'bg-retro-cream text-retro-dark border-retro-dark' : 'bg-retro-blue text-white border-retro-dark'
                    }`}>
                    DEP
                </span>
            ) : (
                <div className={`w-6 h-6 mx-auto rounded-full flex items-center justify-center text-xs ${isAm ? 'text-retro-dark bg-retro-cream/50' : 'text-retro-blue bg-retro-blue/10'
                    }`}>
                    <i className="bi bi-check-lg font-bold"></i>
                </div>
            )}
        </td>
    );
};

// Remount the page whenever the selected exam changes, so nothing carries over between exams
const ExamAllotment = () => {
    const { selectedExam } = useContext(ExamContext);
    return <ExamAllotmentPage key={selectedExam._id} />;
};

export default ExamAllotment;
