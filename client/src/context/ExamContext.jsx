import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import axios from 'axios';
import AuthContext from './AuthContext';

// The academic year and exam the user is working on. The exam is opened from the
// Home page and kept only for this browser tab (so a page refresh stays in it);
// going back to Home or logging in again starts with no exam open.
// Completed exams (last date passed) are read-only unless an admin unlocks them.
const ExamContext = createContext();

const STORAGE_EXAM = 'selectedExamId';
const STORAGE_YEAR = 'selectedYear';
// The year is remembered in this browser; the open exam only in this tab
const store = (key) => (key === STORAGE_EXAM ? sessionStorage : localStorage);
const readStored = (key) => {
    try { return store(key).getItem(key); } catch { return null; }
};
const writeStored = (key, value) => {
    try {
        if (value) store(key).setItem(key, value); else store(key).removeItem(key);
    } catch {
        // Storage unavailable: the choice is just not remembered
    }
};

export const ExamProvider = ({ children }) => {
    const { user } = useContext(AuthContext);
    const [years, setYears] = useState([]);
    const [exams, setExams] = useState([]); // every exam of every year
    const [selectedYear, setSelectedYear] = useState(() => readStored(STORAGE_YEAR));
    const [selectedExamId, setSelectedExamId] = useState(() => {
        try { localStorage.removeItem(STORAGE_EXAM); } catch { /* old builds kept it here */ }
        return readStored(STORAGE_EXAM);
    });
    const [loaded, setLoaded] = useState(false);

    const apply = useCallback((yearList, examList) => {
        setYears(yearList);
        setExams(examList);
        setSelectedYear(prev => {
            const year = yearList.some(y => y.label === prev) ? prev : yearList[0]?.label || null;
            writeStored(STORAGE_YEAR, year);
            return year;
        });
        setSelectedExamId(prev => {
            const id = examList.some(e => e._id === prev) ? prev : null;
            writeStored(STORAGE_EXAM, id);
            return id;
        });
        setLoaded(true);
    }, []);

    const load = useCallback(() => Promise.all([axios.get('/api/years'), axios.get('/api/exams')])
        .then(([y, e]) => apply(y.data, e.data))
        .catch(err => {
            console.error('Error loading exams:', err);
            setLoaded(true);
        }), [apply]);

    useEffect(() => {
        if (!user) return;
        Promise.all([axios.get('/api/years'), axios.get('/api/exams')])
            .then(([y, e]) => apply(y.data, e.data))
            .catch(err => {
                console.error('Error loading exams:', err);
                setLoaded(true);
            });
    }, [user, apply]);

    const selectYear = (label) => {
        setSelectedYear(label);
        writeStored(STORAGE_YEAR, label);
    };

    const selectExam = (id) => {
        const exam = exams.find(e => e._id === id);
        setSelectedExamId(id || null);
        writeStored(STORAGE_EXAM, id || null);
        if (exam) selectYear(exam.academicYear);
    };
    const closeExam = useCallback(() => {
        setSelectedExamId(null);
        writeStored(STORAGE_EXAM, null);
    }, []);

    const createYear = async () => {
        const res = await axios.post('/api/years', {});
        await load();
        selectYear(res.data.label);
        return res.data.label;
    };

    const createExam = async (name, academicYear) => {
        const res = await axios.post('/api/exams', { name, academicYear });
        await load();
        return res.data.exam;
    };

    const renameExam = async (id, name) => { await axios.patch(`/api/exams/${id}`, { name }); await load(); };
    const setReportTitle = async (id, reportTitle) => { await axios.put(`/api/exams/${id}/report-title`, { reportTitle }); await load(); };
    const setRoomList = async (id, roomList) => { await axios.put(`/api/exams/${id}/rooms`, { roomList }); await load(); };
    const unlockExam = async (id) => { await axios.post(`/api/exams/${id}/unlock`); await load(); };
    const lockExam = async (id) => { await axios.post(`/api/exams/${id}/lock`); await load(); };
    // Deleting an exam needs the admin password
    const deleteExam = async (id, password) => {
        await axios.delete(`/api/exams/${id}`, { data: { password } });
        if (id === selectedExamId) closeExam();
        await load();
    };
    const setLeaves = async (id, leaves) => { await axios.put(`/api/exams/${id}/leaves`, { leaves }); await load(); };
    const setDeptRules = async (id, deptRules) => { await axios.put(`/api/exams/${id}/dept-rules`, { deptRules }); await load(); };
    const setFacultyRequests = async (id, facultyRequests) => { await axios.put(`/api/exams/${id}/requests`, { facultyRequests }); await load(); };

    const selectedExam = exams.find(e => e._id === selectedExamId) || null;
    const yearExams = exams.filter(e => e.academicYear === selectedYear);
    const isReadOnly = !!selectedExam && !selectedExam.editable;

    return (
        <ExamContext.Provider value={{
            loaded, years, exams, yearExams, selectedYear, selectedExam, isReadOnly,
            selectYear, selectExam, closeExam, refresh: load,
            createYear, createExam, renameExam, setReportTitle, setRoomList, unlockExam, lockExam, deleteExam, setLeaves, setDeptRules, setFacultyRequests
        }}>
            {children}
        </ExamContext.Provider>
    );
};

export default ExamContext;
