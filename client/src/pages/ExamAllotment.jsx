import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import useExamAllocation from '../hooks/useExamAllocation';
import { generateDeputyReport } from '../utils/exportUtils';
import { useLocation, useNavigate } from 'react-router-dom';
import PasswordConfirmationModal from '../components/PasswordConfirmationModal';
import StatusModal from '../components/StatusModal';
import ExamPageHeader from '../components/ExamPageHeader';
import ExamCalendar from '../components/ExamCalendar';
import LeaveModal from '../components/LeaveModal';
import DeptRulesModal from '../components/DeptRulesModal';
import FacultyRequestsModal from '../components/FacultyRequestsModal';
import ExamContext from '../context/ExamContext';
import { yearBaseline, isOnLeave, deptRuleMap, deptRuleLabel, requestMap, SEMESTERS, sessionSemesters, roomsFromIntake, defaultRelievers, defaultDeputies, deputiesFor } from '../utils/examUtils';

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
                                intake: sData.examInfo?.intake || '',
                                deputies: sData.examInfo?.deputiesManual ? sData.examInfo.deputies : undefined,
                                semesters: sessionSemesters(sData.examInfo),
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
                            relievers: defaultRelievers(amRooms),
                        },
                        afternoon: {
                            rooms: pmRooms,
                            roomsPerProf: 7,
                            relievers: defaultRelievers(pmRooms),
                        }
                    };
                });
                setConfig(fullConfig);
                
                // Auto-Allocate and Save immediately
                setTimeout(async () => {
                    const newAllocations = startAllocation(fullConfig, faculty, yearBaseline(faculty, selectedExam), selectedExam?.leaves || [], deptRuleMap(selectedExam), requestMap(selectedExam));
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
    const [leaveOpen, setLeaveOpen] = useState(false);
    const [deptRulesOpen, setDeptRulesOpen] = useState(false);
    const [requestsOpen, setRequestsOpen] = useState(false);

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
                            relievers: cfg[date][session]?.relievers || 0,
                            deputies: deputiesFor(cfg[date][session]),
                            deputiesManual: Number.isInteger(cfg[date][session]?.deputies),
                            intake: cfg[date][session]?.intake || '',
                            semesters: sessionSemesters(cfg[date][session])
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
    // Departments left out of this exam by a department rule cannot be allotted
    const examDeptRules = deptRuleMap(selectedExam);
    // (a rule limited to some dates still leaves the department available on the others)
    const allottable = activeFaculty.filter(f => {
        const rule = examDeptRules[f.department];
        return !(rule?.mode === 'exclude' && !rule.from && !rule.to);
    });
    const profsAvailable = allottable.filter(isTrueProfessor).length;
    const othersAvailable = allottable.length - profsAvailable;

    // Deputies (professors) and invigilators (everyone else) a session needs
    const sessionNeeds = (date, session) => {
        const c = config[date]?.[session] || {};
        const rooms = c.rooms || 0;
        return { rooms, deputies: deputiesFor(c), invigilators: rooms > 0 ? rooms + (c.relievers || 0) : 0 };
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

    // Change one session's settings
    const updateSession = (date, session, patch) => {
        setConfig(prev => ({
            ...prev,
            [date]: { ...prev[date], [session]: { ...prev[date][session], ...patch } }
        }));
        if (hasAllocations) setAllocStale(true);
    };

    // Rooms typed directly: relievers and DCS go back to the formula, the intake no longer applies
    const handleRoomChange = (date, session, value) => {
        const rooms = Math.max(0, parseInt(value) || 0);
        updateSession(date, session, { rooms, relievers: defaultRelievers(rooms), deputies: undefined, intake: '' });
    };

    // Intake (students): rooms = intake / 24, rounded up
    const handleIntakeChange = (date, session, value) => {
        const intake = Math.max(0, parseInt(value) || 0);
        const rooms = roomsFromIntake(intake);
        updateSession(date, session, { intake: intake || '', rooms, relievers: defaultRelievers(rooms), deputies: undefined });
    };

    // DCS or relievers changed by hand for one session
    const handleDeputiesChange = (date, session, value) => {
        const rooms = config[date]?.[session]?.rooms || 0;
        const n = value === '' ? undefined : Math.max(0, parseInt(value) || 0);
        updateSession(date, session, { deputies: n === defaultDeputies(rooms) ? undefined : n });
    };
    const handleRelieversChange = (date, session, value) => {
        updateSession(date, session, { relievers: Math.max(0, parseInt(value) || 0) });
    };

    // Semesters writing in a session (several for mixed sessions); used by faculty requests
    const toggleSemester = (date, session, n) => {
        const cur = sessionSemesters(config[date]?.[session]);
        const next = cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n].sort((a, b) => a - b);
        updateSession(date, session, { semesters: next, semester: undefined });
    };
    // Use one session's semesters for every morning (or every afternoon) session with an exam
    const copySemesters = (date, session) => {
        const sems = sessionSemesters(config[date]?.[session]);
        setConfig(prev => {
            const next = { ...prev };
            dates.forEach(d => {
                if ((next[d]?.[session]?.rooms || 0) > 0) {
                    next[d] = { ...next[d], [session]: { ...next[d][session], semesters: sems, semester: undefined } };
                }
            });
            return next;
        });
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
                if (am !== null) next[date].morning = { ...next[date].morning, rooms: am, relievers: defaultRelievers(am), deputies: undefined, intake: '' };
                if (pm !== null) next[date].afternoon = { ...next[date].afternoon, rooms: pm, relievers: defaultRelievers(pm), deputies: undefined, intake: '' };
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
        const result = startAllocation(config, faculty, yearBaseline(faculty, selectedExam), selectedExam.leaves || [], examDeptRules, requestMap(selectedExam));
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

    const leaves = selectedExam.leaves || [];
    const leaveCount = new Set(leaves.map(l => l.facultyId)).size;
    const deptRules = selectedExam.deptRules || [];
    const facultyRequests = selectedExam.facultyRequests || [];
    // Semester requests can only be checked in sessions that have a semester set
    const semesterRequests = facultyRequests.filter(r => r.semesters?.length).length;
    const untaggedSessions = dates.reduce((n, d) => n + ['morning', 'afternoon']
        .filter(s => (config[d]?.[s]?.rooms || 0) > 0 && sessionSemesters(config[d]?.[s]).length === 0).length, 0);

    const STEPS = [
        { n: 1, label: 'Dates', hint: dates.length ? `${dates.length} day${dates.length === 1 ? '' : 's'}` : 'Pick the days' },
        { n: 2, label: 'Rooms', hint: totals.sessions ? `${totals.rooms} rooms` : 'Rooms per session' },
        { n: 3, label: 'Allocate', hint: hasAllocations ? (allocStale ? 'Run again' : `${totalAssigned} duties`) : 'Assign faculty' }
    ];
    const canOpen = (n) => n === 1 || dates.length > 0 || (n === 2 && selectedDates.length > 0);

    const NOTICE_STYLES = {
        success: 'bg-emerald-50 border-emerald-500 text-emerald-900',
        warning: 'bg-amber-50 border-amber-500 text-amber-900',
        error: 'bg-red-50 border-retro-red text-red-900'
    };
    const NOTICE_ICONS = { success: 'bi-check-circle-fill', warning: 'bi-exclamation-triangle-fill', error: 'bi-x-circle-fill' };

    const ROLE_OPTIONS = [
        { key: 'ALL', label: 'All roles' },
        { key: 'PROFESSOR', label: 'Professors' },
        { key: 'ASSOCIATE', label: 'Associate Prof.' },
        { key: 'ASSISTANT', label: 'Assistant Prof.' },
        { key: 'OTHER', label: 'Others' }
    ];
    const filtersOn = desigFilter !== 'ALL' || deptFilter !== 'ALL' || searchQuery !== '';
    const fieldClass = 'px-3 py-2 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs outline-none focus:border-retro-blue';

    return (
        <div className="space-y-5 pb-20 font-sans text-retro-dark">
            <ExamPageHeader title="Allotment">
                <div className="flex flex-wrap items-center gap-2">
                <button
                    onClick={() => setLeaveOpen(true)}
                    className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-retro-white hover:bg-retro-cream/40 text-xs font-black uppercase tracking-wider flex items-center gap-2"
                >
                    <i className="bi bi-person-dash-fill"></i> Leave
                    {leaveCount > 0 && <span className="px-1.5 rounded-full bg-retro-dark text-white text-[10px]">{leaveCount}</span>}
                </button>
                <button
                    onClick={() => setDeptRulesOpen(true)}
                    className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-retro-white hover:bg-retro-cream/40 text-xs font-black uppercase tracking-wider flex items-center gap-2"
                    title="Department requests for this exam: leave a department out, or limit it per session"
                >
                    <i className="bi bi-building-fill-slash"></i> Dept Rules
                    {deptRules.length > 0 && <span className="px-1.5 rounded-full bg-retro-dark text-white text-[10px]">{deptRules.length}</span>}
                </button>
                <button
                    onClick={() => setRequestsOpen(true)}
                    className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-retro-white hover:bg-retro-cream/40 text-xs font-black uppercase tracking-wider flex items-center gap-2"
                    title="Approved requests of individual faculty: available only on some dates, or only for some semesters"
                >
                    <i className="bi bi-person-check-fill"></i> Requests
                    {facultyRequests.length > 0 && <span className="px-1.5 rounded-full bg-retro-dark text-white text-[10px]">{facultyRequests.length}</span>}
                </button>
                </div>
            </ExamPageHeader>

            {/* Steps */}
            <ol className="flex rounded-xl border-2 border-retro-dark bg-retro-white overflow-hidden shadow-paper">
                {STEPS.map((s, i) => {
                    const current = step === s.n;
                    const done = step > s.n;
                    const open = canOpen(s.n);
                    return (
                        <li key={s.n} className={`flex-1 ${i > 0 ? 'border-l-2 border-retro-dark' : ''}`}>
                            <button
                                onClick={() => open && !current && goToStep(s.n)}
                                disabled={!open}
                                className={`w-full h-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${current
                                    ? 'bg-retro-blue text-white'
                                    : open ? 'hover:bg-retro-cream/40' : 'text-retro-dark/35 cursor-not-allowed'}`}
                            >
                                <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[11px] font-black border-2 ${current
                                    ? 'bg-white text-retro-blue border-white'
                                    : done ? 'bg-emerald-600 text-white border-emerald-700' : 'border-current'}`}>
                                    {done ? <i className="bi bi-check-lg"></i> : s.n}
                                </span>
                                <span className="text-xs font-black uppercase tracking-wider">{s.label}</span>
                                <span className={`hidden sm:inline text-[11px] font-bold truncate ${current ? 'text-white/80' : 'text-retro-secondary'}`}>{s.hint}</span>
                            </button>
                        </li>
                    );
                })}
            </ol>

            {notice && (
                <div className={`px-4 py-2.5 rounded-xl border-2 flex items-start gap-3 text-sm font-bold ${NOTICE_STYLES[notice.type]}`}>
                    <i className={`bi ${NOTICE_ICONS[notice.type]} mt-0.5`}></i>
                    <p className="flex-1">{notice.text}</p>
                    <button onClick={() => setNotice(null)} className="opacity-60 hover:opacity-100" aria-label="Dismiss"><i className="bi bi-x-lg"></i></button>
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
                <div className="grid lg:grid-cols-[1fr_280px] gap-5 items-start">
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden min-w-0">
                        {!isReadOnly && (
                            <div className="px-5 py-3 border-b-2 border-retro-dark bg-retro-cream/40 flex flex-wrap items-center gap-3">
                                <span className="text-[11px] font-black uppercase tracking-wider mr-auto">Same rooms every day</span>
                                <input type="number" min="0" value={fillAm} onChange={e => setFillAm(e.target.value)} placeholder="AM"
                                    aria-label="AM rooms for every day"
                                    className="w-20 px-2 py-1.5 rounded-lg border-2 border-retro-blue/40 focus:border-retro-blue outline-none font-bold text-sm text-center bg-white" />
                                <input type="number" min="0" value={fillPm} onChange={e => setFillPm(e.target.value)} placeholder="PM"
                                    aria-label="PM rooms for every day"
                                    className="w-20 px-2 py-1.5 rounded-lg border-2 border-retro-red/40 focus:border-retro-red outline-none font-bold text-sm text-center bg-white" />
                                <button
                                    onClick={fillAllDays}
                                    disabled={fillAm === '' && fillPm === ''}
                                    className="px-3 py-1.5 rounded-lg border-2 border-retro-dark bg-white font-black text-[11px] uppercase tracking-wider disabled:opacity-40"
                                >
                                    Apply
                                </button>
                            </div>
                        )}
                        <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="text-[10px] font-black uppercase tracking-widest text-retro-secondary border-b-2 border-retro-dark/15">
                                    <th className="px-3 py-2.5">Session</th>
                                    <th className="px-1 py-2.5" title="Number of students writing; rooms = students / 24, rounded up">Intake</th>
                                    <th className="px-1 py-2.5">Rooms</th>
                                    <th className="px-1 py-2.5" title="Deputy Chief Superintendents: one per 7 rooms unless changed">DCS</th>
                                    <th className="px-1 py-2.5" title="Relievers and Tatkal: rooms / 5 + 10% of rooms, rounded up (at least 2 from 2 rooms), unless changed">Relievers</th>
                                    <th className="px-1 py-2.5" title="Semesters writing in this session; needed only for faculty with semester requests">Semesters</th>
                                    <th className="px-3 py-2.5 text-right" title="Invigilators: rooms + relievers">Inv.</th>
                                </tr>
                            </thead>
                            <tbody>
                                {dates.map(date => {
                                    const short = shortDays.includes(date);
                                    return ['morning', 'afternoon'].map(s => {
                                        const n = sessionNeeds(date, s);
                                        const c = config[date]?.[s] || {};
                                        const am = s === 'morning';
                                        const sems = sessionSemesters(c);
                                        const off = isReadOnly || n.rooms === 0;
                                        const num = `px-1 py-1.5 rounded-lg border-2 outline-none font-bold text-sm text-center bg-white disabled:bg-slate-50 disabled:opacity-60`;
                                        return (
                                            <tr key={`${date}-${s}`} className={`${am ? 'border-t-2 border-retro-dark/15' : 'border-t border-retro-dark/5'} ${short ? 'bg-red-50' : ''}`}>
                                                <td className="px-3 py-2 whitespace-nowrap">
                                                    {am && (
                                                        <div className="font-black text-sm">
                                                            {parseDay(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                                                            {short && <span className="ml-2 text-[10px] font-black text-retro-red uppercase">Not enough faculty</span>}
                                                        </div>
                                                    )}
                                                    <span className={`text-[10px] font-black uppercase tracking-wider ${am ? 'text-retro-blue' : 'text-retro-red'}`}>{am ? 'Morning' : 'Afternoon'}</span>
                                                </td>
                                                <td className="px-1 py-2">
                                                    <input type="number" min="0" disabled={isReadOnly} placeholder="-"
                                                        aria-label={`${am ? 'AM' : 'PM'} intake on ${date}`}
                                                        value={c.intake || ''}
                                                        onChange={(e) => handleIntakeChange(date, s, e.target.value)}
                                                        className={`w-14 ${num} ${am ? 'border-retro-blue/30 focus:border-retro-blue' : 'border-retro-red/30 focus:border-retro-red'}`} />
                                                </td>
                                                <td className="px-1 py-2">
                                                    <input type="number" min="0" disabled={isReadOnly} placeholder="0"
                                                        aria-label={`${am ? 'AM' : 'PM'} rooms on ${date}`}
                                                        value={c.rooms || ''}
                                                        onChange={(e) => handleRoomChange(date, s, e.target.value)}
                                                        className={`w-14 ${num} ${am ? 'border-retro-blue/30 focus:border-retro-blue' : 'border-retro-red/30 focus:border-retro-red'}`} />
                                                </td>
                                                <td className="px-1 py-2">
                                                    <input type="number" min="0" disabled={off}
                                                        aria-label={`${am ? 'AM' : 'PM'} deputies on ${date}`}
                                                        value={n.rooms > 0 ? n.deputies : ''}
                                                        onChange={(e) => handleDeputiesChange(date, s, e.target.value)}
                                                        className={`w-11 ${num} ${Number.isInteger(c.deputies) ? 'border-amber-500' : 'border-retro-dark/20'}`}
                                                        title={Number.isInteger(c.deputies) ? `Changed by hand (formula: ${defaultDeputies(n.rooms)})` : 'One per 7 rooms'} />
                                                </td>
                                                <td className="px-1 py-2">
                                                    <input type="number" min="0" disabled={off}
                                                        aria-label={`${am ? 'AM' : 'PM'} relievers on ${date}`}
                                                        value={n.rooms > 0 ? (c.relievers ?? 0) : ''}
                                                        onChange={(e) => handleRelieversChange(date, s, e.target.value)}
                                                        className={`w-11 ${num} ${n.rooms > 0 && (c.relievers ?? 0) !== defaultRelievers(n.rooms) ? 'border-amber-500' : 'border-retro-dark/20'}`}
                                                        title={`Formula: ${defaultRelievers(n.rooms)}`} />
                                                </td>
                                                <td className="px-1 py-2">
                                                    <div className="flex items-center gap-0.5">
                                                        {SEMESTERS.map(k => (
                                                            <button key={k} type="button" disabled={off}
                                                                onClick={() => toggleSemester(date, s, k)}
                                                                aria-label={`${am ? 'AM' : 'PM'} ${date} semester ${k}`}
                                                                aria-pressed={sems.includes(k)}
                                                                className={`w-5 h-7 rounded border text-[11px] font-black disabled:opacity-30 ${sems.includes(k) ? 'bg-retro-blue text-white border-retro-dark' : 'bg-white border-retro-dark/20 hover:border-retro-dark'}`}>
                                                                {k}
                                                            </button>
                                                        ))}
                                                        {!off && sems.length > 0 && (
                                                            <button type="button" onClick={() => copySemesters(date, s)}
                                                                title={`Use these semesters for every ${am ? 'morning' : 'afternoon'} session`}
                                                                aria-label={`Copy semesters to every ${am ? 'morning' : 'afternoon'} session`}
                                                                className="ml-0.5 w-6 h-7 rounded border border-retro-dark/20 hover:border-retro-dark bg-white text-xs">
                                                                <i className="bi bi-arrow-down-short"></i>
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2 text-right text-xs font-bold text-retro-secondary whitespace-nowrap">
                                                    {n.rooms > 0 ? <span className="font-black text-retro-dark">{n.invigilators}</span> : 'No exam'}
                                                </td>
                                            </tr>
                                        );
                                    });
                                })}
                            </tbody>
                        </table>
                        </div>
                        {!isReadOnly && (
                            <p className="px-5 py-2.5 border-t-2 border-retro-dark/10 text-[11px] font-bold text-retro-secondary">
                                Type the intake to get rooms (students / 24, rounded up), or type rooms directly. DCS and relievers follow the formula; change them if needed (changed values are outlined). Tick the semesters writing in each session; mixed sessions can have several.
                            </p>
                        )}
                    </div>

                    {/* Needed vs available */}
                    <aside className="bg-retro-white rounded-xl border-2 border-retro-dark shadow-paper p-5 space-y-4 lg:sticky lg:top-4">
                        <dl className="space-y-2 text-sm">
                            {[
                                ['Sessions', totals.sessions],
                                ['Rooms', totals.rooms],
                                ['Deputy duties', `${totals.deputies}`],
                                ['Invigilator duties', `${totals.invigilators}`]
                            ].map(([k, v]) => (
                                <div key={k} className="flex justify-between font-bold">
                                    <dt className="text-retro-secondary">{k}</dt>
                                    <dd className="font-black">{v}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="border-t-2 border-retro-dark/10 pt-3 space-y-1 text-xs font-bold text-retro-secondary">
                            <p>{profsAvailable} professors, about <span className="font-black text-retro-dark">{profsAvailable ? (totals.deputies / profsAvailable).toFixed(1) : '-'}</span> each</p>
                            <p>{othersAvailable} invigilators, about <span className="font-black text-retro-dark">{othersAvailable ? (totals.invigilators / othersAvailable).toFixed(1) : '-'}</span> each</p>
                            {leaveCount > 0 && <p>{leaveCount} on leave on some days</p>}
                            {facultyRequests.length > 0 && <p>{facultyRequests.length} faculty with approved requests</p>}
                            {semesterRequests > 0 && untaggedSessions > 0 && (
                                <p className="text-retro-red">{untaggedSessions} session{untaggedSessions === 1 ? ' has' : 's have'} no semester set; people with semester requests will not be put there.</p>
                            )}
                            {deptRules.map(r => (
                                <p key={r.department}>{r.department}: <span className="font-black text-retro-dark">{deptRuleLabel(r).toLowerCase()}</span></p>
                            ))}
                        </div>
                        {shortDays.length > 0 && (
                            <p className="text-xs font-bold text-retro-red">
                                {shortDays.length} day{shortDays.length === 1 ? ' needs' : 's need'} more people than are active.
                            </p>
                        )}
                        <button
                            onClick={() => goToStep(3)}
                            className="w-full px-5 py-3 rounded-lg font-black text-white bg-retro-blue hover:bg-retro-blue/90 border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center justify-center gap-2"
                        >
                            Next: Allocate <i className="bi bi-arrow-right"></i>
                        </button>
                    </aside>
                </div>
            )}

            {/* Step 3: Allocate and confirm */}
            {step === 3 && (
                <div className="space-y-4">
                    {/* One summary bar: numbers on the left, actions on the right */}
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark px-5 py-3 flex flex-col lg:flex-row lg:items-center gap-3">
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm font-bold mr-auto">
                            {hasAllocations ? (
                                <>
                                    <span><span className="font-black text-lg">{totalAssigned}</span><span className="text-retro-secondary"> / {totals.deputies + totals.invigilators} duties</span></span>
                                    <span><span className="font-black text-lg">{peopleWithDuty}</span><span className="text-retro-secondary"> of {activeFaculty.length} faculty</span></span>
                                    <span className="text-retro-secondary" title={`Duties each in ${selectedExam.academicYear}, all exams so far`}>
                                        Year: invigilators <span className="font-black text-retro-dark">{yearRange(activeFaculty.filter(f => !isTrueProfessor(f)))}</span>, professors <span className="font-black text-retro-dark">{yearRange(activeFaculty.filter(isTrueProfessor))}</span>
                                    </span>
                                </>
                            ) : (
                                <span className="text-retro-secondary">{totals.sessions} sessions, {totals.deputies + totals.invigilators} duties to fill</span>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                className="w-10 h-10 rounded-lg border-2 border-retro-dark bg-white hover:bg-retro-cream/40 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                                onClick={() => generateDeputyReport(allocations, config)}
                                disabled={!hasAllocations || allocStale}
                                title="Download the allocation report (.doc)"
                                aria-label="Download report"
                            >
                                <i className="bi bi-file-earmark-word-fill text-blue-700"></i>
                            </button>
                            {!isReadOnly && (
                                <>
                                    <button
                                        className={`px-5 h-10 rounded-lg font-black border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center gap-2 ${hasAllocations && !allocStale ? 'bg-white hover:bg-retro-cream/40' : 'bg-retro-dark text-white hover:bg-retro-blue'}`}
                                        onClick={handleAllocate}
                                    >
                                        <i className="bi bi-lightning-charge-fill"></i> {hasAllocations ? 'Allocate Again' : 'Allocate'}
                                    </button>
                                    <button
                                        className="px-5 h-10 rounded-lg font-black text-white bg-emerald-600 hover:bg-emerald-500 border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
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
                        <div className="px-4 py-2.5 rounded-xl border-2 bg-amber-50 border-amber-500 text-amber-900 text-sm font-bold flex items-center gap-3">
                            <i className="bi bi-arrow-repeat"></i>
                            Dates, rooms, semesters, leave, requests or department rules changed since the last allocation. Click Allocate Again before saving.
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
                        <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
                            {/* Filters, one line */}
                            <div className="px-4 py-3 border-b-2 border-retro-dark flex flex-wrap items-center gap-2">
                                <div className="relative">
                                    <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                                    <input type="text" placeholder="Search name or initials" value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)} className={`${fieldClass} w-56 pl-8`} />
                                </div>
                                <select value={desigFilter} onChange={(e) => setDesigFilter(e.target.value)} className={fieldClass} aria-label="Role">
                                    {ROLE_OPTIONS.map(o => (
                                        <option key={o.key} value={o.key}>{o.label} ({faculty.filter(f => matchesDesignation(f.designation, o.key)).length})</option>
                                    ))}
                                </select>
                                <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className={`${fieldClass} max-w-[260px]`} aria-label="Department">
                                    <option value="ALL">All departments</option>
                                    {[...new Set(faculty.map(f => f.department))].filter(Boolean).sort().map(d => (
                                        <option key={d} value={d}>{d}</option>
                                    ))}
                                </select>
                                {filtersOn && (
                                    <button onClick={() => { setDesigFilter('ALL'); setDeptFilter('ALL'); setSearchQuery(''); }}
                                        className="px-2 py-2 text-xs font-black uppercase text-retro-red hover:underline">Clear</button>
                                )}
                                <span className="text-xs font-bold text-retro-secondary">{visibleFaculty.length} of {faculty.length}</span>
                                <span className="ml-auto flex items-center gap-3 text-[10px] font-bold text-retro-secondary uppercase tracking-wider">
                                    <span className="flex items-center gap-1"><span className="px-1 rounded text-[9px] font-black border bg-retro-cream border-retro-dark text-retro-dark">DEP</span> Deputy</span>
                                    <span className="flex items-center gap-1"><i className="bi bi-check-lg text-retro-dark"></i> Invigilator</span>
                                    <span className="flex items-center gap-1"><span className="px-1 rounded text-[9px] font-black bg-slate-200 text-slate-600">L</span> Leave</span>
                                </span>
                            </div>

                            <div className="overflow-auto max-h-[70vh]">
                                <table className="w-full text-left border-collapse bg-retro-white">
                                    <thead className="bg-retro-dark text-white sticky top-0 z-20">
                                        <tr>
                                            <th rowSpan="2" className="px-4 py-2 text-[10px] font-black uppercase tracking-widest sticky left-0 bg-retro-dark z-10">Faculty</th>
                                            <th rowSpan="2" className="px-2 py-2 text-center text-[10px] font-black uppercase tracking-widest bg-retro-blue" title="Duties in this exam">Exam</th>
                                            <th rowSpan="2" className="px-2 py-2 text-center text-[10px] font-black uppercase tracking-widest" title={`All duties in ${selectedExam.academicYear}, including this exam and any added by hand`}>Year</th>
                                            {dates.map(date => (
                                                <th key={date} colSpan="2" className="text-center px-2 pt-2 pb-0.5 border-l border-white/20">
                                                    <span className="text-[10px] font-black uppercase whitespace-nowrap">{parseDay(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                                                </th>
                                            ))}
                                        </tr>
                                        <tr>
                                            {dates.map(date => (
                                                <React.Fragment key={date}>
                                                    <th className="px-1 pb-1.5 text-[8px] text-center font-black text-retro-cream border-l border-white/20">AM</th>
                                                    <th className="px-1 pb-1.5 text-[8px] text-center font-black text-retro-blue">PM</th>
                                                </React.Fragment>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-retro-border/50">
                                        {visibleFaculty.map((prof, idx) => {
                                            const count = examCounts[prof._id] || 0;
                                            const rowBg = idx % 2 === 0 ? 'bg-retro-white' : 'bg-[#f7f3e8]';
                                            const dutyOf = (date, s) => {
                                                if (allocations[date]?.[s]?.deputies?.some(p => p._id === prof._id)) return 'DEP';
                                                if (allocations[date]?.[s]?.invigilators?.some(p => p._id === prof._id)) return 'INV';
                                                return isOnLeave(leaves, prof._id, date, s) ? 'LEAVE' : null;
                                            };
                                            return (
                                                <tr key={prof._id} className={`${rowBg} hover:bg-retro-cream/40 ${prof.isActive ? '' : 'opacity-50'}`}>
                                                    <td className={`px-4 py-2 whitespace-nowrap sticky left-0 z-10 ${rowBg}`}>
                                                        <div className="font-bold text-sm leading-tight">{prof.name}</div>
                                                        <div className="text-[10px] font-bold text-retro-secondary">
                                                            <span className={isTrueProfessor(prof) ? 'text-purple-700' : ''}>{prof.designation || 'Lecturer'}</span> · {prof.department}{prof.isActive ? '' : ' · Inactive'}
                                                        </div>
                                                    </td>
                                                    <td className="px-2 py-2 text-center">
                                                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-md font-black text-sm ${count > 0 ? 'bg-retro-blue text-white' : 'text-retro-border'}`}>{count}</span>
                                                    </td>
                                                    <td className="px-2 py-2 text-center font-black text-sm">{(baseline[prof._id] || 0) + count}</td>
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
                                    <tfoot className="sticky bottom-0 z-20 border-t-2 border-retro-dark">
                                        <tr className="bg-[#f1ead6]">
                                            <td className="px-4 py-2 font-black text-retro-secondary text-xs uppercase tracking-widest sticky left-0 bg-[#f1ead6]">Filled</td>
                                            <td className="px-2 py-2 text-center font-black text-sm">{totalAssigned}</td>
                                            <td></td>
                                            {dates.map(date => (
                                                <React.Fragment key={date}>
                                                    {['morning', 'afternoon'].map(s => {
                                                        const a = allocations[date]?.[s];
                                                        const got = (a?.deputies?.length || 0) + (a?.invigilators?.length || 0);
                                                        const need = sessionNeeds(date, s);
                                                        const want = need.deputies + need.invigilators;
                                                        return (
                                                            <td key={s} className={`px-1 py-2 text-center ${s === 'morning' ? 'border-l border-retro-border' : ''}`}>
                                                                <span title={`${got} of ${want} filled`} className={`text-[11px] font-black ${got < want ? 'text-red-700' : ''}`}>{got}</span>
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
                    )}
                </div>
            )}

            <LeaveModal
                isOpen={leaveOpen}
                onClose={() => setLeaveOpen(false)}
                exam={selectedExam}
                faculty={faculty}
                dates={dates.length ? dates : [...selectedDates].sort()}
                readOnly={isReadOnly}
                onChanged={() => { if (hasAllocations) setAllocStale(true); }}
            />

            <FacultyRequestsModal
                isOpen={requestsOpen}
                onClose={() => setRequestsOpen(false)}
                exam={selectedExam}
                faculty={faculty}
                readOnly={isReadOnly}
                onChanged={() => { if (hasAllocations) setAllocStale(true); }}
            />

            <DeptRulesModal
                isOpen={deptRulesOpen}
                onClose={() => setDeptRulesOpen(false)}
                exam={selectedExam}
                faculty={faculty}
                readOnly={isReadOnly}
                onChanged={() => { if (hasAllocations) setAllocStale(true); }}
            />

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

// One duty cell: deputy badge, invigilator tick, or leave
const DutyCell = ({ session, allocated }) => {
    const isAm = session === 'morning';
    const edge = isAm ? 'border-l border-retro-border/50' : '';
    if (!allocated) return <td className={`p-1.5 ${edge}`}></td>;
    if (allocated === 'LEAVE') {
        return (
            <td className={`p-1.5 text-center bg-slate-100 ${edge}`} title="On leave">
                <span className="text-[9px] font-black text-slate-500">L</span>
            </td>
        );
    }
    return (
        <td className={`p-1.5 text-center ${edge}`}>
            {allocated === 'DEP' ? (
                <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-black border ${isAm ? 'bg-retro-cream text-retro-dark border-retro-dark' : 'bg-retro-blue text-white border-retro-dark'}`}>
                    DEP
                </span>
            ) : (
                <i className={`bi bi-check-lg font-bold ${isAm ? 'text-retro-dark' : 'text-retro-blue'}`}></i>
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
