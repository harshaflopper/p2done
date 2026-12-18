import React, { useState, useEffect, useRef, useContext } from 'react';
import axios from 'axios';
import SearchSelect from './SearchSelect';
import ExamContext from '../context/ExamContext';
import { applySwap, applyReplace, findClashes, freeFacultyFor, countDuties, personKey, deptRuleIssues, requestIssues } from '../utils/sessionEditChecks';
import { deptRuleMap, requestMap } from '../utils/examUtils';

const AVAILABLE_ROOMS = [
    'GJCB101', 'GJCB102', 'GJCB105', 'GJCB106', 'GJCB107', 'GJCB201', 'GJCB202', 'GJCB205', 'GJCB207', 'GJCB208',
    'GJCB301', 'GJCB302', 'GJCB305', 'GJCB307', 'GJCB308', 'GJCB401', 'GJCB402', 'GJCB405', 'GJCB407', 'GJCB408',
    'CSL001', 'CSL002', 'CSL003', 'CSL101', 'CSL102', 'CSL103', 'CSL104', 'CSL105',
    'ISE301', 'ISE302', 'ISE303', 'ISE304', 'ISE305', 'ISE306',
    'E&C201A', 'E&C201B', 'E&C301A', 'E&C301B', 'E&C402', 'E&C403', 'E&C404', 'E&C405', 'E&C406', 'E&C407',
    'TEL101A', 'TEL101B',
    'MEL102', 'MEL103', 'MEL301', 'MEL302', 'MEL303', 'MEL306', 'MEL307',
    'CHL201', 'CHL202', 'CHL203', 'CHL204',
    'Reliever', 'Extra', 'Unassigned'
];

const NON_ROOMS = ['Reliever', 'Extra', 'Unassigned'];
const listKeyOf = (role) => (role === 'Deputy' ? 'deputies' : 'invigilators');
const sessionLabel = (s) => (s === 'morning' ? 'AM' : 'PM');
const formatDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
// Two duty slots hold the same thing when the person and the room match
const sameSlot = (a, b) => !!a && !!b && personKey(a) === personKey(b) && (a.room || '') === (b.room || '');

