const mongoose = require('mongoose');

// An academic year such as '2026-27'. Exams are added inside a year, and duty
// counts for fairness add up across all exams of the same year.
const academicYearSchema = new mongoose.Schema({
    label: {
        type: String,
        required: true,
        unique: true,
        match: /^\d{4}-\d{2}$/
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('AcademicYear', academicYearSchema);
