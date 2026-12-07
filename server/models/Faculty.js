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
