const TestAllotment = require('../models/TestAllotment');
const User = require('../models/User');

const EDITABLE_FIELDS = [
    'mainDepartment',
    'supportingDepartments',
    'coordinators',
    'squad',
    'disabled',
    'dates',
    'config',
    'allocations',
    'step'
];

const pickEditable = (body) => {
    const fields = {};
    EDITABLE_FIELDS.forEach(key => {
        if (body[key] !== undefined) fields[key] = body[key];
    });
    return fields;
};

// @desc    Get the saved Test Portal state for the logged-in test user
// @route   GET /api/test/allotment
// @access  Private/Test
exports.getTestAllotment = async (req, res) => {
    try {
        const doc = await TestAllotment.findOne({ owner: req.user._id }).lean();
        res.json(doc || null);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Save (upsert) the Test Portal draft state
// @route   PUT /api/test/allotment
// @access  Private/Test
exports.saveTestAllotment = async (req, res) => {
    try {
        const fields = pickEditable(req.body);
        // Any edit after confirmation turns it back into a draft
        fields.confirmedAt = null;

        const doc = await TestAllotment.findOneAndUpdate(
            { owner: req.user._id },
            { $set: fields },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        ).lean();

        res.json(doc);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Confirm the test allotment (password required)
// @route   POST /api/test/allotment/confirm
// @access  Private/Test
exports.confirmTestAllotment = async (req, res) => {
    try {
        const { password, ...rest } = req.body;

        if (!password) {
            return res.status(400).json({ msg: 'Password is required to confirm allotment' });
        }

        // Middleware strips password, so re-fetch user
        const user = await User.findById(req.user._id);
        if (!user || !(await user.matchPassword(password))) {
            return res.status(401).json({ msg: 'Invalid Password. Save failed.' });
        }

        const fields = pickEditable(rest);
        fields.confirmedAt = new Date();

        const doc = await TestAllotment.findOneAndUpdate(
            { owner: req.user._id },
            { $set: fields },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        ).lean();

        res.json({ msg: 'Test Allotment Confirmed and Saved successfully!', doc });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Clear the Test Portal state and start over
// @route   DELETE /api/test/allotment
// @access  Private/Test
exports.resetTestAllotment = async (req, res) => {
    try {
        await TestAllotment.deleteOne({ owner: req.user._id });
        res.json({ msg: 'Test allotment cleared' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};
