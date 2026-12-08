const mongoose = require('mongoose');

// One examination inside an academic year (sem end, or any exam the college names).
// Allotments belong to an exam; duty counts add up across all exams of the same year.
// Status is worked out from the allotment dates (see utils/examHelper.js):
// planned (no dates), in progress, completed (last date has passed, read-only unless unlocked).
const examSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    // e.g. '2026-27'
    academicYear: {
        type: String,
        required: true,
        match: /^\d{4}-\d{2}$/
    },
    // Faculty on leave on some days of this exam: the allocator skips them there
    leaves: [{
        facultyId: { type: String, required: true },
        date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
        session: { type: String, enum: ['both', 'morning', 'afternoon'], default: 'both' },
        reason: { type: String, trim: true, default: '' }
    }],
    // An admin can unlock a completed exam to correct it
    unlocked: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Exam', examSchema);
