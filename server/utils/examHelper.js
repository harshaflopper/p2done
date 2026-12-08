const mongoose = require('mongoose');
const Exam = require('../models/Exam');
const AcademicYear = require('../models/AcademicYear');
const SessionData = require('../models/SessionData');

// Today's date in India (YYYY-MM-DD); the server may run in UTC
const todayIST = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

// planned: no allotments yet; in_progress: last date is today or later;
// completed: last date has passed. Completed exams are read-only unless unlocked.
const examStatus = (exam, lastDate) => {
    if (!lastDate) return 'planned';
    return lastDate < todayIST() ? 'completed' : 'in_progress';
};

// Date range and session count for each exam: { examId: { sessions, firstDate, lastDate } }
const examStats = async (examIds = null) => {
    const match = examIds ? [{ $match: { examId: { $in: examIds } } }] : [];
    const stats = await SessionData.aggregate([
        ...match,
        { $group: { _id: '$examId', sessions: { $sum: 1 }, firstDate: { $min: '$date' }, lastDate: { $max: '$date' } } }
    ]);
    return Object.fromEntries(stats.map(s => [String(s._id), s]));
};

// Exam with its status and whether it can be changed
const withStatus = (exam, stats = {}) => {
    const s = stats[String(exam._id)] || {};
    const status = examStatus(exam, s.lastDate);
    return {
        ...exam,
        sessions: s.sessions || 0,
        firstDate: s.firstDate || null,
        lastDate: s.lastDate || null,
        status,
        editable: status !== 'completed' || !!exam.unlocked
    };
};

// The exam named in ?examId= (with status), or null
const resolveExam = async (req) => {
    const examId = req.query?.examId;
    if (!examId || !mongoose.Types.ObjectId.isValid(examId)) return null;
    const exam = await Exam.findById(examId).lean();
    if (!exam) return null;
    return withStatus(exam, await examStats([exam._id]));
};

// Academic year whose duties count in Faculty.totalAllotments: the one running
// today (June to May), so starting next year early does not reset the counts.
// If today's year was never added, the latest year before it (else the first).
const currentAcademicYear = async () => {
    const years = [...new Set([
        ...(await AcademicYear.find().distinct('label')),
        ...(await Exam.find().distinct('academicYear'))
    ])].sort();
    if (years.length === 0) return null;
    const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const start = now.getUTCMonth() >= 5 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    const today = `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
    const upToToday = years.filter(y => y <= today);
    return upToToday.length ? upToToday[upToToday.length - 1] : years[0];
};

module.exports = { todayIST, examStatus, examStats, withStatus, resolveExam, currentAcademicYear };
