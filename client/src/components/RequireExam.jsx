import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import ExamContext from '../context/ExamContext';
import EsitLoader from './EsitLoader';

// Allotment and Reports always work on the exam chosen on Home.
// With no exam chosen (or the chosen one removed), go back to Home.
const RequireExam = ({ children }) => {
    const { loaded, selectedExam } = useContext(ExamContext);

    if (!loaded) {
        return (
            <div className="py-24 flex justify-center">
                <EsitLoader size={56} />
            </div>
        );
    }
    if (!selectedExam) return <Navigate to="/" replace />;
    return children;
};

export default RequireExam;
