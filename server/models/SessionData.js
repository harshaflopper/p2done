const mongoose = require('mongoose');

const sessionDataSchema = new mongoose.Schema({
    date: {
        type: String, // Storing as string "YYYY-MM-DD" for easy querying
        required: true
    },
    session: {
        type: String, // "morning" or "afternoon"
        required: true
    },
    // We store the exact structure required by the frontend/report generators
    // { examInfo: {...}, deputies: [...], invigilators: [...] }
    data: {
        type: Object,
        required: true
    },
    createdAt: {
        type: Date,
        // No auto-expiry: allotments stay until cleared from Settings.
        // The old 180-day TTL index is dropped by scripts/migrateDepartments.js.
        default: Date.now
    }
});

// Composite unique index to ensure one doc per session
sessionDataSchema.index({ date: 1, session: 1 }, { unique: true });

module.exports = mongoose.model('SessionData', sessionDataSchema);
