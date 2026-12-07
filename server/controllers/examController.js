const Exam = require('../models/Exam');
const SessionData = require('../models/SessionData');
const { syncFacultyDuties } = require('./allocationController');

const listWithStats = async () => {
    const exams = await Exam.find().sort({ createdAt: -1 }).lean();
    const stats = await SessionData.aggregate([
        { $group: { _id: '$examId', sessions: { $sum: 1 }, firstDate: { $min: '$date' }, lastDate: { $max: '$date' } } }
    ]);
    const byExam = Object.fromEntries(stats.map(s => [String(s._id), s]));
    return exams.map(e => {
        const s = byExam[String(e._id)] || {};
        return { ...e, sessions: s.sessions || 0, firstDate: s.firstDate || null, lastDate: s.lastDate || null };
    });
};

// @desc    List exams, newest first, with session counts and date range
// @route   GET /api/exams
// @access  Private
exports.getExams = async (req, res) => {
    try {
        res.json(await listWithStats());
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Start a new exam; the current active exam is archived (its duties still count)
// @route   POST /api/exams
// @access  Private/Admin
exports.createExam = async (req, res) => {
    try {
        const { name, type, academicYear } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ msg: 'Enter a name for the exam' });
        if (!Exam.EXAM_TYPES.includes(type)) return res.status(400).json({ msg: 'Choose the exam type' });
        if (!/^\d{4}-\d{2}$/.test(academicYear || '')) return res.status(400).json({ msg: 'Choose the academic year' });

        await Exam.updateMany({ status: 'active' }, { $set: { status: 'archived' } });
        const exam = await Exam.create({ name: name.trim(), type, academicYear, status: 'active' });
        await syncFacultyDuties();

        res.json({ exam, exams: await listWithStats() });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Rename an exam
// @route   PATCH /api/exams/:id
// @access  Private/Admin
exports.renameExam = async (req, res) => {
    try {
        const name = (req.body.name || '').trim();
        if (!name) return res.status(400).json({ msg: 'Enter a name for the exam' });
        const exam = await Exam.findByIdAndUpdate(req.params.id, { $set: { name } }, { new: true });
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        await syncFacultyDuties();
        res.json({ exam, exams: await listWithStats() });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Make an archived exam active again (the current active exam is archived)
// @route   POST /api/exams/:id/activate
// @access  Private/Admin
exports.activateExam = async (req, res) => {
    try {
        const exam = await Exam.findById(req.params.id);
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        await Exam.updateMany({ status: 'active', _id: { $ne: exam._id } }, { $set: { status: 'archived' } });
        exam.status = 'active';
        await exam.save();
        await syncFacultyDuties();
        res.json({ exam, exams: await listWithStats() });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};
