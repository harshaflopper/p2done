const Faculty = require('../models/Faculty');
const Department = require('../models/Department');
const User = require('../models/User');
const { OFFICIAL_DEPARTMENTS } = require('../config/departments');

const DESIGNATIONS = ['Professor', 'Associate Professor', 'Assistant Professor', 'Lecturer'];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Initials must be unique within a department (the same initials in different departments are fine)
const initialsTaken = async (department, initials, excludeId = null) => {
    const query = { department, initials: new RegExp(`^${escapeRegex(initials.trim())}$`, 'i') };
    if (excludeId) query._id = { $ne: excludeId };
    return !!(await Faculty.exists(query));
};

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
        if (!OFFICIAL_DEPARTMENTS.includes(department)) {
            return res.status(400).json({ msg: 'Please choose a department from the list' });
        }
        if (await initialsTaken(department, initials)) {
            return res.status(400).json({ msg: `Initials ${initials} are already used in ${department}` });
        }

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

        if (department && !OFFICIAL_DEPARTMENTS.includes(department)) {
            return res.status(400).json({ msg: 'Please choose a department from the list' });
        }
        const targetDept = department || faculty.department;
        const targetInitials = initials || faculty.initials;
        if (await initialsTaken(targetDept, targetInitials, faculty._id)) {
            return res.status(400).json({ msg: `Initials ${targetInitials} are already used in ${targetDept}` });
        }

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

