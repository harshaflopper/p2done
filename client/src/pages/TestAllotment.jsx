import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import TestRosterBoard from '../components/test/TestRosterBoard';
import TestDatePicker from '../components/test/TestDatePicker';
import PasswordConfirmationModal from '../components/PasswordConfirmationModal';
import StatusModal from '../components/StatusModal';
import {
    TEST_SLOTS,
    getDesignationGroup,
    calculateRelievers,
    runTestAllocation,
    countDuties
} from '../hooks/useTestAllocation';
import {
    generateTestSlotReport,
    generateTestSlotPDF,
    generateTestDepartmentReport,
    generateTestDepartmentPDF
} from '../utils/testExportUtils';

const STEPS = [
    { id: 1, label: 'Departments', icon: 'bi-diagram-3-fill' },
    { id: 2, label: 'Faculty Roster', icon: 'bi-people-fill' },
    { id: 3, label: 'Test Dates', icon: 'bi-calendar-range-fill' },
    { id: 4, label: 'Slot Rooms', icon: 'bi-grid-3x3-gap-fill' },
    { id: 5, label: 'Allocation', icon: 'bi-clipboard-data-fill' }
];

const GROUP_LABELS = {
    PROFESSOR: 'Professors',
    ASSOCIATE: 'Associate Prof.',
    ASSISTANT: 'Assistant Prof.',
    OTHER: 'Others'
};

const emptySlotConfig = () => Object.fromEntries(TEST_SLOTS.map(s => [s.key, { rooms: 0, relievers: 0 }]));