const EditSessionModal = ({ isOpen, onClose, date, session, sessionData, onSave }) => {
    const { selectedExam } = useContext(ExamContext); // its leave list limits Replace
    const [localData, setLocalData] = useState(null);
    const [selectedPerson, setSelectedPerson] = useState(null); // { person, role, date, session, index }
    const [targetDate, setTargetDate] = useState('');
    const [targetSession, setTargetSession] = useState('morning');
    const [targetPerson, setTargetPerson] = useState(null); // { person, role, date, session, index }
    const [isSwapMode, setIsSwapMode] = useState(false);
    const [editMode, setEditMode] = useState('swap'); // 'swap' with someone on duty, or 'replace' with a free faculty member
    const [replaceFacultyId, setReplaceFacultyId] = useState('');
    const [allFaculty, setAllFaculty] = useState([]);
    const [isSaving, setIsSaving] = useState(false);
    const [toast, setToast] = useState(null);
    // Unsaved edits: [{ id, text, edits: [{ date, session, listKey, index, before, after }] }]
    const [changes, setChanges] = useState([]);
    const [confirmDiscard, setConfirmDiscard] = useState(false);
    const drawerRef = useRef(null);

    // Faculty directory, used to offer free faculty for Replace
    useEffect(() => {
        if (!isOpen) return;
        axios.get('/api/faculty')
            .then(res => setAllFaculty(res.data))
            .catch(err => console.error('Error loading faculty for replace:', err));
    }, [isOpen]);

    useEffect(() => {
        if (sessionData && date && session) {
            setLocalData(JSON.parse(JSON.stringify(sessionData)));
            setTargetDate(date);
            setTargetSession(session);
            setSelectedPerson(null);
            setTargetPerson(null);
            setIsSwapMode(false);
            setToast(null);
            setChanges([]);
            setConfirmDiscard(false);
        }
    }, [sessionData, date, session, isOpen]);

    // Bring the Reassign panel into view when it opens for a row further down
    useEffect(() => {
        if (isSwapMode) drawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, [isSwapMode, selectedPerson]);

    if (!isOpen || !localData || !localData[date] || !localData[date][session]) {
        return null;
    }

    const currentSessionData = localData[date][session];
    const availableDates = Object.keys(localData).sort();

    // Applies a change and records which slots it touched, so it can be listed and undone
    const recordChange = (newData, text, slots) => {
        const edits = slots.map(slot => ({
            ...slot,
            before: localData[slot.date][slot.session][slot.listKey][slot.index],
            after: newData[slot.date][slot.session][slot.listKey][slot.index]
        }));
        setLocalData(newData);
        setChanges(prev => [...prev, { id: Date.now() + Math.random(), text, edits }]);
        setToast(null);
    };

    // A change can be undone while its slots still hold what it put there
    const canUndo = (change) => change.edits.every(e => sameSlot(localData[e.date][e.session][e.listKey][e.index], e.after));

    const undoChange = (change) => {
        if (!canUndo(change)) return;
        const updated = JSON.parse(JSON.stringify(localData));
        change.edits.forEach(e => {
            updated[e.date][e.session][e.listKey][e.index] = e.before;
        });
        setLocalData(updated);
        setChanges(prev => prev.filter(c => c.id !== change.id));
    };

    // Closing with unsaved edits asks first instead of silently dropping them
    const requestClose = () => {
        if (changes.length > 0) setConfirmDiscard(true);
        else onClose();
    };

    // Rows that differ from what was loaded are highlighted
    const isChangedRow = (listKey, index) => {
        const original = sessionData?.[date]?.[session]?.[listKey]?.[index];
        return !sameSlot(original, currentSessionData[listKey][index]);
    };

    // Start Swap Flow for a source person
    const handleStartSwap = (person, role, index) => {
        setSelectedPerson({ person, role, date, session, index });
        setTargetDate(date);
        setTargetSession(session);
        setTargetPerson(null);
        setEditMode('swap');
        setReplaceFacultyId('');
        setIsSwapMode(true);
    };

    // Candidate target list filtered by role (Deputy vs Invigilator)
    const getTargetCandidates = () => {
        if (!selectedPerson || !targetDate || !targetSession) return [];
        const targetObj = localData[targetDate]?.[targetSession];
        if (!targetObj) return [];

        const listKey = selectedPerson.role === 'Deputy' ? 'deputies' : 'invigilators';
        const candidates = (targetObj[listKey] || []).map((p, idx) => ({
            person: p,
            role: selectedPerson.role,
            date: targetDate,
            session: targetSession,
            index: idx
        }));

        // Filter out the exact same person if same date & session
        if (targetDate === selectedPerson.date && targetSession === selectedPerson.session) {
            return candidates.filter(c => c.index !== selectedPerson.index);
        }
        return candidates;
    };

    // Execute Swap in local state (each slot keeps its room and serial number)
    const handleConfirmSwap = () => {
        if (!selectedPerson || !targetPerson) return;
        recordChange(
            applySwap(localData, selectedPerson, targetPerson),
            `${selectedPerson.person.name} (${formatDate(selectedPerson.date)} ${sessionLabel(selectedPerson.session)}) swapped with ${targetPerson.person.name} (${formatDate(targetPerson.date)} ${sessionLabel(targetPerson.session)})`,
            [selectedPerson, targetPerson].map(p => ({ date: p.date, session: p.session, listKey: listKeyOf(p.role), index: p.index }))
        );
        setIsSwapMode(false);
        setSelectedPerson(null);
        setTargetPerson(null);
    };

    // Free faculty who can take the selected slot, and the chosen replacement
    const freeCandidates = isSwapMode && selectedPerson && editMode === 'replace'
        ? freeFacultyFor(localData, allFaculty, selectedPerson.date, selectedPerson.session, selectedPerson.role, selectedExam?.leaves, deptRuleMap(selectedExam), selectedPerson.person, requestMap(selectedExam))
        : [];
    const replaceCandidate = freeCandidates.find(c => c.faculty._id === replaceFacultyId) || null;

    // Put the chosen free faculty member into the selected slot
    const handleConfirmReplace = () => {
        if (!selectedPerson || !replaceCandidate) return;
        recordChange(
            applyReplace(localData, selectedPerson, replaceCandidate.faculty),
            `${selectedPerson.person.name} replaced by ${replaceCandidate.faculty.name} (${formatDate(selectedPerson.date)} ${sessionLabel(selectedPerson.session)})`,
            [{ date: selectedPerson.date, session: selectedPerson.session, listKey: listKeyOf(selectedPerson.role), index: selectedPerson.index }]
        );
        setIsSwapMode(false);
        setSelectedPerson(null);
        setReplaceFacultyId('');
    };

    // Clash checks on the pending swap / replace: only issues the change itself would create
    const newIssues = (after, people, dates) => {
        const before = findClashes(localData, people, dates).map(i => i.text);
        return findClashes(after, people, dates).filter(i => !before.includes(i.text));
    };
    // A swap must not break the exam's department rules (rule breaks already there are not blamed on it)
    const examDeptRules = deptRuleMap(selectedExam);
    const examRequests = requestMap(selectedExam);
    const ruleIssues = (data, sessions) => [...deptRuleIssues(data, examDeptRules, sessions), ...requestIssues(data, examRequests, sessions)];
    const newRuleIssues = (after, sessions) => {
        const before = ruleIssues(localData, sessions).map(i => i.text);
        return ruleIssues(after, sessions).filter(i => !before.includes(i.text));
    };
    const swapIssues = selectedPerson && targetPerson
        ? (() => {
            const after = applySwap(localData, selectedPerson, targetPerson);
            return [
                ...newIssues(after, [selectedPerson.person, targetPerson.person], [selectedPerson.date, targetPerson.date]),
                ...newRuleIssues(after, [selectedPerson, targetPerson].map(p => ({ date: p.date, session: p.session })))
            ];
        })()
        : [];
    const replaceIssues = selectedPerson && replaceCandidate
        ? newIssues(applyReplace(localData, selectedPerson, replaceCandidate.faculty), [replaceCandidate.faculty], [selectedPerson.date])
        : [];
    const dutyCounts = countDuties(localData);

    const IssueList = ({ issues }) => issues.length === 0 ? null : (
        <ul className="space-y-1">
            {issues.map(issue => (
                <li key={issue.text} className={`text-xs font-bold flex items-start gap-2 ${issue.level === 'error' ? 'text-red-700' : 'text-amber-700'}`}>
                    <i className={`bi ${issue.level === 'error' ? 'bi-x-octagon-fill' : 'bi-exclamation-triangle-fill'} mt-0.5`}></i>
                    <span>{issue.level === 'error' ? 'Not allowed: ' : 'Check: '}{issue.text}</span>
                </li>
            ))}
        </ul>
    );

    // Check for duplicate rooms among invigilators in any session
    const checkDuplicateRooms = (data) => {
        const duplicates = [];
        if (!data) return duplicates;

        Object.keys(data).forEach(d => {
            Object.keys(data[d] || {}).forEach(s => {
                const invs = data[d][s]?.invigilators || [];
                const roomMap = {};

                invs.forEach(inv => {
                    const room = inv.room ? inv.room.trim() : '';
                    if (room && room !== 'Reliever' && room !== 'Extra' && room !== 'Unassigned') {
                        if (!roomMap[room]) {
                            roomMap[room] = [];
                        }
                        roomMap[room].push(inv.name || `Invigilator #${inv.slNo || ''}`);
                    }
                });

                Object.keys(roomMap).forEach(room => {
                    if (roomMap[room].length > 1) {
                        duplicates.push({
                            date: d,
                            session: s,
                            room: room,
                            invigilators: roomMap[room]
                        });
                    }
                });
            });
        });

        return duplicates;
    };

    // Save changes to database
    const handleSave = async () => {
        const duplicates = checkDuplicateRooms(localData);
        if (duplicates.length > 0) {
            const firstDup = duplicates[0];
            setToast({
                title: 'NOT ALLOWED!',
                message: `Room "${firstDup.room}" is assigned to multiple invigilators (${firstDup.invigilators.join(' & ')}) in ${firstDup.date} (${firstDup.session.toUpperCase()}). Please assign unique rooms before saving.`
            });
            return;
        }

        setIsSaving(true);
        try {
            await onSave(localData);
            onClose();
        } catch (err) {
            console.error('Error saving edited session:', err);
        } finally {
            setIsSaving(false);
        }
    };

    // Pre-calculate room counts for current session to detect duplicates live
    const invigilatorRoomCounts = {};
    if (currentSessionData && currentSessionData.invigilators) {
        currentSessionData.invigilators.forEach(inv => {
            const r = inv.room ? inv.room.trim() : '';
            if (r && r !== 'Reliever' && r !== 'Extra' && r !== 'Unassigned') {
                invigilatorRoomCounts[r] = (invigilatorRoomCounts[r] || 0) + 1;
            }
        });
    }

    // Session summary
    const invigilators = currentSessionData.invigilators || [];
    const roomOf = (inv) => (inv.room ? inv.room.trim() : '');
    const summary = {
        deputies: (currentSessionData.deputies || []).length,
        rooms: invigilators.filter(inv => roomOf(inv) && !NON_ROOMS.includes(roomOf(inv))).length,
        relievers: invigilators.filter(inv => roomOf(inv) === 'Reliever').length,
        extra: invigilators.filter(inv => roomOf(inv) === 'Extra').length,
        unassigned: invigilators.filter(inv => !roomOf(inv) || roomOf(inv) === 'Unassigned').length,
        duplicates: Object.values(invigilatorRoomCounts).filter(n => n > 1).length
    };

    // People who also work the other session today get a tag in the tables
    const otherSession = session === 'morning' ? 'afternoon' : 'morning';
    const otherSessionKeys = new Set([
        ...(localData[date]?.[otherSession]?.deputies || []),
        ...(localData[date]?.[otherSession]?.invigilators || [])
    ].map(personKey));

    const rowClass = (listKey, index) => {
        if (isSwapMode && selectedPerson && selectedPerson.index === index && listKeyOf(selectedPerson.role) === listKey) {
            return 'bg-retro-blue/10 ring-2 ring-inset ring-retro-blue';
        }
        if (isChangedRow(listKey, index)) return 'bg-amber-50 hover:bg-amber-100/60';
        return 'hover:bg-retro-cream/20';
    };

    const DutiesCell = ({ person }) => (
        <td className="px-4 py-3">
            <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-md bg-retro-cream border border-retro-dark/20 text-[10px] font-black text-retro-dark">
                    {dutyCounts[personKey(person)] || 0}
                </span>
                {otherSessionKeys.has(personKey(person)) && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[9px] font-black text-amber-800 uppercase">
                        has same-day {sessionLabel(otherSession)}
                    </span>
                )}
            </div>
        </td>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-retro-dark/80 backdrop-blur-sm transition-opacity animate-in fade-in duration-200">
            <div className="relative bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh]">
                
                {/* Modal Header */}
                <div className="px-8 py-5 border-b-2 border-retro-dark bg-retro-blue text-white flex justify-between items-center">
                    <div>
                        <h3 className="text-xl font-black uppercase tracking-tight">Edit Session Allotment</h3>
                        <p className="text-xs font-bold text-white/80 uppercase tracking-widest mt-0.5">
                            {formatDate(date)} &bull; <span className="underline">{session === 'morning' ? 'Morning' : 'Afternoon'}</span> Session
                        </p>
                    </div>
                    <button
                        onClick={requestClose}
                        className="text-white/80 hover:text-white transition-colors w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/20"
                    >
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 overflow-y-auto flex-1 bg-retro-white space-y-6">

                    {/* UI Notification Toast Pop-up Banner */}
                    {toast && (
                        <div className="bg-red-600 text-white p-4 rounded-xl shadow-paper border-2 border-retro-dark flex items-start justify-between gap-3 animate-in slide-in-from-top-3 duration-300">
                            <div className="flex items-start gap-3">
                                <i className="bi bi-exclamation-octagon-fill text-2xl text-white shrink-0 mt-0.5"></i>
                                <div>
                                    <h5 className="font-black text-sm uppercase tracking-wide">{toast.title}</h5>
                                    <p className="text-xs font-bold text-white/95 mt-0.5 leading-relaxed">{toast.message}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setToast(null)}
                                className="text-white/80 hover:text-white hover:bg-white/20 rounded-lg p-1 transition-colors shrink-0"
                                title="Dismiss Notification"
                            >
                                <i className="bi bi-x-lg text-sm"></i>
                            </button>
                        </div>
                    )}

                    {/* Session summary */}
                    <div className="flex flex-wrap gap-2">
                        {[
                            { label: 'Deputies', value: summary.deputies, tone: 'border-purple-300 bg-purple-50 text-purple-800' },
                            { label: 'Rooms', value: summary.rooms, tone: 'border-retro-blue/40 bg-retro-blue/10 text-retro-dark' },
                            { label: 'Relievers', value: summary.relievers, tone: 'border-retro-dark/20 bg-white text-retro-dark' },
                            { label: 'Extra', value: summary.extra, tone: 'border-retro-dark/20 bg-white text-retro-dark' },
                            { label: 'No Room', value: summary.unassigned, tone: summary.unassigned > 0 ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-retro-dark/20 bg-white text-retro-dark' },
                            { label: 'Duplicate Rooms', value: summary.duplicates, tone: summary.duplicates > 0 ? 'border-red-400 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-800' }
                        ].map(item => (
                            <div key={item.label} className={`px-3 py-1.5 rounded-lg border-2 flex items-center gap-2 ${item.tone}`}>
                                <span className="text-sm font-black">{item.value}</span>
                                <span className="text-[10px] font-black uppercase tracking-wider">{item.label}</span>
                            </div>
                        ))}
                    </div>

                    {/* Unsaved changes with undo */}
                    {changes.length > 0 && (
                        <div className="border-2 border-amber-400 bg-amber-50 rounded-xl p-4 space-y-2">
                            <div className="flex items-center gap-2 text-amber-900">
                                <i className="bi bi-pencil-square"></i>
                                <h5 className="font-black text-xs uppercase tracking-wider">
                                    {changes.length} unsaved change{changes.length === 1 ? '' : 's'}
                                </h5>
                            </div>
                            <ul className="space-y-1.5">
                                {changes.map(change => {
                                    const undoable = canUndo(change);
                                    return (
                                        <li key={change.id} className="flex items-center justify-between gap-3 bg-white rounded-lg border border-amber-200 px-3 py-2">
                                            <span className="text-xs font-bold text-retro-dark">{change.text}</span>
                                            <button
                                                onClick={() => undoChange(change)}
                                                disabled={!undoable}
                                                title={undoable ? 'Undo this change' : 'This slot was changed again later; undo the later change first'}
                                                className="shrink-0 px-2.5 py-1 rounded-md border-2 border-retro-dark/20 text-[10px] font-black uppercase tracking-wider text-retro-dark hover:border-retro-dark hover:bg-retro-cream/40 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                                            >
                                                <i className="bi bi-arrow-counterclockwise"></i> Undo
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}

                    {/* Swap Interface Drawer if Swap Mode is active */}
                    {isSwapMode && selectedPerson && (
                        <div ref={drawerRef} className="scroll-mt-4 bg-retro-cream/40 border-2 border-retro-dark rounded-xl p-5 shadow-sm space-y-4 animate-in slide-in-from-top-2 duration-300">
                            <div className="flex justify-between items-center border-b-2 border-retro-dark/10 pb-3">
                                <div className="flex items-center gap-2">
                                    <i className="bi bi-arrow-left-right text-retro-blue text-lg"></i>
                                    <h4 className="font-black text-retro-dark uppercase text-sm">
                                        Reassign Duty for <span className="text-retro-blue">{selectedPerson.person.name}</span> ({selectedPerson.role})
                                    </h4>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="flex bg-white rounded-lg border-2 border-retro-dark overflow-hidden">
                                        {[
                                            { key: 'swap', label: 'Swap with on-duty', icon: 'bi-arrow-left-right' },
                                            { key: 'replace', label: 'Replace with free faculty', icon: 'bi-person-plus-fill' }
                                        ].map(mode => (
                                            <button
                                                key={mode.key}
                                                onClick={() => {
                                                    setEditMode(mode.key);
                                                    setTargetPerson(null);
                                                    setReplaceFacultyId('');
                                                }}
                                                className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors ${editMode === mode.key ? 'bg-retro-blue text-white' : 'text-retro-dark hover:bg-retro-cream/40'}`}
                                            >
                                                <i className={`bi ${mode.icon}`}></i>
                                                {mode.label}
                                            </button>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => setIsSwapMode(false)}
                                        className="text-xs font-bold text-retro-secondary hover:text-retro-red uppercase"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>

                            {editMode === 'swap' ? (<>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                                <div>
                                    <label className="block text-[10px] font-black text-retro-dark uppercase tracking-wider mb-1">Target Date</label>
                                    <select
                                        value={targetDate}
                                        onChange={(e) => {
                                            setTargetDate(e.target.value);
                                            setTargetPerson(null);
                                        }}
                                        className="w-full px-3 py-2 rounded-lg border-2 border-retro-dark bg-white font-bold text-xs uppercase"
                                    >
                                        {availableDates.map(d => (
                                            <option key={d} value={d}>{d}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[10px] font-black text-retro-dark uppercase tracking-wider mb-1">Target Session</label>
                                    <select
                                        value={targetSession}
                                        onChange={(e) => {
                                            setTargetSession(e.target.value);
                                            setTargetPerson(null);
                                        }}
                                        className="w-full px-3 py-2 rounded-lg border-2 border-retro-dark bg-white font-bold text-xs uppercase"
                                    >
                                        <option value="morning">Morning (AM)</option>
                                        <option value="afternoon">Afternoon (PM)</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[10px] font-black text-retro-dark uppercase tracking-wider mb-1">
                                        Select {selectedPerson.role === 'Deputy' ? 'Deputy Superintendent' : 'Invigilator'} to Swap
                                    </label>
                                    <SearchSelect
                                        options={getTargetCandidates().map(c => ({
                                            value: c.index,
                                            label: `${c.person.name} (${c.person.initials || 'N/A'})`,
                                            detail: `${c.person.room || 'Unassigned'} · ${dutyCounts[personKey(c.person)] || 0} duties`,
                                            keywords: `${c.person.department || c.person.dept || ''} ${c.person.room || ''}`
                                        }))}
                                        value={targetPerson ? targetPerson.index : ''}
                                        onChange={(idx) => {
                                            const found = getTargetCandidates().find(c => c.index === idx);
                                            setTargetPerson(found || null);
                                        }}
                                        placeholder="-- Choose Faculty to Swap With --"
                                        searchPlaceholder="Search name, initials, dept or room..."
                                        buttonClassName="px-3 py-2 rounded-lg border-2 border-retro-dark font-bold text-xs uppercase"
                                    />
                                </div>
                            </div>

                            {/* Swap Preview */}
                            {targetPerson && (
                                <div className="bg-white p-4 rounded-lg border-2 border-retro-blue flex items-center justify-between gap-4">
                                    <div className="flex-1 text-center">
                                        <span className="text-[10px] font-black text-retro-secondary uppercase block">Source Duty ({selectedPerson.date} {selectedPerson.session.toUpperCase()})</span>
                                        <span className="font-black text-retro-dark text-sm">{selectedPerson.person.name}</span>
                                        <span className="text-xs font-mono block text-retro-blue">Room: {selectedPerson.person.room || 'Unassigned'}</span>
                                    </div>
                                    <i className="bi bi-arrow-left-right text-2xl text-retro-blue"></i>
                                    <div className="flex-1 text-center">
                                        <span className="text-[10px] font-black text-retro-secondary uppercase block">Target Duty ({targetPerson.date} {targetPerson.session.toUpperCase()})</span>
                                        <span className="font-black text-retro-dark text-sm">{targetPerson.person.name}</span>
                                        <span className="text-xs font-mono block text-retro-blue">Room: {targetPerson.person.room || 'Unassigned'}</span>
                                    </div>
                                    <button
                                        onClick={handleConfirmSwap}
                                        disabled={swapIssues.some(i => i.level === 'error')}
                                        className="px-5 py-2.5 bg-retro-blue text-white rounded-lg font-black text-xs uppercase border-2 border-retro-dark shadow-sm hover:bg-blue-600 transition-all shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                        Confirm Swap
                                    </button>
                                </div>
                            )}
                            {targetPerson && <IssueList issues={swapIssues} />}
                            </>) : (
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-[10px] font-black text-retro-dark uppercase tracking-wider mb-1">
                                            Free {selectedPerson.role === 'Deputy' ? 'Professors' : 'Faculty'} for {selectedPerson.date} {selectedPerson.session.toUpperCase()} ({freeCandidates.length})
                                        </label>
                                        <SearchSelect
                                            options={freeCandidates.map(c => ({
                                                value: c.faculty._id,
                                                label: `${c.faculty.name} (${c.faculty.initials || 'N/A'})`,
                                                detail: `${c.duties} duties${c.busyOtherSession ? ` · has same-day ${selectedPerson.session === 'morning' ? 'PM' : 'AM'}` : ''}`,
                                                keywords: `${c.faculty.department || ''} ${c.faculty.designation || ''}`
                                            }))}
                                            value={replaceFacultyId}
                                            onChange={setReplaceFacultyId}
                                            placeholder={allFaculty.length === 0 ? 'Loading faculty...' : '-- Choose a free faculty member --'}
                                            searchPlaceholder="Search name, initials or dept..."
                                            emptyText="No free faculty match"
                                            buttonClassName="px-3 py-2 rounded-lg border-2 border-retro-dark font-bold text-xs uppercase"
                                        />
                                        <p className="text-[10px] font-bold text-retro-secondary mt-1">
                                            Only active faculty not already on duty in this session. Those free all day and with fewest duties are listed first.
                                        </p>
                                    </div>

                                    {replaceCandidate && (
                                        <div className="bg-white p-4 rounded-lg border-2 border-retro-blue flex items-center justify-between gap-4">
                                            <div className="flex-1 text-center">
                                                <span className="text-[10px] font-black text-retro-secondary uppercase block">Removed from duty</span>
                                                <span className="font-black text-retro-dark text-sm">{selectedPerson.person.name}</span>
                                                <span className="text-xs font-mono block text-retro-blue">Room: {selectedPerson.person.room || 'Unassigned'}</span>
                                            </div>
                                            <i className="bi bi-arrow-right text-2xl text-retro-blue"></i>
                                            <div className="flex-1 text-center">
                                                <span className="text-[10px] font-black text-retro-secondary uppercase block">Takes the duty</span>
                                                <span className="font-black text-retro-dark text-sm">{replaceCandidate.faculty.name}</span>
                                                <span className="text-xs font-mono block text-retro-blue">{replaceCandidate.faculty.department}</span>
                                            </div>
                                            <button
                                                onClick={handleConfirmReplace}
                                                disabled={replaceIssues.some(i => i.level === 'error')}
                                                className="px-5 py-2.5 bg-retro-blue text-white rounded-lg font-black text-xs uppercase border-2 border-retro-dark shadow-sm hover:bg-blue-600 transition-all shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                                            >
                                                Confirm Replace
                                            </button>
                                        </div>
                                    )}
                                    {replaceCandidate && <IssueList issues={replaceIssues} />}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Deputy Chiefs Table */}
                    <div>
                        <div className="flex justify-between items-center mb-3">
                            <h4 className="font-black text-retro-dark text-sm uppercase tracking-wide flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
                                Deputy Superintendents
                            </h4>
                            <span className="text-xs font-bold text-retro-secondary">
                                {currentSessionData.deputies ? currentSessionData.deputies.length : 0} Allocated
                            </span>
                        </div>
                        <div className="overflow-x-auto rounded-xl border-2 border-retro-dark shadow-sm">
                            <table className="w-full text-left border-collapse bg-white">
                                <thead className="bg-retro-cream text-retro-dark">
                                    <tr className="text-[10px] font-black uppercase tracking-wider border-b-2 border-retro-dark">
                                        <th className="px-4 py-3">Sl No</th>
                                        <th className="px-4 py-3">Name</th>
                                        <th className="px-4 py-3">Initials</th>
                                        <th className="px-4 py-3">Department</th>
                                        <th className="px-4 py-3">Duties</th>
                                        <th className="px-4 py-3 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-retro-dark/10">
                                    {(!currentSessionData.deputies || currentSessionData.deputies.length === 0) ? (
                                        <tr>
                                            <td colSpan="6" className="px-4 py-4 text-center text-xs font-bold text-retro-secondary">
                                                No Deputy Superintendents assigned for this session.
                                            </td>
                                        </tr>
                                    ) : (
                                        currentSessionData.deputies.map((dep, idx) => (
                                            <tr key={idx} className={`transition-colors ${rowClass('deputies', idx)}`}>
                                                <td className="px-4 py-3 text-xs font-bold text-retro-dark">{idx + 1}</td>
                                                <td className="px-4 py-3 text-xs font-bold text-retro-dark">{dep.name}</td>
                                                <td className="px-4 py-3 text-xs font-mono font-bold text-retro-secondary">{dep.initials || '-'}</td>
                                                <td className="px-4 py-3 text-xs font-bold text-retro-secondary">{dep.department || dep.dept || '-'}</td>
                                                <DutiesCell person={dep} />
                                                <td className="px-4 py-3 text-right">
                                                    <button
                                                        onClick={() => handleStartSwap(dep, 'Deputy', idx)}
                                                        className="px-3 py-1.5 bg-purple-100 hover:bg-purple-200 text-purple-800 rounded text-[10px] font-black uppercase tracking-wider border border-purple-300 transition-colors"
                                                    >
                                                        Reassign / Swap
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Invigilators Table */}
                    <div>
                        <div className="flex justify-between items-center mb-3">
                            <h4 className="font-black text-retro-dark text-sm uppercase tracking-wide flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-retro-blue"></span>
                                Invigilators
                            </h4>
                            <span className="text-xs font-bold text-retro-secondary">
                                {currentSessionData.invigilators ? currentSessionData.invigilators.length : 0} Allocated
                            </span>
                        </div>
                        <div className="overflow-x-auto rounded-xl border-2 border-retro-dark shadow-sm">
                            <table className="w-full text-left border-collapse bg-white">
                                <thead className="bg-retro-cream text-retro-dark">
                                    <tr className="text-[10px] font-black uppercase tracking-wider border-b-2 border-retro-dark">
                                        <th className="px-4 py-3">Sl No</th>
                                        <th className="px-4 py-3">Name</th>
                                        <th className="px-4 py-3">Initials</th>
                                        <th className="px-4 py-3">Department</th>
                                        <th className="px-4 py-3">Duties</th>
                                        <th className="px-4 py-3">Room / Duty</th>
                                        <th className="px-4 py-3 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-retro-dark/10">
                                    {(!currentSessionData.invigilators || currentSessionData.invigilators.length === 0) ? (
                                        <tr>
                                            <td colSpan="7" className="px-4 py-4 text-center text-xs font-bold text-retro-secondary">
                                                No Invigilators assigned for this session.
                                            </td>
                                        </tr>
                                    ) : (
                                        currentSessionData.invigilators.map((inv, idx) => {
                                            const roomVal = inv.room ? inv.room.trim() : '';
                                            const isDup = roomVal && roomVal !== 'Reliever' && roomVal !== 'Extra' && roomVal !== 'Unassigned' && invigilatorRoomCounts[roomVal] > 1;
                                            
                                            return (
                                                <tr key={idx} className={`transition-colors ${isDup ? 'bg-red-50/70 hover:bg-red-100/50' : rowClass('invigilators', idx)}`}>
                                                    <td className="px-4 py-3 text-xs font-bold text-retro-dark">{inv.slNo || idx + 1}</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-retro-dark">{inv.name}</td>
                                                    <td className="px-4 py-3 text-xs font-mono font-bold text-retro-secondary">{inv.initials || '-'}</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-retro-secondary">{inv.dept || inv.department || '-'}</td>
                                                    <DutiesCell person={inv} />
                                                    <td className="px-4 py-3">
                                                        <SearchSelect
                                                            options={[...AVAILABLE_ROOMS, ...(inv.room && !AVAILABLE_ROOMS.includes(inv.room) ? [inv.room] : [])].map(r => ({
                                                                value: r,
                                                                label: r,
                                                                detail: invigilatorRoomCounts[r] ? 'in use' : ''
                                                            }))}
                                                            value={inv.room || ''}
                                                            onChange={(room) => {
                                                                if (room === (inv.room || '')) return;
                                                                const updated = JSON.parse(JSON.stringify(localData));
                                                                updated[date][session].invigilators[idx].room = room;
                                                                recordChange(
                                                                    updated,
                                                                    `Room for ${inv.name}: ${inv.room || 'none'} to ${room}`,
                                                                    [{ date, session, listKey: 'invigilators', index: idx }]
                                                                );
                                                            }}
                                                            placeholder="-- Choose Room --"
                                                            searchPlaceholder="Search room..."
                                                            className="w-36"
                                                            buttonClassName={`px-2 py-1 border-2 rounded font-mono text-xs font-bold transition-colors ${
                                                                isDup
                                                                    ? 'border-red-500 text-red-900 bg-red-50'
                                                                    : 'border-retro-dark/30 hover:border-retro-blue'
                                                            }`}
                                                        />
                                                        {isDup && (
                                                            <span className="text-[10px] font-bold text-red-600 flex items-center gap-1 mt-0.5">
                                                                <i className="bi bi-exclamation-triangle-fill"></i> Duplicate Room
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <button
                                                            onClick={() => handleStartSwap(inv, 'Invigilator', idx)}
                                                            className="px-3 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-800 rounded text-[10px] font-black uppercase tracking-wider border border-blue-300 transition-colors"
                                                        >
                                                            Reassign / Swap
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Modal Footer */}
                <div className="px-8 py-4 bg-retro-cream/40 border-t-2 border-retro-dark flex items-center justify-end gap-4">
                    <span className="mr-auto text-[10px] font-black uppercase tracking-widest text-retro-secondary">
                        {changes.length === 0 ? 'No unsaved changes' : `${changes.length} unsaved change${changes.length === 1 ? '' : 's'}`}
                    </span>
                    <button
                        onClick={requestClose}
                        disabled={isSaving}
                        className="px-6 py-2.5 rounded-lg font-bold text-retro-secondary hover:text-retro-dark hover:bg-retro-dark/5 transition uppercase tracking-wider text-xs"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={isSaving || changes.length === 0}
                        className="px-8 py-2.5 rounded-lg font-black text-white bg-emerald-600 hover:bg-emerald-500 shadow-paper hover:translate-y-[-2px] active:translate-y-[0px] transition-all border-2 border-retro-dark uppercase tracking-wider text-xs flex items-center gap-2 disabled:opacity-50"
                    >
                        {isSaving ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                Saving Changes...
                            </>
                        ) : (
                            <>
                                <i className="bi bi-cloud-arrow-up-fill text-base"></i>
                                Save & Publish Edits
                            </>
                        )}
                    </button>
                </div>

                {/* Discard confirmation */}
                {confirmDiscard && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center p-6 bg-retro-dark/50 backdrop-blur-sm">
                        <div className="bg-retro-white w-full max-w-sm rounded-xl border-4 border-retro-dark shadow-paper p-6 text-center">
                            <div className="w-14 h-14 rounded-full mx-auto mb-3 flex items-center justify-center border-2 border-retro-dark bg-amber-100 text-amber-700">
                                <i className="bi bi-exclamation-triangle-fill text-2xl"></i>
                            </div>
                            <h4 className="text-lg font-black uppercase tracking-tight text-retro-dark">Discard Changes?</h4>
                            <p className="text-xs font-bold text-retro-secondary mt-1 mb-5">
                                You have {changes.length} unsaved change{changes.length === 1 ? '' : 's'}. Closing now will lose {changes.length === 1 ? 'it' : 'them'}.
                            </p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setConfirmDiscard(false)}
                                    className="flex-1 px-4 py-2.5 rounded-lg border-2 border-retro-dark bg-white font-black text-xs uppercase tracking-wider text-retro-dark hover:bg-retro-cream/40"
                                >
                                    Keep Editing
                                </button>
                                <button
                                    onClick={() => {
                                        setConfirmDiscard(false);
                                        onClose();
                                    }}
                                    className="flex-1 px-4 py-2.5 rounded-lg border-2 border-retro-dark bg-retro-red text-white font-black text-xs uppercase tracking-wider hover:bg-red-600"
                                >
                                    Discard
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default EditSessionModal;
