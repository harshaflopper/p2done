import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import axios from 'axios';
import AuthContext from './AuthContext';

// Which exam the Allotment and Reports pages work on. The active exam is
// editable; archived exams can be viewed and downloaded but not changed.
const ExamContext = createContext();

export const ExamProvider = ({ children }) => {
    const { user } = useContext(AuthContext);
    const [exams, setExams] = useState([]);
    const [selectedExamId, setSelectedExamId] = useState(null);
    const [loaded, setLoaded] = useState(false);

    const applyList = useCallback((list, preferId = null) => {
        setExams(list);
        setSelectedExamId(prev => {
            const wanted = preferId || prev;
            if (wanted && list.some(e => e._id === wanted)) return wanted;
            return list.find(e => e.status === 'active')?._id || list[0]?._id || null;
        });
        setLoaded(true);
    }, []);

    const refresh = useCallback(async () => {
        try {
            const res = await axios.get('/api/exams');
            applyList(res.data);
        } catch (err) {
            console.error('Error loading exams:', err);
            setLoaded(true);
        }
    }, [applyList]);

    useEffect(() => {
        if (!user) return;
        axios.get('/api/exams')
            .then(res => applyList(res.data))
            .catch(err => {
                console.error('Error loading exams:', err);
                setLoaded(true);
            });
    }, [user, applyList]);

    const createExam = async (fields) => {
        const res = await axios.post('/api/exams', fields);
        applyList(res.data.exams, res.data.exam._id);
        return res.data.exam;
    };

    const activateExam = async (id) => {
        const res = await axios.post(`/api/exams/${id}/activate`);
        applyList(res.data.exams, id);
    };

    const renameExam = async (id, name) => {
        const res = await axios.patch(`/api/exams/${id}`, { name });
        applyList(res.data.exams, id);
    };

    const activeExam = exams.find(e => e.status === 'active') || null;
    const selectedExam = exams.find(e => e._id === selectedExamId) || null;
    const isReadOnly = !!selectedExam && selectedExam.status !== 'active';

    return (
        <ExamContext.Provider value={{
            exams, loaded, activeExam, selectedExam, isReadOnly,
            selectExam: setSelectedExamId, refresh, createExam, activateExam, renameExam
        }}>
            {children}
        </ExamContext.Provider>
    );
};

export default ExamContext;