const TestAllotment = () => {
    const [faculty, setFaculty] = useState([]);
    const [loading, setLoading] = useState(true);
    const [step, setStep] = useState(1);

    const [mainDepartment, setMainDepartment] = useState('');
    const [supportingDepartments, setSupportingDepartments] = useState([]);
    const [coordinators, setCoordinators] = useState([]);
    const [squad, setSquad] = useState([]);
    const [disabled, setDisabled] = useState([]);
    const [dates, setDates] = useState([]);
    const [config, setConfig] = useState({});
    const [allocations, setAllocations] = useState({});
    const [confirmedAt, setConfirmedAt] = useState(null);

    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [isResetModalOpen, setIsResetModalOpen] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [statusModal, setStatusModal] = useState({ isOpen: false, title: '', message: '', type: 'success' });

    // Allocation table filters
    const [desigFilter, setDesigFilter] = useState('ALL');
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [reportDept, setReportDept] = useState('ALL');

    useEffect(() => {
        const load = async () => {
            try {
                const [facRes, stateRes] = await Promise.all([
                    axios.get('/api/faculty'),
                    axios.get('/api/test/allotment')
                ]);
                setFaculty(facRes.data);

                const saved = stateRes.data;
                if (saved) {
                    setMainDepartment(saved.mainDepartment || '');
                    setSupportingDepartments(saved.supportingDepartments || []);
                    setCoordinators(saved.coordinators || []);
                    setSquad(saved.squad || []);
                    setDisabled(saved.disabled || []);
                    setDates(saved.dates || []);
                    setConfig(saved.config || {});
                    setAllocations(saved.allocations || {});
                    setConfirmedAt(saved.confirmedAt || null);
                    setStep(saved.step || 1);
                }
            } catch (err) {
                console.error('Failed to load test portal state:', err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const allDepartments = useMemo(
        () => [...new Set(faculty.map(f => f.department))].filter(Boolean).sort(),
        [faculty]
    );

    const unlockedDepartments = useMemo(
        () => [mainDepartment, ...supportingDepartments].filter(Boolean),
        [mainDepartment, supportingDepartments]
    );

    const unlockedFaculty = useMemo(
        () => faculty.filter(f => unlockedDepartments.includes(f.department)),
        [faculty, unlockedDepartments]
    );

    const eligibleFaculty = useMemo(() => {
        const excluded = new Set([...coordinators, ...squad, ...disabled]);
        return unlockedFaculty.filter(f => f.isActive && !excluded.has(f._id));
    }, [unlockedFaculty, coordinators, squad, disabled]);

    const currentState = (overrides = {}) => ({
        mainDepartment,
        supportingDepartments,
        coordinators,
        squad,
        disabled,
        dates,
        config,
        allocations,
        step,
        ...overrides
    });

    const saveDraft = async (overrides = {}) => {
        try {
            await axios.put('/api/test/allotment', currentState(overrides));
            setConfirmedAt(null);
        } catch (err) {
            console.error('Draft save failed:', err);
        }
    };

    const goToStep = (nextStep, overrides = {}) => {
        setStep(nextStep);
        saveDraft({ ...overrides, step: nextStep });
    };

    // ---------- Step 1: Departments ----------

    const handleMainDepartment = (dept) => {
        setMainDepartment(dept);
        setSupportingDepartments(prev => prev.filter(d => d !== dept));
    };

    const toggleSupporting = (dept) => {
        setSupportingDepartments(prev => prev.includes(dept) ? prev.filter(d => d !== dept) : [...prev, dept].sort());
    };

    const handleDepartmentsContinue = () => {
        if (!mainDepartment) {
            setStatusModal({ isOpen: true, title: 'Select Department', message: 'Please choose the department conducting the test.', type: 'error' });
            return;
        }
        // Drop roster choices for departments that are no longer unlocked
        const keep = new Set(faculty.filter(f => unlockedDepartments.includes(f.department)).map(f => f._id));
        const nextCoordinators = coordinators.filter(id => keep.has(id));
        const nextSquad = squad.filter(id => keep.has(id));
        const nextDisabled = disabled.filter(id => keep.has(id));
        setCoordinators(nextCoordinators);
        setSquad(nextSquad);
        setDisabled(nextDisabled);
        goToStep(2, { coordinators: nextCoordinators, squad: nextSquad, disabled: nextDisabled });
    };

    // ---------- Step 3: Dates ----------

    const [selectedDates, setSelectedDates] = useState([]);
    useEffect(() => { setSelectedDates(dates); }, [dates]);

    const handleDatesContinue = () => {
        if (selectedDates.length === 0) {
            setStatusModal({ isOpen: true, title: 'Select Dates', message: 'Please select at least one test date.', type: 'error' });
            return;
        }
        const nextConfig = {};
        selectedDates.forEach(date => {
            nextConfig[date] = config[date] || emptySlotConfig();
        });
        setDates(selectedDates);
        setConfig(nextConfig);
        goToStep(4, { dates: selectedDates, config: nextConfig });
    };

    // ---------- Step 4: Slot rooms ----------

    const handleRoomChange = (date, slotKey, value) => {
        const rooms = parseInt(value) || 0;
        setConfig(prev => ({
            ...prev,
            [date]: {
                ...prev[date],
                [slotKey]: { rooms, relievers: calculateRelievers(rooms) }
            }
        }));
    };

    const totalRequired = dates.reduce((sum, date) => sum + TEST_SLOTS.reduce((s, slot) => {
        const c = config[date]?.[slot.key];
        return s + (c ? c.rooms + c.relievers : 0);
    }, 0), 0);

    // ---------- Step 5: Allocation ----------

    const handleAllocate = () => {
        if (eligibleFaculty.length === 0) {
            setStatusModal({ isOpen: true, title: 'No Faculty', message: 'No faculty are available for duty. Check the Faculty Roster step.', type: 'error' });
            return;
        }
        const result = runTestAllocation(config, dates, eligibleFaculty);
        setAllocations(result.allocations);
        saveDraft({ allocations: result.allocations, step: 5 });
    };

    const handleConfirm = async (password) => {
        if (!password) return;
        setSaveLoading(true);
        try {
            const res = await axios.post('/api/test/allotment/confirm', { ...currentState(), password });
            setConfirmedAt(res.data.doc?.confirmedAt || new Date().toISOString());
            setIsConfirmModalOpen(false);
            setStatusModal({ isOpen: true, title: 'Success!', message: 'Test Allotment Confirmed and Saved successfully!', type: 'success' });
        } catch (err) {
            console.error(err);
            setStatusModal({ isOpen: true, title: 'Error', message: err.response?.data?.msg || 'Failed to save to database.', type: 'error' });
        } finally {
            setSaveLoading(false);
        }
    };

    const handleReset = async (password) => {
        if (!password) return;
        setSaveLoading(true);
        try {
            // Verify the password through the confirm endpoint before clearing
            await axios.post('/api/test/allotment/confirm', { password });
            await axios.delete('/api/test/allotment');
            setMainDepartment('');
            setSupportingDepartments([]);
            setCoordinators([]);
            setSquad([]);
            setDisabled([]);
            setDates([]);
            setConfig({});
            setAllocations({});
            setConfirmedAt(null);
            setStep(1);
            setIsResetModalOpen(false);
        } catch (err) {
            setStatusModal({ isOpen: true, title: 'Error', message: err.response?.data?.msg || 'Failed to reset.', type: 'error' });
        } finally {
            setSaveLoading(false);
        }
    };

    const hasAllocations = Object.values(allocations).some(day => Object.values(day || {}).some(list => list.length > 0));
    const dutyCounts = useMemo(() => countDuties(allocations), [allocations]);

    // Rows: everyone eligible plus anyone already allocated (e.g. restored from a saved draft)
    const tableFaculty = useMemo(() => {
        const ids = new Set(eligibleFaculty.map(f => f._id));
        const extra = unlockedFaculty.filter(f => !ids.has(f._id) && dutyCounts[f._id]);
        return [...eligibleFaculty, ...extra];
    }, [eligibleFaculty, unlockedFaculty, dutyCounts]);

    const filteredTableFaculty = tableFaculty
        .filter(prof => {
            if (desigFilter !== 'ALL' && getDesignationGroup(prof.designation) !== desigFilter) return false;
            if (deptFilter !== 'ALL' && prof.department !== deptFilter) return false;
            const q = searchQuery.toLowerCase().trim();
            if (q) {
                const hit = prof.name.toLowerCase().includes(q) ||
                    (prof.initials || '').toLowerCase().includes(q) ||
                    (prof.designation || '').toLowerCase().includes(q);
                if (!hit) return false;
            }
            return true;
        })
        .sort((a, b) => {
            const order = { PROFESSOR: 0, ASSOCIATE: 1, ASSISTANT: 2, OTHER: 3 };
            const diff = order[getDesignationGroup(a.designation)] - order[getDesignationGroup(b.designation)];
            if (diff !== 0) return diff;
            if (a.department !== b.department) return a.department < b.department ? -1 : 1;
            return a.name.localeCompare(b.name);
        });

    const slotFilled = (date, slotKey) => (allocations[date]?.[slotKey] || []).length;
    const isAllocated = (date, slotKey, id) => (allocations[date]?.[slotKey] || []).some(p => p._id === id);

    const testInfo = { mainDepartment };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center gap-4 py-32">
                <div className="w-12 h-12 border-4 border-retro-dark border-t-retro-white rounded-full animate-spin"></div>
                <p className="text-retro-dark font-black uppercase tracking-widest text-xs">Loading Test Portal...</p>
            </div>
        );
    }

    return (
        <div className="space-y-10 pb-20 font-sans text-slate-900">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-slate-200 pb-6">
                <div>
                    <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Test Allotment</h1>
                    {mainDepartment && (
                        <p className="text-xs font-bold text-retro-dark/70 uppercase tracking-widest mt-1">
                            {mainDepartment}{supportingDepartments.length > 0 && ` + ${supportingDepartments.join(', ')}`}
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-sm font-semibold shadow-sm">
                        <i className="bi bi-people-fill text-slate-500"></i>
                        {eligibleFaculty.length} Available Faculty
                    </span>
                    {step > 1 && (
                        <button
                            onClick={() => setIsResetModalOpen(true)}
                            className="px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider border-2 border-retro-dark bg-retro-white text-retro-red hover:bg-retro-red hover:text-white transition-colors shadow-sm"
                        >
                            Start Over
                        </button>
                    )}
                </div>
            </div>

            {/* Steps Indicator */}
            <div className="flex flex-wrap items-center gap-2 bg-retro-white/50 p-1.5 rounded-xl border-2 border-retro-dark/10 w-fit">
                {STEPS.map(s => {
                    const reachable = s.id <= step || (s.id === 5 && hasAllocations);
                    return (
                        <button
                            key={s.id}
                            onClick={() => reachable && setStep(s.id)}
                            disabled={!reachable}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all duration-300 border ${step === s.id
                                ? 'bg-retro-blue text-white shadow-paper border-retro-dark'
                                : reachable
                                    ? 'border-transparent text-retro-secondary hover:text-retro-blue hover:bg-retro-blue/10'
                                    : 'border-transparent text-retro-secondary/40 cursor-not-allowed'
                                }`}
                        >
                            <i className={`bi ${s.icon}`}></i>
                            <span>{s.id}. {s.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* Step 1: Departments */}
            {step === 1 && (
                <div className="max-w-3xl mx-auto bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
                    <div className="bg-retro-cream/30 px-8 py-6 border-b-2 border-retro-dark flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-retro-blue border-2 border-retro-dark flex items-center justify-center text-white shadow-sm">
                            <i className="bi bi-diagram-3-fill text-xl"></i>
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-retro-dark uppercase tracking-tight leading-none">Test Departments</h3>
                            <p className="text-xs font-bold text-retro-secondary uppercase tracking-widest mt-1">Only these departments will be unlocked</p>
                        </div>
                    </div>

                    <div className="p-8 space-y-8">
                        <div className="space-y-3">
                            <label className="text-xs font-black text-retro-dark uppercase tracking-wider pl-1">Department Conducting the Test</label>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                {allDepartments.map(dept => {
                                    const isSelected = mainDepartment === dept;
                                    const count = faculty.filter(f => f.department === dept).length;
                                    return (
                                        <button
                                            key={dept}
                                            onClick={() => handleMainDepartment(dept)}
                                            className={`px-4 py-3 rounded-lg border-2 text-left transition-all ${isSelected
                                                ? 'bg-retro-blue text-white border-retro-dark shadow-paper translate-y-[-2px]'
                                                : 'bg-retro-white text-retro-dark border-retro-border hover:border-retro-blue hover:text-retro-blue'
                                                }`}
                                        >
                                            <div className="font-black text-sm uppercase leading-tight">{dept}</div>
                                            <div className={`text-[10px] font-bold uppercase tracking-widest mt-1 ${isSelected ? 'text-white/80' : 'text-retro-secondary'}`}>{count} Faculty</div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {mainDepartment && (
                            <div className="space-y-3 pt-6 border-t-2 border-retro-border/50">
                                <label className="text-xs font-black text-retro-dark uppercase tracking-wider pl-1">Supporting Departments (Optional)</label>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                    {allDepartments.filter(d => d !== mainDepartment).map(dept => {
                                        const isSelected = supportingDepartments.includes(dept);
                                        const count = faculty.filter(f => f.department === dept).length;
                                        return (
                                            <button
                                                key={dept}
                                                onClick={() => toggleSupporting(dept)}
                                                className={`px-4 py-3 rounded-lg border-2 text-left transition-all flex items-start justify-between gap-2 ${isSelected
                                                    ? 'bg-retro-dark text-white border-retro-dark shadow-paper translate-y-[-2px]'
                                                    : 'bg-retro-white text-retro-dark border-retro-border hover:border-retro-blue hover:text-retro-blue'
                                                    }`}
                                            >
                                                <div>
                                                    <div className="font-black text-sm uppercase leading-tight">{dept}</div>
                                                    <div className={`text-[10px] font-bold uppercase tracking-widest mt-1 ${isSelected ? 'text-white/70' : 'text-retro-secondary'}`}>{count} Faculty</div>
                                                </div>
                                                <i className={`bi ${isSelected ? 'bi-check-square-fill' : 'bi-square'} text-base`}></i>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="pt-6 border-t-2 border-retro-border/50">
                            <button
                                className="w-full bg-retro-dark hover:bg-retro-blue text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-paper hover:translate-y-[-2px] active:translate-y-[0px] active:shadow-sm transition-all flex items-center justify-center gap-3 border-2 border-retro-dark"
                                onClick={handleDepartmentsContinue}
                            >
                                Continue
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Step 2: Roster */}
            {step === 2 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="flex flex-col sm:flex-row justify-between items-center bg-retro-white p-5 rounded-xl border-2 border-retro-dark shadow-paper sticky top-0 z-20 backdrop-blur-md">
                        <div>
                            <h4 className="font-black text-retro-dark text-lg uppercase tracking-tight">Faculty Roster</h4>
                            <p className="text-xs font-bold text-retro-secondary uppercase tracking-widest mt-1">
                                Drag Test Coordinators and Squad out of the pool. Disable anyone not on duty.
                            </p>
                        </div>
                        <div className="flex gap-3 mt-4 sm:mt-0">
                            <button className="px-6 py-2.5 rounded-lg font-bold text-retro-secondary hover:text-retro-dark hover:bg-retro-dark/5 transition uppercase tracking-wider text-xs" onClick={() => goToStep(1)}>
                                Back
                            </button>
                            <button className="px-6 py-3 rounded-lg font-black text-white bg-retro-blue hover:bg-retro-blue/90 shadow-paper hover:translate-y-[-2px] active:translate-y-[0px] transition-all border-2 border-retro-dark uppercase tracking-wider text-xs" onClick={() => goToStep(3)}>
                                Continue
                            </button>
                        </div>
                    </div>

                    <TestRosterBoard
                        unlockedFaculty={unlockedFaculty}
                        departments={unlockedDepartments}
                        coordinators={coordinators}
                        setCoordinators={setCoordinators}
                        squad={squad}
                        setSquad={setSquad}
                        disabled={disabled}
                        setDisabled={setDisabled}
                    />
                </div>
            )}

            {/* Step 3: Dates */}
            {step === 3 && (
                <div className="space-y-6">
                    <div className="max-w-xl mx-auto flex justify-start">
                        <button className="px-6 py-2.5 rounded-lg font-bold text-retro-dark hover:bg-retro-dark/5 transition uppercase tracking-wider text-xs" onClick={() => goToStep(2)}>
                            <i className="bi bi-chevron-left"></i> Back
                        </button>
                    </div>
                    <TestDatePicker
                        selectedDates={selectedDates}
                        setSelectedDates={setSelectedDates}
                        onContinue={handleDatesContinue}
                    />
                </div>
            )}

            {/* Step 4: Slot rooms */}
            {step === 4 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="flex flex-col sm:flex-row justify-between items-center bg-retro-white p-5 rounded-xl border-2 border-retro-dark shadow-paper sticky top-0 z-20 backdrop-blur-md">
                        <div>
                            <h4 className="font-black text-retro-dark text-lg uppercase tracking-tight">Enter Rooms Required</h4>
                            <p className="text-xs font-bold text-retro-secondary uppercase tracking-widest mt-1">
                                Set room counts for {dates.length} days. {totalRequired} invigilations needed, {eligibleFaculty.length} faculty available.
                            </p>
                        </div>
                        <div className="flex gap-3 mt-4 sm:mt-0">
                            <button className="px-6 py-2.5 rounded-lg font-bold text-retro-secondary hover:text-retro-dark hover:bg-retro-dark/5 transition uppercase tracking-wider text-xs" onClick={() => goToStep(3)}>
                                Back
                            </button>
                            <button
                                className="px-6 py-3 rounded-lg font-black text-white bg-retro-blue hover:bg-retro-blue/90 shadow-paper hover:translate-y-[-2px] active:translate-y-[0px] transition-all border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center gap-2 disabled:opacity-50"
                                onClick={() => goToStep(5)}
                                disabled={totalRequired === 0}
                            >
                                Allocate <i className="bi bi-lightning-charge-fill"></i>
                            </button>
                        </div>
                    </div>

                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[900px]">
                            <thead>
                                <tr className="bg-retro-cream border-b-2 border-retro-dark">
                                    <th className="px-6 py-4 font-black text-retro-dark text-xs uppercase tracking-widest w-1/6">Date</th>
                                    {TEST_SLOTS.map(slot => (
                                        <th key={slot.key} className={`px-4 py-4 font-black text-xs uppercase tracking-widest border-l-2 border-retro-dark ${slot.half === 'am' ? 'text-retro-blue bg-retro-blue/5' : 'text-retro-red bg-retro-red/5'}`}>
                                            <div>{slot.label}</div>
                                            <div className="text-[10px] font-bold text-retro-secondary tracking-wider mt-0.5">{slot.time}</div>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y-2 divide-retro-dark/10">
                                {dates.map(date => (
                                    <tr key={date} className="hover:bg-retro-cream/10 transition-colors group">
                                        <td className="px-6 py-4 align-middle">
                                            <div className="flex items-center gap-3">
                                                <div className="h-8 w-8 rounded-lg bg-retro-dark text-retro-cream flex items-center justify-center font-black text-xs shadow-sm group-hover:rotate-6 transition-transform">
                                                    {new Date(date).getDate()}
                                                </div>
                                                <div>
                                                    <div className="font-black text-retro-dark text-sm uppercase leading-none">
                                                        {new Date(date).toLocaleDateString('en-GB', { weekday: 'short' })}
                                                    </div>
                                                    <div className="text-[10px] font-bold text-retro-secondary uppercase tracking-widest mt-0.5">
                                                        {new Date(date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        {TEST_SLOTS.map(slot => {
                                            const isAm = slot.half === 'am';
                                            const c = config[date]?.[slot.key] || { rooms: 0, relievers: 0 };
                                            return (
                                                <td key={slot.key} className={`px-4 py-4 align-middle border-l-2 border-retro-dark/10 ${isAm ? 'bg-retro-blue/5' : 'bg-retro-red/5'}`}>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[10px] font-black text-retro-secondary uppercase tracking-widest">Rooms</span>
                                                        <input type="number" min="0"
                                                            className={`w-16 px-2 py-1.5 rounded-lg border-2 outline-none font-bold text-retro-dark text-sm text-center bg-white shadow-inner transition-colors ${isAm ? 'border-retro-blue/20 focus:border-retro-blue focus:bg-retro-blue/5' : 'border-retro-red/20 focus:border-retro-red focus:bg-retro-red/5'}`}
                                                            value={c.rooms || ''}
                                                            placeholder="0"
                                                            onChange={(e) => handleRoomChange(date, slot.key, e.target.value)}
                                                        />
                                                        <span className="text-[10px] font-bold text-retro-secondary/80">
                                                            Inv: <span className={`font-black text-sm ${isAm ? 'text-retro-blue' : 'text-retro-red'}`}>{c.rooms + c.relievers}</span>
                                                        </span>
                                                    </div>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Step 5: Allocation */}
            {step === 5 && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark p-6 flex flex-col md:flex-row justify-between items-center gap-6">
                        <div className="flex items-center gap-4">
                            <button className="px-4 py-2.5 rounded-lg font-bold text-retro-secondary hover:text-retro-dark hover:bg-retro-dark/5 transition uppercase tracking-wider text-xs" onClick={() => goToStep(4)}>
                                Back
                            </button>
                            <div>
                                <h4 className="font-black text-retro-dark text-lg uppercase tracking-tight">Allocate duties for {dates.length} days</h4>
                                {confirmedAt && (
                                    <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest mt-1">
                                        <i className="bi bi-patch-check-fill"></i> Confirmed {new Date(confirmedAt).toLocaleString('en-GB')}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button className="bg-retro-dark hover:bg-retro-blue text-white px-8 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs" onClick={handleAllocate}>
                                Allocate
                            </button>
                            <button
                                className="bg-emerald-600 hover:bg-emerald-500 text-white px-8 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50"
                                onClick={() => setIsConfirmModalOpen(true)}
                                disabled={!hasAllocations}
                            >
                                Confirm Allotment
                            </button>
                        </div>
                    </div>

                    {/* Reports */}
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark p-5 space-y-4">
                        <div className="flex items-center gap-2 border-b-2 border-retro-dark/10 pb-3">
                            <i className="bi bi-file-earmark-arrow-down-fill text-retro-blue text-lg"></i>
                            <h4 className="font-black text-retro-dark uppercase text-sm">Reports</h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <div className="text-[10px] font-black uppercase tracking-wider text-retro-secondary">Slot-wise Duty List</div>
                                <div className="flex gap-2">
                                    <button className="flex-1 bg-retro-white hover:bg-green-50 text-green-700 border-2 border-retro-border hover:border-green-600 px-4 py-3 rounded-xl font-bold shadow-sm transition flex items-center justify-center gap-2 uppercase tracking-wider text-xs disabled:opacity-40" disabled={!hasAllocations} onClick={() => generateTestSlotReport(allocations, config, testInfo)}>
                                        <i className="bi bi-file-earmark-word-fill text-lg"></i> .doc
                                    </button>
                                    <button className="flex-1 bg-retro-white hover:bg-red-50 text-retro-red border-2 border-retro-border hover:border-retro-red px-4 py-3 rounded-xl font-bold shadow-sm transition flex items-center justify-center gap-2 uppercase tracking-wider text-xs disabled:opacity-40" disabled={!hasAllocations} onClick={() => generateTestSlotPDF(allocations, config, testInfo)}>
                                        <i className="bi bi-file-earmark-pdf-fill text-lg"></i> .pdf
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <div className="text-[10px] font-black uppercase tracking-wider text-retro-secondary">Department-wise Duty List</div>
                                    <select
                                        value={reportDept}
                                        onChange={(e) => setReportDept(e.target.value)}
                                        className="px-2 py-1 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-[10px] uppercase outline-none focus:border-retro-blue cursor-pointer"
                                    >
                                        <option value="ALL">All Departments</option>
                                        {unlockedDepartments.map(d => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                </div>
                                <div className="flex gap-2">
                                    <button className="flex-1 bg-retro-white hover:bg-green-50 text-green-700 border-2 border-retro-border hover:border-green-600 px-4 py-3 rounded-xl font-bold shadow-sm transition flex items-center justify-center gap-2 uppercase tracking-wider text-xs disabled:opacity-40" disabled={!hasAllocations} onClick={() => generateTestDepartmentReport(allocations, testInfo, reportDept === 'ALL' ? null : reportDept)}>
                                        <i className="bi bi-file-earmark-word-fill text-lg"></i> .doc
                                    </button>
                                    <button className="flex-1 bg-retro-white hover:bg-red-50 text-retro-red border-2 border-retro-border hover:border-retro-red px-4 py-3 rounded-xl font-bold shadow-sm transition flex items-center justify-center gap-2 uppercase tracking-wider text-xs disabled:opacity-40" disabled={!hasAllocations} onClick={() => generateTestDepartmentPDF(allocations, testInfo, reportDept === 'ALL' ? null : reportDept)}>
                                        <i className="bi bi-file-earmark-pdf-fill text-lg"></i> .pdf
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Filter Bar */}
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark p-5 space-y-4">
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b-2 border-retro-dark/10 pb-3">
                            <div className="flex items-center gap-2">
                                <i className="bi bi-funnel-fill text-retro-blue text-lg"></i>
                                <h4 className="font-black text-retro-dark uppercase text-sm">Filter Faculty & Duties</h4>
                            </div>
                            <span className="text-xs font-bold text-retro-secondary">
                                Showing <span className="font-black text-retro-dark">{filteredTableFaculty.length}</span> of {tableFaculty.length} Faculty
                            </span>
                        </div>
                        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
                            <div className="flex flex-wrap gap-2 items-center">
                                <span className="text-[10px] font-black uppercase tracking-wider text-retro-secondary mr-1">Role Filter:</span>
                                {[{ key: 'ALL', label: 'All Roles' }, ...Object.entries(GROUP_LABELS).map(([key, label]) => ({ key, label }))].map(pill => {
                                    const isActive = desigFilter === pill.key;
                                    const count = pill.key === 'ALL' ? tableFaculty.length : tableFaculty.filter(f => getDesignationGroup(f.designation) === pill.key).length;
                                    return (
                                        <button
                                            key={pill.key}
                                            onClick={() => setDesigFilter(pill.key)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-all border-2 flex items-center gap-1.5 ${isActive
                                                ? 'bg-retro-blue text-white border-retro-dark shadow-sm scale-105'
                                                : 'bg-white text-retro-dark border-retro-dark/30 hover:border-retro-blue hover:bg-retro-cream/20'
                                                }`}
                                        >
                                            <span>{pill.label}</span>
                                            <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-black ${isActive ? 'bg-white text-retro-blue' : 'bg-retro-cream text-retro-dark'}`}>{count}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                                <select
                                    value={deptFilter}
                                    onChange={(e) => setDeptFilter(e.target.value)}
                                    className="w-full sm:w-auto px-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs uppercase outline-none focus:border-retro-blue cursor-pointer hover:border-retro-blue transition-colors"
                                >
                                    <option value="ALL">All Departments</option>
                                    {unlockedDepartments.map(d => <option key={d} value={d}>{d}</option>)}
                                </select>
                                <div className="relative w-full sm:w-48">
                                    <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                                    <input
                                        type="text"
                                        placeholder="Search name/initials..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full pl-8 pr-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs outline-none focus:border-retro-blue transition-colors"
                                    />
                                </div>
                                {(desigFilter !== 'ALL' || deptFilter !== 'ALL' || searchQuery !== '') && (
                                    <button
                                        onClick={() => { setDesigFilter('ALL'); setDeptFilter('ALL'); setSearchQuery(''); }}
                                        className="px-3 py-2 text-xs font-bold text-retro-red hover:bg-red-50 rounded-lg border-2 border-red-300 transition-colors uppercase shrink-0"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Table */}
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
                        <div className="overflow-x-auto max-h-[700px]">
                            <table className="w-full text-left border-collapse bg-retro-white">
                                <thead className="bg-retro-dark text-white sticky top-0 z-20 shadow-md">
                                    <tr>
                                        <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-retro-border/60 border-b border-retro-secondary">Faculty Member</th>
                                        <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-retro-border/60 border-b border-retro-secondary">Department</th>
                                        <th className="px-4 py-4 text-center text-[10px] font-black uppercase tracking-widest text-white bg-retro-blue border-b border-retro-blue w-24">Total</th>
                                        {dates.map(date => (
                                            <th key={date} colSpan={TEST_SLOTS.length} className="text-center px-2 py-2 border-l border-retro-secondary/50 bg-retro-secondary/20">
                                                <span className="text-[9px] uppercase tracking-wider text-retro-border">{new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                                            </th>
                                        ))}
                                    </tr>
                                    <tr>
                                        <th colSpan="3" className="bg-retro-dark h-1"></th>
                                        {dates.map(date => (
                                            <React.Fragment key={date}>
                                                {TEST_SLOTS.map((slot, i) => (
                                                    <th key={slot.key} title={slot.time} className={`px-1 py-1.5 text-[8px] text-center uppercase font-black bg-retro-dark ${i === 0 ? 'border-l border-retro-secondary/30' : ''} ${slot.half === 'am' ? 'text-retro-cream' : 'text-retro-blue'}`}>
                                                        S{i + 1}
                                                    </th>
                                                ))}
                                            </React.Fragment>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-retro-border/50">
                                    {filteredTableFaculty.map((prof, idx) => {
                                        const group = getDesignationGroup(prof.designation);
                                        const count = dutyCounts[prof._id] || 0;
                                        return (
                                            <tr key={prof._id} className={`hover:bg-retro-cream/30 transition-colors ${idx % 2 === 0 ? 'bg-retro-white' : 'bg-retro-cream/10'}`}>
                                                <td className="px-6 py-3.5 whitespace-nowrap">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${group === 'PROFESSOR'
                                                            ? 'bg-purple-100 border-purple-800 text-purple-900'
                                                            : group === 'ASSOCIATE'
                                                                ? 'bg-blue-100 border-blue-800 text-blue-900'
                                                                : 'bg-retro-white border-retro-border text-retro-secondary'
                                                            }`}>
                                                            {prof.name.charAt(0)}
                                                        </div>
                                                        <div>
                                                            <div className="font-bold text-retro-dark text-sm">{prof.name}</div>
                                                            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black border mt-0.5 uppercase tracking-wide ${group === 'PROFESSOR'
                                                                ? 'bg-purple-100 text-purple-800 border-purple-300'
                                                                : group === 'ASSOCIATE'
                                                                    ? 'bg-blue-100 text-blue-800 border-blue-300'
                                                                    : group === 'ASSISTANT'
                                                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                                                        : 'bg-retro-cream/80 text-retro-dark border-retro-dark/20'
                                                                }`}>
                                                                {prof.designation || 'Lecturer'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-3.5 whitespace-nowrap">
                                                    <span className="px-2 py-1 rounded-md text-[10px] font-bold bg-retro-white text-retro-secondary border-2 border-retro-border">
                                                        {prof.department}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 whitespace-nowrap text-center">
                                                    <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-black text-sm border-2 ${count > 0 ? 'bg-retro-blue text-white border-retro-dark shadow-sm' : 'text-retro-border bg-retro-white border-retro-border'}`}>
                                                        {count}
                                                    </span>
                                                </td>
                                                {dates.map(date => (
                                                    <React.Fragment key={date}>
                                                        {TEST_SLOTS.map((slot, i) => (
                                                            <td key={slot.key} className={`p-2 text-center bg-retro-white ${i === 0 ? 'border-l border-retro-border' : 'border-l border-retro-border/30'}`}>
                                                                {isAllocated(date, slot.key, prof._id) && (
                                                                    <div className={`w-6 h-6 mx-auto rounded-full flex items-center justify-center text-xs ${slot.half === 'am' ? 'text-retro-dark bg-retro-cream/50' : 'text-retro-blue bg-retro-blue/10'}`}>
                                                                        <i className="bi bi-check-lg font-bold"></i>
                                                                    </div>
                                                                )}
                                                            </td>
                                                        ))}
                                                    </React.Fragment>
                                                ))}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot className="sticky bottom-0 bg-retro-white font-bold z-20 shadow-[0_-4px_20px_rgba(0,0,0,0.1)] border-t-2 border-retro-dark">
                                    <tr className="bg-retro-cream/20">
                                        <td className="p-4 text-left font-black text-retro-secondary text-xs uppercase tracking-widest pl-6">Grand Totals</td>
                                        <td className="p-4"></td>
                                        <td className="p-4 text-center">
                                            <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-retro-dark text-white text-xs font-black border-2 border-retro-secondary">
                                                {Object.values(dutyCounts).reduce((s, c) => s + c, 0)}
                                            </span>
                                        </td>
                                        {dates.map(date => (
                                            <React.Fragment key={date}>
                                                {TEST_SLOTS.map((slot, i) => (
                                                    <td key={slot.key} className={`p-2 text-center ${i === 0 ? 'border-l border-retro-border' : ''}`}>
                                                        <span className={`text-xs font-black px-2 py-1 rounded-md border border-retro-dark/20 ${slot.half === 'am' ? 'text-retro-dark bg-retro-cream' : 'text-white bg-retro-blue'}`}>
                                                            {slotFilled(date, slot.key)}
                                                        </span>
                                                    </td>
                                                ))}
                                            </React.Fragment>
                                        ))}
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            <PasswordConfirmationModal
                isOpen={isConfirmModalOpen}
                onClose={() => setIsConfirmModalOpen(false)}
                onConfirm={handleConfirm}
                loading={saveLoading}
                title="Save & Publish"
                message="This will save the current test allocation. Please enter your password to confirm."
                confirmText="Save Allotment"
                confirmColor="bg-emerald-600"
                icon="bi-cloud-upload-fill"
            />

            <PasswordConfirmationModal
                isOpen={isResetModalOpen}
                onClose={() => setIsResetModalOpen(false)}
                onConfirm={handleReset}
                loading={saveLoading}
                title="Start Over"
                message="This clears the departments, roster, dates and allocation for this test. Please enter your password to confirm."
                confirmText="Clear Test"
                confirmColor="bg-retro-red"
                icon="bi-trash3-fill"
            />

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

export default TestAllotment;