// @desc    Set every faculty member of one or more departments active or inactive
// @route   PATCH /api/faculty/department/status
// @body    { department: 'Name' } or { departments: ['Name', ...] }, isActive: boolean
// @access  Private/Admin
exports.setDepartmentStatus = async (req, res) => {
    try {
        const { department, departments, isActive } = req.body;
        const names = Array.isArray(departments) ? departments.filter(Boolean) : (department ? [department] : []);
        if (names.length === 0 || typeof isActive !== 'boolean') {
            return res.status(400).json({ msg: 'At least one department and isActive are required' });
        }

        const result = await Faculty.updateMany({ department: { $in: names } }, { $set: { isActive } });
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
        // Official list first; any older name still on faculty records is appended so it stays visible
        const used = await Faculty.distinct('department');
        const extra = used.filter(name => name && !OFFICIAL_DEPARTMENTS.includes(name)).sort();
        res.json([...OFFICIAL_DEPARTMENTS, ...extra]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// Cleans and checks uploaded rows. Returns { faculty: [...], errors: [{ row, msg }] }
const validateImportRows = (rows) => {
    const errors = [];
    const faculty = [];
    const seenInitials = {};

    rows.forEach((raw, index) => {
        const rowNumber = raw.rowNumber || index + 2; // +2: header row and 1-based numbering
        const text = (value) => (value === undefined || value === null ? '' : String(value).trim());

        const name = text(raw.name);
        const initials = text(raw.initials).toUpperCase();
        const designationInput = text(raw.designation);
        const email = text(raw.email);
        const phoneDigits = text(raw.phone).replace(/[^0-9]/g, '');
        const activeInput = text(raw.active).toLowerCase();

        const rowErrors = [];
        if (!name) rowErrors.push('missing name');
        if (!initials) rowErrors.push('missing initials');

        const designation = DESIGNATIONS.find(d => d.toLowerCase() === designationInput.toLowerCase());
        if (!designation) rowErrors.push(`designation must be one of: ${DESIGNATIONS.join(', ')}`);

        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) rowErrors.push('invalid email');

        const phone = phoneDigits.slice(-10);
        if (phoneDigits && phone.length !== 10) rowErrors.push('phone must have 10 digits');

        let isActive = true;
        if (['no', 'n', 'false', 'inactive', '0'].includes(activeInput)) isActive = false;
        else if (activeInput && !['yes', 'y', 'true', 'active', '1'].includes(activeInput)) rowErrors.push('Active must be Yes or No');

        if (initials) {
            if (seenInitials[initials]) rowErrors.push(`initials ${initials} repeat row ${seenInitials[initials]}`);
            else seenInitials[initials] = rowNumber;
        }

        if (rowErrors.length > 0) {
            errors.push({ row: rowNumber, msg: rowErrors.join('; ') });
        } else {
            faculty.push({ rowNumber, name, initials, designation, email, phone, isActive });
        }
    });

    return { faculty, errors };
};

// @desc    Import a department's full faculty list from Excel rows.
//          Rows matching an existing faculty member (same initials) replace them,
//          new rows are added, and faculty missing from the file are removed.
//          With apply=false only a preview of the changes is returned.
// @route   POST /api/faculty/import
// @access  Private/Admin
exports.importDepartmentFaculty = async (req, res) => {
    try {
        const { department, rows, apply } = req.body;

        if (!OFFICIAL_DEPARTMENTS.includes(department)) {
            return res.status(400).json({ msg: 'Please choose a department from the list' });
        }
        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({ msg: 'The file has no faculty rows' });
        }

        const { faculty: incoming, errors } = validateImportRows(rows);
        const existing = await Faculty.find({ department }).lean();

        // Match by initials; keep the matched record's _id so duties stay linked
        const unmatched = [...existing];
        const plan = incoming.map(row => {
            const index = unmatched.findIndex(f => (f.initials || '').toUpperCase() === row.initials);
            const match = index === -1 ? null : unmatched.splice(index, 1)[0];
            return { row, match };
        });

        const summary = {
            added: plan.filter(p => !p.match).map(p => p.row.name),
            replaced: plan.filter(p => p.match).map(p => p.row.name),
            removed: unmatched.map(f => f.name),
            errors
        };

        if (!apply) return res.json({ preview: true, ...summary });

        if (errors.length > 0) {
            return res.status(400).json({ msg: 'Fix the errors in the file before importing', ...summary });
        }

        const ops = plan.map(({ row, match }) => {
            const fields = {
                name: row.name,
                initials: row.initials,
                designation: row.designation,
                department,
                email: row.email,
                phone: row.phone,
                isActive: row.isActive
            };
            return match
                ? { updateOne: { filter: { _id: match._id }, update: { $set: fields } } }
                : { insertOne: { document: { ...fields, totalAllotments: 0, duties: [] } } };
        });
        if (unmatched.length > 0) {
            ops.push({ deleteMany: { filter: { _id: { $in: unmatched.map(f => f._id) } } } });
        }

        await Faculty.bulkWrite(ops);
        await ensureDepartment(department);

        res.json({ preview: false, ...summary });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Add or remove duties by hand for an academic year (e.g. an exam held
//          before the software). count is + to add duties, - to remove.
// @route   POST /api/faculty/:id/adjustments   body: { academicYear, count, reason }
// @access  Private/Admin
exports.addAdjustment = async (req, res) => {
    try {
        const academicYear = String(req.body.academicYear || '').trim();
        const count = parseInt(req.body.count, 10);
        const reason = String(req.body.reason || '').trim().slice(0, 200);
        if (!/^\d{4}-\d{2}$/.test(academicYear)) return res.status(400).json({ msg: 'Choose the academic year' });
        if (!Number.isInteger(count) || count === 0 || Math.abs(count) > 100) return res.status(400).json({ msg: 'Enter how many duties to add or remove' });
        if (!reason) return res.status(400).json({ msg: 'Enter a reason, e.g. the exam these duties are from' });

        const faculty = await Faculty.findByIdAndUpdate(
            req.params.id,
            { $push: { adjustments: { academicYear, count, reason } } },
            { new: true }
        );
        if (!faculty) return res.status(404).json({ msg: 'Faculty not found' });
        await require('./allocationController').syncFacultyDuties();
        res.json(await Faculty.findById(req.params.id));
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Remove one manual adjustment
// @route   DELETE /api/faculty/:id/adjustments/:adjId
// @access  Private/Admin
exports.removeAdjustment = async (req, res) => {
    try {
        const faculty = await Faculty.findByIdAndUpdate(
            req.params.id,
            { $pull: { adjustments: { _id: req.params.adjId } } },
            { new: true }
        );
        if (!faculty) return res.status(404).json({ msg: 'Faculty not found' });
        await require('./allocationController').syncFacultyDuties();
        res.json(await Faculty.findById(req.params.id));
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};
