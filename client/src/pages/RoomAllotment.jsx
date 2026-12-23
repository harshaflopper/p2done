import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { parseSessionData } from '../utils/documentParser';
import { generateRoomReport, generateDepartmentReport, generateRoomPDF, generateDepartmentPDF, DEFAULT_REPORT_TITLE } from '../utils/exportUtils';
import { performAllocation, needsRooms, refillRooms, changeRooms, roomPool } from '../utils/roomAssignment';
import EditSessionModal from '../components/EditSessionModal';
import RoomListModal from '../components/RoomListModal';
import DayRoomsModal from '../components/DayRoomsModal';
import SMSNotificationModal from '../components/SMSNotificationModal';
import ExamPageHeader from '../components/ExamPageHeader';
import ExamContext from '../context/ExamContext';

const RoomAllotmentPage = () => {
    const { selectedExam, isReadOnly, setReportTitle, setRoomList } = useContext(ExamContext);
    // Allotments are loaded from and saved to the selected exam
    const examParams = selectedExam ? { params: { examId: selectedExam._id } } : {};
    const [sessionData, setSessionData] = useState({});
    const [status, setStatus] = useState('');
    const [isManualMode, setIsManualMode] = useState(false); // Track if user is manually editing
    const [editingSession, setEditingSession] = useState(null); // { date, session }
    const [isSMSModalOpen, setIsSMSModalOpen] = useState(false);
    const [roomListOpen, setRoomListOpen] = useState(false);
    const [roomsDate, setRoomsDate] = useState(null); // the date whose rooms are being changed

    // Change only the room names of saved sessions. `change(date, session, info)` returns the session with its
    // new rooms, null when they do not fit, or undefined to leave it. It works on the latest saved list, so
    // edits made in another tab are kept.
    const saveRooms = async (change) => {
        const { data: latest } = await axios.get('/api/allocations', examParams);
        const changed = {};
        for (const date of Object.keys(latest)) {
            for (const session of Object.keys(latest[date])) {
                const next = change(date, session, latest[date][session]);
                if (next === undefined) continue;
                if (next === null) throw new Error(`The rooms do not match the ${date} ${session} list any more. Close this window, refresh the page and try again.`);
                (changed[date] = changed[date] || {})[session] = next;
            }
        }
        if (Object.keys(changed).length > 0) {
            await axios.post('/api/allocations', { ...changed, password: 'AUTO_SAVE_BYPASS' }, examParams);
        }
        Object.keys(changed).forEach(date => { latest[date] = { ...latest[date], ...changed[date] }; });
        setSessionData(latest);
    };

    const handleSaveRoomList = async (list, useOnDates) => {
        await setRoomList(selectedExam._id, list);
        if (!useOnDates) return;
        const pool = roomPool(list);
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        // Days already over keep the rooms that were really used
        await saveRooms((date, session, info) => (date < today ? undefined : refillRooms(info, pool)));
    };

    const handleSaveDayRooms = (date, roomsBySession) =>
        saveRooms((d, session, info) => (d === date && roomsBySession[session] ? changeRooms(info, roomsBySession[session]) : undefined));

    // Exam wording in the department report heading; saved with the exam
    const savedTitle = selectedExam?.reportTitle || '';
    const [examTitle, setExamTitle] = useState(savedTitle || DEFAULT_REPORT_TITLE);
    const [titleBusy, setTitleBusy] = useState(false);
    const titleChanged = examTitle.trim() !== (savedTitle || DEFAULT_REPORT_TITLE);

    const handleSaveTitle = async (e) => {
        e.preventDefault();
        const typed = examTitle.trim();
        setTitleBusy(true);
        try {
            await setReportTitle(selectedExam._id, typed === DEFAULT_REPORT_TITLE ? '' : typed);
            setExamTitle(typed || DEFAULT_REPORT_TITLE);
        } catch (err) {
            alert(`Could not save the title: ${err.response?.data?.msg || err.message}`);
        } finally {
            setTitleBusy(false);
        }
    };

    const handleSaveEditedData = async (updatedData) => {
        try {
            await axios.post('/api/allocations', { ...updatedData, password: 'AUTO_SAVE_BYPASS' }, examParams);
            setSessionData(updatedData);
            setIsManualMode(false);
            alert("Session edits & faculty duty swaps saved successfully!");
        } catch (err) {
            console.error("Failed to save edited session:", err);
            const errMsg = err.response?.data?.msg || err.message;
            alert(`Error saving edits: ${errMsg}`);
            throw err;
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const content = event.target.result;
            const parsedData = parseSessionData(content);
            setSessionData(parsedData);
            setIsManualMode(true); // Uploading file starts manual mode
            setStatus(`Loaded data for ${Object.keys(parsedData).length} dates.`);
        };
        reader.readAsText(file);
    };

    const handleLoadFromDB = async (isAutoLoad = false) => {
        try {
            const res = await axios.get('/api/allocations', examParams);
            const data = res.data;
            if (!data || typeof data !== 'object' || Object.keys(data).length === 0) {
                // If DB is empty, default to manual mode false (or true? doesn't matter as data is empty)
                setIsManualMode(true);
                if (!isAutoLoad) alert('No data found in database.');
                return;
            }

            // Validate keys (dates) and values (sessions)
            const validData = Object.keys(data).reduce((acc, key) => {
                if (data[key] && typeof data[key] === 'object' && Object.keys(data[key]).length > 0) {
                    acc[key] = data[key];
                }
                return acc;
            }, {});

            if (Object.keys(validData).length === 0) {
                console.warn('Data loaded but contained no valid session objects', data);
                if (!isAutoLoad) alert('No valid session data found.');
                return;
            }


            // AUTO-ALLOCATION LOGIC
            // Sessions without rooms (a new or re-run allotment) get them here; the others keep theirs
            const missingRooms = Object.values(validData).some(day => Object.values(day).some(needsRooms));

            // Archived exams are only viewed, never auto-allocated or saved
            if (missingRooms && !isReadOnly) {
                console.log('Sessions without rooms found. Auto-Allocating...');
                const allocatedData = performAllocation(validData, true, selectedExam?.roomList);
                setSessionData(allocatedData);
                setIsManualMode(true); // Keep enabled initially in case auto-save fails

                // Auto-Save
                try {
                    console.log('Auto-Saving allocated data...');
                    await axios.post('/api/allocations', { ...allocatedData, password: 'AUTO_SAVE_BYPASS' }, examParams);
                    setStatus(`Loaded, Auto-Allocated & Saved for ${Object.keys(allocatedData).length} dates.`);
                    setIsManualMode(false); // Success! Disable buttons.
                } catch (saveErr) {
                    console.error('Auto-Save Failed:', saveErr);
                    setStatus('Auto-Allocation successful, but Auto-Save failed. Please click Save Allocation manually.');
                    sessionStorage.removeItem('hasAutoAllocated_rooms_v3');
                }
            } else {
                setSessionData(validData);
                setIsManualMode(false); // Loaded pre-allocated data means buttons disabled
                setStatus(`Loaded data for ${Object.keys(validData).length} dates from DB.`);
                if (!isAutoLoad) alert('Data loaded from Database!');
            }

        } catch (err) {
            console.error('Load Error:', err);
            if (!isAutoLoad) alert('Failed to load data from database.');
        }
    };

    useEffect(() => {
        if (selectedExam) handleLoadFromDB(true); // Auto-load on mount, with safety checks
    }, []);

    useEffect(() => {
        const handleAIDownload = (e) => {
            const data = e.detail;
            if (Object.keys(sessionData).length > 0) {
                if (data.downloadType === 'department') {
                    generateDepartmentPDF(sessionData, data.department, examTitle);
                } else {
                    generateRoomPDF(sessionData);
                }
            } else {
                alert("AI tried to download PDF, but no data is loaded yet.");
            }
        };

        window.addEventListener('ai-download-pdf', handleAIDownload);
        return () => window.removeEventListener('ai-download-pdf', handleAIDownload);
    }, [sessionData, examTitle]);

    const handleRandomize = async () => {
        // Automation check removed, reusing helper
        try {
            console.log('Starting randomization...');
            const newSessionData = performAllocation(sessionData, false, selectedExam?.roomList);
            console.log('Randomization complete.');
            setSessionData(newSessionData);
            // Manual allocation keeps manual mode active (or sets it true)
            setIsManualMode(true);
            alert('Room Allocation Complete! (Not saved to DB. Click "Save Allocation" to persist.)');
        } catch (err) {
            console.error('Allocation Error:', err);
            alert('An error occurred during the allocation process.');
        }
    };

    const handleSaveToDB = async () => {
        const pin = prompt("Enter Administrator PIN to Save to Database:");
        if (pin !== "1234") {
            alert("Incorrect PIN. Action cancelled.");
            return;
        }

        try {
            const res = await axios.post('/api/allocations', { ...sessionData, password: pin }, examParams);
            alert(`Allocations saved! Stats: ${JSON.stringify(res.data.stats)}`);
            // Disable buttons after successful manual save
            setIsManualMode(false);
        } catch (err) {
            console.error('Save Error:', err);
            const errMsg = err.response?.data?.msg || err.response?.data || err.message;
            alert(`Error saving allocations: ${errMsg}`);
        }
    };



    const handleDownloadSession = (date, session) => {
        const singleSessionData = {
            [date]: {
                [session]: sessionData[date][session]
            }
        };
        const filename = `Room_Allotment_${date}_${session}.doc`;
        generateRoomReport(singleSessionData, filename);
    };

    const handleDownloadPDF = (date, session) => {
        try {
            const singleSessionData = {
                [date]: {
                    [session]: sessionData[date][session]
                }
            };
            const filename = `Room_Allotment_${date}_${session}.pdf`;
            generateRoomPDF(singleSessionData, filename);
        } catch (error) {
            console.error("PDF Download Error:", error);
            alert("Error initiating PDF download.");
        }
    };

    return (
        <div className="space-y-10 pb-20 font-sans text-retro-dark">
            <ExamPageHeader title="Reports" subtitle="Upload the exam schedule to allot rooms and download reports, department and date wise." />

            <div className="max-w-xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* Upload Card */}
                <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
                    {Object.keys(sessionData).length === 0 && !isReadOnly && selectedExam && (
                        <div className="p-6 text-center">
                            <h3 className="text-xl font-black text-retro-dark mb-1 uppercase tracking-tight">Upload document file</h3>
                            <p className="text-retro-secondary mb-6 max-w-sm mx-auto font-bold text-xs uppercase tracking-wide">Drag & Drop HTML/DOC file to load session data</p>

                            <div className="relative inline-block w-full max-w-sm group">
                                <input
                                    type="file"
                                    accept=".html,.htm,.doc,.docx"
                                    onChange={handleFileUpload}
                                    className="absolute inset-0 w-full h-full opacity-0 z-10 cursor-pointer"
                                />
                                <div className="flex flex-col items-center justify-center w-full px-6 py-8 border-2 border-dashed border-retro-secondary/30 rounded-xl bg-retro-cream/10 transition-all duration-300 group-hover:bg-retro-cream/30 group-hover:border-retro-dark hover:shadow-inner">
                                    <i className="bi bi-cloud-arrow-up-fill text-3xl text-retro-dark/50 mb-2 transition-all group-hover:text-retro-dark group-hover:scale-110"></i>
                                    <span className="text-retro-dark font-black uppercase tracking-wider text-xs transition-transform group-hover:translate-y-[-1px]">
                                        Choose File
                                    </span>
                                </div>
                            </div>
                            <p className="text-[9px] text-retro-secondary/70 mt-3 font-bold uppercase tracking-widest">Supported: HTML, DOC</p>
                        </div>
                    )}

                    <div className={`bg-retro-cream/30 px-8 py-6 flex flex-wrap justify-center gap-4 ${Object.keys(sessionData).length === 0 ? 'border-t-2 border-retro-dark' : ''}`}>
                        <button
                            className="bg-retro-blue hover:bg-retro-blue/90 text-white px-6 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
                            onClick={handleRandomize}
                            disabled={Object.keys(sessionData).length === 0 || !isManualMode}
                        >
                            Allocate Room
                        </button>
                        <button
                            className="bg-retro-dark hover:bg-retro-dark/90 text-white px-6 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
                            onClick={handleSaveToDB}
                            disabled={Object.keys(sessionData).length === 0 || !isManualMode}
                        >
                            Save Allocation
                        </button>
                        <button
                            className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
                            onClick={() => generateRoomReport(sessionData)}
                            disabled={Object.keys(sessionData).length === 0}
                        >
                            Export Report
                        </button>
                        <button
                            className="bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
                            onClick={() => generateRoomPDF(sessionData)}
                            disabled={Object.keys(sessionData).length === 0}
                        >
                            Export PDF
                        </button>
                        <button
                            className="bg-teal-600 hover:bg-teal-500 text-white px-6 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
                            onClick={() => generateDepartmentReport(sessionData, null, examTitle)}
                            disabled={Object.keys(sessionData).length === 0}
                        >
                            Dept Report
                        </button>
                        <button
                            className="bg-rose-600 hover:bg-rose-500 text-white px-6 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
                            onClick={() => generateDepartmentPDF(sessionData, null, examTitle)}
                            disabled={Object.keys(sessionData).length === 0}
                        >
                            Dept PDF
                        </button>
                        <button
                            className="bg-[#1e3a8a] hover:bg-blue-900 text-white px-6 py-3 rounded-lg font-black shadow-paper active:translate-y-[0px] hover:translate-y-[-2px] transition-all flex items-center gap-2 border-2 border-retro-dark uppercase tracking-wider text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
                            onClick={() => setIsSMSModalOpen(true)}
                            disabled={Object.keys(sessionData).length === 0 || isReadOnly}
                            title={isReadOnly ? 'SMS is only for the active exam' : undefined}
                        >
                            <i className="bi bi-chat-text-fill text-sm"></i> SMS Controller
                        </button>

                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-150">

                {/* Preview Section */}
                {sessionData && typeof sessionData === 'object' && Object.keys(sessionData).length > 0 && (
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
                        <div className="px-6 py-4 border-b-2 border-retro-dark bg-retro-cream/30 flex justify-between items-center">
                            <h4 className="font-black text-retro-dark flex items-center gap-3 uppercase tracking-tight">
                                Downloads
                            </h4>
                            <div className="flex items-center gap-2">
                                {!isReadOnly && (
                                    <button onClick={() => setRoomListOpen(true)} disabled={isManualMode} title={isManualMode ? 'Save the allocation first' : 'Rooms given for this exam, in order'}
                                        className="px-3 py-1.5 rounded-lg border-2 border-retro-dark text-[10px] font-black uppercase tracking-wider bg-retro-dark text-white disabled:opacity-50">
                                        <i className="bi bi-door-open-fill mr-1"></i> Room List
                                    </button>
                                )}
                                <span className="text-[10px] font-black text-retro-dark uppercase tracking-widest bg-retro-white px-3 py-1.5 rounded-lg border-2 border-retro-dark shadow-sm">
                                    {Object.keys(sessionData).length} Dates Loaded
                                </span>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {Object.keys(sessionData).map(date => (
                                    <div key={date} className="p-5 rounded-xl border-2 border-retro-dark bg-retro-white hover:bg-retro-cream/20 hover:shadow-paper hover:translate-y-[-2px] transition-all group">
                                        <div className="flex items-center gap-3 mb-3">
                                            <div className="w-10 h-10 shrink-0 rounded-lg bg-retro-dark text-retro-cream flex items-center justify-center font-black text-lg border-2 border-retro-dark group-hover:rotate-6 transition-transform">
                                                {new Date(date).getDate()}
                                            </div>
                                            <div>
                                                <h6 className="font-black text-retro-dark uppercase tracking-tight text-sm whitespace-nowrap">{date}</h6>
                                                <div className="text-[10px] font-bold text-retro-secondary uppercase tracking-wider">
                                                    {Object.keys(sessionData[date]).length} Sessions
                                                </div>
                                            </div>
                                            {!isReadOnly && (
                                                <button onClick={() => setRoomsDate(date)} disabled={isManualMode} title={isManualMode ? 'Save the allocation first' : 'Change the rooms of this date'}
                                                    className="ml-auto shrink-0 whitespace-nowrap px-2 py-1.5 rounded-lg border-2 border-retro-dark text-[10px] font-black uppercase tracking-wider bg-white hover:bg-retro-cream/40 disabled:opacity-50">
                                                    <i className="bi bi-door-open-fill mr-1"></i> Rooms
                                                </button>
                                            )}
                                        </div>

                                        <div className="mt-4 flex gap-2 flex-wrap">
                                            {Object.keys(sessionData[date]).sort((a, b) => {
                                                if (a === 'morning') return -1;
                                                if (b === 'morning') return 1;
                                                return 0;
                                            }).map(session => (
                                                <div key={session} className="flex items-center bg-white border-2 border-retro-border rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                                                    <div className="px-3 py-1.5 text-[10px] font-black uppercase text-retro-secondary bg-retro-cream/20 border-r-2 border-retro-border">
                                                        {session}
                                                    </div>
                                                    <button
                                                        onClick={() => handleDownloadSession(date, session)}
                                                        className="px-2 py-1.5 text-retro-blue hover:bg-retro-blue hover:text-white transition-colors border-r-2 border-retro-border"
                                                        title="Download Word Doc"
                                                    >
                                                        <i className="bi bi-file-word-fill"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleDownloadPDF(date, session)}
                                                        className="px-2 py-1.5 text-retro-red hover:bg-retro-red hover:text-white transition-colors border-r-2 border-retro-border"
                                                        title="Download PDF"
                                                    >
                                                        <i className="bi bi-file-pdf-fill"></i>
                                                    </button>
                                                    {!isReadOnly && <button
                                                        onClick={() => setEditingSession({ date, session })}
                                                        className="px-2 py-1.5 text-purple-600 hover:bg-purple-600 hover:text-white transition-colors"
                                                        title="Edit Session & Swap Faculty"
                                                    >
                                                        <i className="bi bi-pencil-square"></i>
                                                    </button>}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Department Downloads Section */}
                {sessionData && typeof sessionData === 'object' && Object.keys(sessionData).length > 0 && (
                    <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden mt-8">
                        <div className="px-6 py-4 border-b-2 border-retro-dark bg-retro-cream/30 flex justify-between items-center">
                            <h4 className="font-black text-retro-dark flex items-center gap-3 uppercase tracking-tight">
                                Department Downloads
                            </h4>
                        </div>
                        <div className="p-6">
                            <form onSubmit={handleSaveTitle} className="mb-6">
                                <label htmlFor="report-title" className="block text-[10px] font-black uppercase tracking-widest text-retro-secondary mb-1.5">Heading in the department report</label>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-retro-dark">ALLOTMENT OF INVIGILATION DUTY FOR</span>
                                    <input id="report-title" value={examTitle} onChange={(e) => setExamTitle(e.target.value)} maxLength={80} placeholder={DEFAULT_REPORT_TITLE}
                                        className="flex-1 min-w-[240px] px-3 py-2 rounded-lg border-2 border-retro-dark bg-white font-bold text-xs uppercase" />
                                    <button type="submit" disabled={titleBusy || !titleChanged}
                                        className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">
                                        {titleBusy ? 'Saving...' : titleChanged ? 'Save' : 'Saved'}
                                    </button>
                                </div>
                            </form>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                {(() => {
                                    // Extract unique departments
                                    const departments = new Set();
                                    Object.values(sessionData).forEach(sessions => {
                                        Object.values(sessions).forEach(session => {
                                            if (session.deputies) session.deputies.forEach(d => departments.add(d.department || d.dept));
                                            if (session.invigilators) session.invigilators.forEach(i => departments.add(i.dept));
                                        });
                                    });
                                    return Array.from(departments).sort().map((dept, idx) => (
                                        <div key={idx} className="p-4 rounded-xl border-2 border-retro-dark bg-white hover:shadow-md transition-all">
                                            <h5 className="font-bold text-retro-dark mb-3 text-center uppercase text-sm truncate" title={dept}>{dept || 'Unknown'}</h5>
                                            <div className="flex gap-2 justify-center">
                                                <button
                                                    onClick={() => generateDepartmentReport(sessionData, dept, examTitle)}
                                                    className="px-3 py-1.5 bg-retro-blue text-white rounded text-xs font-bold hover:bg-retro-blue/90 border-2 border-retro-dark shadow-sm uppercase transition-transform active:scale-95"
                                                >
                                                    Word
                                                </button>
                                                <button
                                                    onClick={() => generateDepartmentPDF(sessionData, dept, examTitle)}
                                                    className="px-3 py-1.5 bg-retro-red text-white rounded text-xs font-bold hover:bg-retro-red/90 border-2 border-retro-dark shadow-sm uppercase transition-transform active:scale-95"
                                                >
                                                    PDF
                                                </button>
                                            </div>
                                        </div>
                                    ));
                                })()}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {roomListOpen && (
                <RoomListModal savedList={selectedExam?.roomList || []} sessionData={sessionData} onSave={handleSaveRoomList} onClose={() => setRoomListOpen(false)} />
            )}

            {roomsDate && sessionData[roomsDate] && (
                <DayRoomsModal date={roomsDate} day={sessionData[roomsDate]} mainList={selectedExam?.roomList || []} onSave={handleSaveDayRooms} onClose={() => setRoomsDate(null)} />
            )}

            {editingSession && (
                <EditSessionModal
                    isOpen={!!editingSession}
                    onClose={() => setEditingSession(null)}
                    date={editingSession.date}
                    session={editingSession.session}
                    sessionData={sessionData}
                    onSave={handleSaveEditedData}
                />
            )}

            <SMSNotificationModal
                isOpen={isSMSModalOpen}
                onClose={() => setIsSMSModalOpen(false)}
                sessionData={sessionData}
            />
        </div>
    );
};

// Remount the page whenever the selected exam changes, so nothing carries over between exams
const RoomAllotment = () => {
    const { selectedExam } = useContext(ExamContext);
    return <RoomAllotmentPage key={selectedExam?._id || 'none'} />;
};

export default RoomAllotment;
