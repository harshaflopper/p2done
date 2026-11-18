const Faculty = require('../models/Faculty');
const Department = require('../models/Department');
const User = require('../models/User');

// Keeps a Department record for every department name, so a department stays
// listed even when all of its faculty have been deleted
const ensureDepartment = async (name) => {
    if (!name) return;
    await Department.updateOne({ name }, { $setOnInsert: { name } }, { upsert: true });
};

// @desc    Get all faculty
// @route   GET /api/faculty
// @access  Public
exports.getFaculty = async (req, res) => {
    try {
        const { department } = req.query;
        let query = {};

        if (department) {
            query.department = department;
        }

        const faculty = await Faculty.find(query).sort({ name: 1 });
        res.json(faculty);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Add new faculty
// @route   POST /api/faculty
// @access  Public
exports.addFaculty = async (req, res) => {
    const { name, initials, designation, department, email, phone } = req.body;

    try {
        const newFaculty = new Faculty({
            name,
            initials,
            designation,
            department,
            email,
            phone
        });

        const faculty = await newFaculty.save();
        await ensureDepartment(faculty.department);
        res.json(faculty);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Update faculty
// @route   PUT /api/faculty/:id
// @access  Public
exports.updateFaculty = async (req, res) => {
    const { name, initials, designation, department, email, phone, isActive } = req.body;

    // Build faculty object
    // Required fields only change when a value is given; email and phone can be cleared
    const facultyFields = {};
    if (name) facultyFields.name = name;
    if (initials) facultyFields.initials = initials;
    if (designation) facultyFields.designation = designation;
    if (department) facultyFields.department = department;
    if (email !== undefined) facultyFields.email = email;
    if (phone !== undefined) facultyFields.phone = phone;
    if (isActive !== undefined) facultyFields.isActive = isActive;

    try {
        let faculty = await Faculty.findById(req.params.id);

        if (!faculty) return res.status(404).json({ msg: 'Faculty not found' });

        faculty = await Faculty.findByIdAndUpdate(
            req.params.id,
            { $set: facultyFields },
            { new: true }
        );
        await ensureDepartment(faculty.department);

        res.json(faculty);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Delete faculty
// @route   DELETE /api/faculty/:id
// @access  Public
exports.deleteFaculty = async (req, res) => {
    try {
        let faculty = await Faculty.findById(req.params.id);

        if (!faculty) return res.status(404).json({ msg: 'Faculty not found' });

        await Faculty.findByIdAndDelete(req.params.id);

        res.json({ msg: 'Faculty removed' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Toggle faculty status
// @route   PATCH /api/faculty/:id/toggle
// @access  Public
exports.toggleStatus = async (req, res) => {
    try {
        const faculty = await Faculty.findById(req.params.id);
        if (!faculty) return res.status(404).json({ msg: 'Faculty not found' });

        faculty.isActive = !faculty.isActive;
        await faculty.save();

        res.json(faculty);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Set every faculty member of a department active or inactive
// @route   PATCH /api/faculty/department/status
// @access  Private/Admin
exports.setDepartmentStatus = async (req, res) => {
    try {
        const { department, isActive } = req.body;
        if (!department || typeof isActive !== 'boolean') {
            return res.status(400).json({ msg: 'Department and isActive are required' });
        }

        const result = await Faculty.updateMany({ department }, { $set: { isActive } });
        res.json({ msg: `Updated ${result.modifiedCount} faculty`, modified: result.modifiedCount });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Delete every faculty member of a department (password required)
// @route   DELETE /api/faculty/department
// @access  Private/Admin
exports.deleteDepartmentFaculty = async (req, res) => {
    try {
        const { department, password } = req.body;
        if (!department) return res.status(400).json({ msg: 'Department is required' });
        if (!password) return res.status(400).json({ msg: 'Password is required to confirm deletion' });

        // Middleware strips password, so re-fetch user
        const user = await User.findById(req.user._id);
        if (!user || !(await user.matchPassword(password))) {
            return res.status(401).json({ msg: 'Invalid Password. Deletion failed.' });
        }

        const result = await Faculty.deleteMany({ department });
        res.json({ msg: `Deleted ${result.deletedCount} faculty`, deleted: result.deletedCount });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    List all department names (Department records plus any used by faculty)
// @route   GET /api/faculty/departments
// @access  Private
exports.getDepartments = async (req, res) => {
    try {
        const [saved, used] = await Promise.all([
            Department.find().distinct('name'),
            Faculty.distinct('department')
        ]);
        const names = [...new Set([...saved, ...used])].filter(Boolean).sort();
        res.json(names);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};
