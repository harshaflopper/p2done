import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import EsitLoader from './EsitLoader';

const ProtectedRoute = ({ children, adminOnly = false }) => {
    const { user, loading } = useContext(AuthContext);

    if (loading) {
        return (
            <div className="h-screen flex items-center justify-center bg-[#66AB96]">
                <EsitLoader label="Verifying Credentials..." />
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    if (adminOnly && user.role !== 'admin') {
        // Non-admins only use the faculty directory
        return <Navigate to="/faculty" replace />;
    }

    return children;
};

export default ProtectedRoute;
