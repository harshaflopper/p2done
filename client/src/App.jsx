import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import FacultyManagement from './pages/FacultyManagement';
import ExamAllotment from './pages/ExamAllotment';
import RoomAllotment from './pages/RoomAllotment';
import Settings from './pages/Settings';
import ExamHome from './pages/ExamHome';
import YearSummary from './pages/YearSummary';

import { AuthProvider } from './context/AuthContext';
import { ExamProvider } from './context/ExamContext';
import Login from './pages/Login';
import ProtectedRoute from './components/ProtectedRoute';
import IntroSplash from './components/IntroSplash';
import RequireExam from './components/RequireExam';

function App() {
  return (
    <AuthProvider>
      <ExamProvider>
      <IntroSplash />
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={
            <ProtectedRoute adminOnly={true}>
              <Layout>
                <ExamHome />
              </Layout>
            </ProtectedRoute>
          } />
          <Route path="/year-summary" element={
            <ProtectedRoute adminOnly={true}>
              <Layout>
                <YearSummary />
              </Layout>
            </ProtectedRoute>
          } />
          <Route path="/faculty" element={
            <ProtectedRoute>
              <Layout>
                <FacultyManagement />
              </Layout>
            </ProtectedRoute>
          } />
          <Route path="/exam-allotment" element={
            <ProtectedRoute adminOnly={true}>
              <Layout>
                <RequireExam><ExamAllotment /></RequireExam>
              </Layout>
            </ProtectedRoute>
          } />
          <Route path="/room-allotment" element={
            <ProtectedRoute adminOnly={true}>
              <Layout>
                <RequireExam><RoomAllotment /></RequireExam>
              </Layout>
            </ProtectedRoute>
          } />
          <Route path="/settings" element={
            <ProtectedRoute adminOnly={true}>
              <Layout>
                <Settings />
              </Layout>
            </ProtectedRoute>
          } />
        </Routes>
      </Router>
      </ExamProvider>
    </AuthProvider>
  );
}

export default App;
