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
    // Wording in the department report heading: "Allotment of invigilation duty for ...".
    // Empty prints the usual "Semester Examinations".
    reportTitle: { type: String, trim: true, maxlength: 80, default: '' },
    // Rooms given for this exam, in the order they are filled. Empty uses the built-in list.
    roomList: [{ type: String, trim: true, maxlength: 20 }],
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
    // Department requests for this exam only (e.g. regular classes running):
    // 'exclude' = nobody from the department gets duty in this exam,
    // 'limit'   = at most `max` people from the department in any one session.
    // Duties they miss are made up in later exams of the year by the normal year count.
    deptRules: [{
        department: { type: String, required: true, trim: true },
        mode: { type: String, enum: ['exclude', 'limit'], required: true },
        max: { type: Number, min: 1, default: 1 },
        // Optional date range (YYYY-MM-DD); empty means the whole exam
        from: { type: String, default: '' },
        to: { type: String, default: '' },
        reason: { type: String, trim: true, default: '' }
    }],
    // Approved requests of individual faculty for this exam (e.g. through the Principal):
    // available only from/to, and/or only in sessions of these semesters.
    // People with a request may be given duties on back-to-back days.
    facultyRequests: [{
        facultyId: { type: String, required: true },
        from: { type: String, default: '' },
        to: { type: String, default: '' },
        semesters: [{ type: Number, min: 1, max: 8 }],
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
