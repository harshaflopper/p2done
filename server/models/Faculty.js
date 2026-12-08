const mongoose = require('mongoose');

const facultySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    initials: {
        type: String,
        required: true,
        trim: true
    },
    designation: {
        type: String,
        required: true,
        trim: true
    },
    department: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        trim: true
    },
    phone: {
        type: String,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
    },
    totalAllotments: {
        type: Number,
        default: 0
    },
    // Duties added or removed by hand for an academic year, e.g. an exam held
    // before the software was used. Counted in the year total and in fairness.
    adjustments: [{
        academicYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
        count: { type: Number, required: true }, // + adds duties, - removes
        reason: { type: String, trim: true, default: '' },
        createdAt: { type: Date, default: Date.now }
    }],
    duties: [{
        date: String,
        session: String,
        room: String,
        role: String, // 'Invigilator' or 'Deputy'
        designation: String,
        examId: String,
        examName: String,
        academicYear: String
    }]
}, {
    timestamps: true
});

module.exports = mongoose.model('Faculty', facultySchema);
