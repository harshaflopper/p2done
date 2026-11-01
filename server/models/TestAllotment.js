const mongoose = require('mongoose');

// Test Portal state. Kept in its own collection so the approved
// exam allotment data (SessionData / Faculty.duties) is never touched.
const testAllotmentSchema = new mongoose.Schema({
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true
    },
    mainDepartment: {
        type: String,
        default: ''
    },
    supportingDepartments: {
        type: [String],
        default: []
    },
    // Faculty IDs (as strings) excluded from duties
    coordinators: {
        type: [String],
        default: []
    },
    squad: {
        type: [String],
        default: []
    },
    disabled: {
        type: [String],
        default: []
    },
    dates: {
        type: [String],
        default: []
    },
    // { 'YYYY-MM-DD': { s1: { rooms, relievers }, s2: ..., s3: ..., s4: ... } }
    config: {
        type: Object,
        default: {}
    },
    // { 'YYYY-MM-DD': { s1: [facultySnapshot], ... } }
    allocations: {
        type: Object,
        default: {}
    },
    step: {
        type: Number,
        default: 1
    },
    confirmedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true,
    minimize: false
});

module.exports = mongoose.model('TestAllotment', testAllotmentSchema);
