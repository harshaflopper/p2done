import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import ExamContext from '../context/ExamContext';

// Allotment and Reports always work on the exam chosen on Home.
// With no exam chosen (or the chosen one removed), go back to Home.
const RequireExam = ({ children }) => {
    const { loaded, selectedExam } = useContext(ExamContext);

    if (!loaded) {
        return (
            <div className="py-24 flex justify-center">
                <div className="w-10 h-10 border-4 border-retro-dark border-t-retro-white rounded-full animate-spin"></div>
            </div>
        );
    }
    if (!selectedExam) return <Navigate to="/" replace />;
    return children;
};

export default RequireExam;
