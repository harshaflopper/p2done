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

// Academic year whose duties count in Faculty.totalAllotments: the latest year
const currentAcademicYear = async () => {
    const years = [
        ...(await AcademicYear.find().distinct('label')),
        ...(await Exam.find().distinct('academicYear'))
    ].sort();
    return years.length ? years[years.length - 1] : null;
};

module.exports = { todayIST, examStatus, examStats, withStatus, resolveExam, currentAcademicYear };
