const mongoose = require('mongoose');

// One examination event (sem end or a short university exam). Allotments belong
// to an exam; duty counts add up across all exams of the same academic year.
const EXAM_TYPES = ['odd_sem_end', 'even_sem_end', 'summer_sem_end', 'university'];

const examSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    type: {
        type: String,
        enum: EXAM_TYPES,
        required: true
    },
    // e.g. '2026-27'
    academicYear: {
        type: String,
        required: true,
        match: /^\d{4}-\d{2}$/
    },
    // Only one exam is active at a time; archived exams are read-only
    status: {
        type: String,
        enum: ['active', 'archived'],
        default: 'active'
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Exam', examSchema);
module.exports.EXAM_TYPES = EXAM_TYPES;
