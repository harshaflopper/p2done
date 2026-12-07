const mongoose = require('mongoose');
const Exam = require('../models/Exam');

// The exam being worked on: the one named in ?examId=, otherwise the active exam
const resolveExam = async (req) => {
    const examId = req.query?.examId;
    if (examId && mongoose.Types.ObjectId.isValid(examId)) {
        return Exam.findById(examId).lean();
    }
    return Exam.findOne({ status: 'active' }).lean();
};

// Academic year whose duties count for fairness: the active exam's, else the latest exam's
const currentAcademicYear = async () => {
    const exam = await Exam.findOne({ status: 'active' }).lean()
        || await Exam.findOne().sort({ createdAt: -1 }).lean();
    return exam ? exam.academicYear : null;
};

module.exports = { resolveExam, currentAcademicYear };
