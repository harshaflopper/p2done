const Exam = require('../models/Exam');
const AcademicYear = require('../models/AcademicYear');
const Faculty = require('../models/Faculty');
const SessionData = require('../models/SessionData');
const User = require('../models/User');
const { syncFacultyDuties } = require('./allocationController');
const { examStats, withStatus } = require('../utils/examHelper');
const { OFFICIAL_DEPARTMENTS } = require('../config/departments');

const YEAR_PATTERN = /^\d{4}-\d{2}$/;
// A date as YYYY-MM-DD, or '' when missing or malformed
const cleanDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
const nextYearLabel = (label) => {
    const start = parseInt(label.slice(0, 4), 10) + 1;
    return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};
// Academic year that starts this June (or last June before June)
const currentYearGuess = () => {
    const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const start = now.getUTCMonth() >= 5 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};

const listYears = async () => {
    const saved = await AcademicYear.find().distinct('label');
    const counts = await Exam.aggregate([{ $group: { _id: '$academicYear', exams: { $sum: 1 } } }]);
    const byYear = Object.fromEntries(counts.map(c => [c._id, c.exams]));
    const labels = [...new Set([...saved, ...Object.keys(byYear)])].sort().reverse();
    return labels.map(label => ({ label, exams: byYear[label] || 0 }));
};

const listExams = async (year) => {
    const exams = await Exam.find(year ? { academicYear: year } : {}).lean();
    const stats = await examStats(exams.map(e => e._id));
    return exams
        .map(e => withStatus(e, stats))
        // By date; exams without dates (planned) last, newest first among them
        .sort((a, b) => (a.firstDate || '9999').localeCompare(b.firstDate || '9999') || String(b.createdAt).localeCompare(String(a.createdAt)));
};

const fail = (res, err) => {
    console.error(err.message);
    res.status(500).send('Server Error');
};

// @desc    Academic years, newest first, with the number of exams in each
// @route   GET /api/years
// @access  Private
exports.getYears = async (req, res) => {
    try {
        res.json(await listYears());
    } catch (err) { fail(res, err); }
};

// @desc    Start an academic year: the given label, or the one after the latest
// @route   POST /api/years
// @access  Private/Admin
exports.createYear = async (req, res) => {
    try {
        let label = (req.body.label || '').trim();
        if (!label) {
            const years = await listYears();
            label = years.length ? nextYearLabel(years[0].label) : currentYearGuess();
        }
        if (!YEAR_PATTERN.test(label)) return res.status(400).json({ msg: 'Use a year like 2026-27' });
        await AcademicYear.updateOne({ label }, { $setOnInsert: { label } }, { upsert: true });
        await syncFacultyDuties();
        res.json({ label, years: await listYears() });
    } catch (err) { fail(res, err); }
};

// @desc    Exams of one academic year (?year=2026-27), or all, with status and dates
// @route   GET /api/exams
// @access  Private
exports.getExams = async (req, res) => {
    try {
        res.json(await listExams(req.query.year));
    } catch (err) { fail(res, err); }
};

// @desc    Add an exam to an academic year; the name is typed by the user
// @route   POST /api/exams
// @access  Private/Admin
exports.createExam = async (req, res) => {
    try {
        const name = (req.body.name || '').trim();
        const academicYear = (req.body.academicYear || '').trim();
        if (!name) return res.status(400).json({ msg: 'Enter a name for the exam' });
        if (!YEAR_PATTERN.test(academicYear)) return res.status(400).json({ msg: 'Choose the academic year' });
        if (await Exam.exists({ academicYear, name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })) {
            return res.status(400).json({ msg: `${academicYear} already has an exam called ${name}` });
        }

        await AcademicYear.updateOne({ label: academicYear }, { $setOnInsert: { label: academicYear } }, { upsert: true });
        const exam = await Exam.create({ name, academicYear });
        res.json({ exam: withStatus(exam.toObject()), exams: await listExams(academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Rename an exam
// @route   PATCH /api/exams/:id
// @access  Private/Admin
exports.renameExam = async (req, res) => {
    try {
        const name = (req.body.name || '').trim();
        if (!name) return res.status(400).json({ msg: 'Enter a name for the exam' });
        const exam = await Exam.findByIdAndUpdate(req.params.id, { $set: { name } }, { new: true }).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        await syncFacultyDuties();
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Set the exam wording printed in the department report heading ('' = the usual wording)
// @route   PUT /api/exams/:id/report-title   body: { reportTitle }
// @access  Private/Admin
exports.setReportTitle = async (req, res) => {
    try {
        const reportTitle = String(req.body.reportTitle || '').trim().slice(0, 80);
        const exam = await Exam.findByIdAndUpdate(req.params.id, { $set: { reportTitle } }, { new: true }).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Replace the exam's room list, in the order rooms are filled ([] = built-in list)
// @route   PUT /api/exams/:id/rooms   body: { roomList: ['GJCB101', ...] }
// @access  Private/Admin
exports.setRoomList = async (req, res) => {
    try {
        const exam = await Exam.findById(req.params.id).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        const stats = await examStats([exam._id]);
        if (!withStatus(exam, stats).editable) {
            return res.status(403).json({ msg: `${exam.name} is completed and read-only. Unlock it on the Home page to change it.` });
        }
        const input = Array.isArray(req.body.roomList) ? req.body.roomList : [];
        const roomList = [...new Set(input.map(r => String(r || '').trim().slice(0, 20)).filter(Boolean))].slice(0, 200);
        await Exam.updateOne({ _id: exam._id }, { $set: { roomList } });
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Unlock or lock again a completed exam
// @route   POST /api/exams/:id/unlock, POST /api/exams/:id/lock
// @access  Private/Admin
const setUnlocked = (unlocked) => async (req, res) => {
    try {
        const exam = await Exam.findByIdAndUpdate(req.params.id, { $set: { unlocked } }, { new: true }).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};
exports.unlockExam = setUnlocked(true);
exports.lockExam = setUnlocked(false);

// @desc    Delete an exam (admin password). One with saved allotments also loses
//          them, and the duties they gave are removed from faculty counts.
// @route   DELETE /api/exams/:id   body: { password }
// @access  Private/Admin
exports.deleteExam = async (req, res) => {
    try {
        const exam = await Exam.findById(req.params.id).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        const stats = await examStats([exam._id]);
        const hasAllotments = !!stats[String(exam._id)];
        const user = await User.findById(req.user._id);
        const password = (req.body && req.body.password) || '';
        if (!password || !user || !(await user.matchPassword(password))) {
            return res.status(401).json({ msg: 'Wrong password. The exam was not deleted.' });
        }
        if (hasAllotments) await SessionData.deleteMany({ examId: exam._id });
        await Exam.deleteOne({ _id: exam._id });
        if (hasAllotments) await syncFacultyDuties();
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Replace the list of faculty on leave during an exam
// @route   PUT /api/exams/:id/leaves   body: { leaves: [{ facultyId, date, session, reason }] }
// @access  Private/Admin
exports.setLeaves = async (req, res) => {
    try {
        const exam = await Exam.findById(req.params.id).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        const stats = await examStats([exam._id]);
        if (!withStatus(exam, stats).editable) {
            return res.status(403).json({ msg: `${exam.name} is completed and read-only. Unlock it on the Home page to change it.` });
        }
        const input = Array.isArray(req.body.leaves) ? req.body.leaves : [];
        const seen = new Set();
        const leaves = [];
        for (const l of input) {
            const facultyId = String(l.facultyId || '');
            const date = String(l.date || '');
            const session = ['morning', 'afternoon'].includes(l.session) ? l.session : 'both';
            if (!facultyId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
            const key = `${facultyId}|${date}|${session}`;
            if (seen.has(key)) continue;
            seen.add(key);
            leaves.push({ facultyId, date, session, reason: String(l.reason || '').trim().slice(0, 200) });
        }
        await Exam.updateOne({ _id: exam._id }, { $set: { leaves } });
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Replace the department rules of an exam (exclude a department, or limit it per session)
// @route   PUT /api/exams/:id/dept-rules   body: { deptRules: [{ department, mode, max, reason }] }
// @access  Private/Admin
exports.setDeptRules = async (req, res) => {
    try {
        const exam = await Exam.findById(req.params.id).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        const stats = await examStats([exam._id]);
        if (!withStatus(exam, stats).editable) {
            return res.status(403).json({ msg: `${exam.name} is completed and read-only. Unlock it on the Home page to change it.` });
        }
        const input = Array.isArray(req.body.deptRules) ? req.body.deptRules : [];
        const known = new Set([...OFFICIAL_DEPARTMENTS, ...(await Faculty.distinct('department'))]);
        const byDept = new Map(); // one rule per department, the last one wins
        for (const r of input) {
            const department = String(r.department || '').trim();
            if (!known.has(department)) continue;
            const mode = r.mode === 'exclude' ? 'exclude' : r.mode === 'limit' ? 'limit' : null;
            if (!mode) continue;
            const max = Math.min(50, Math.max(1, parseInt(r.max, 10) || 1));
            let from = cleanDate(r.from), to = cleanDate(r.to);
            if (from && to && from > to) [from, to] = [to, from];
            byDept.set(department, { department, mode, max, from, to, reason: String(r.reason || '').trim().slice(0, 200) });
        }
        await Exam.updateOne({ _id: exam._id }, { $set: { deptRules: [...byDept.values()] } });
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Replace the approved faculty requests of an exam
// @route   PUT /api/exams/:id/requests   body: { facultyRequests: [{ facultyId, from, to, semesters, reason }] }
// @access  Private/Admin
exports.setFacultyRequests = async (req, res) => {
    try {
        const exam = await Exam.findById(req.params.id).lean();
        if (!exam) return res.status(404).json({ msg: 'Exam not found' });
        const stats = await examStats([exam._id]);
        if (!withStatus(exam, stats).editable) {
            return res.status(403).json({ msg: `${exam.name} is completed and read-only. Unlock it on the Home page to change it.` });
        }
        const input = Array.isArray(req.body.facultyRequests) ? req.body.facultyRequests : [];
        const ids = new Set((await Faculty.find({}, '_id').lean()).map(f => String(f._id)));
        const byPerson = new Map(); // one request per person, the last one wins
        for (const r of input) {
            const facultyId = String(r.facultyId || '');
            if (!ids.has(facultyId)) continue;
            let from = cleanDate(r.from), to = cleanDate(r.to);
            if (from && to && from > to) [from, to] = [to, from];
            const semesters = [...new Set((Array.isArray(r.semesters) ? r.semesters : []).map(Number).filter(n => n >= 1 && n <= 8))].sort();
            if (!from && !to && semesters.length === 0) continue; // nothing to apply
            byPerson.set(facultyId, { facultyId, from, to, semesters, reason: String(r.reason || '').trim().slice(0, 200) });
        }
        await Exam.updateOne({ _id: exam._id }, { $set: { facultyRequests: [...byPerson.values()] } });
        res.json({ exams: await listExams(exam.academicYear) });
    } catch (err) { fail(res, err); }
};

// @desc    Duties per faculty for each exam of a year, with the year total
// @route   GET /api/years/:label/summary
// @access  Private
exports.getYearSummary = async (req, res) => {
    try {
        const year = req.params.label;
        const exams = await listExams(year);
        const faculty = await Faculty.find({}, { name: 1, initials: 1, department: 1, designation: 1, isActive: 1, duties: 1, adjustments: 1 }).lean();

        const rows = faculty.map(f => {
            const counts = {};
            (f.duties || []).filter(d => d.academicYear === year).forEach(d => {
                counts[d.examId] = (counts[d.examId] || 0) + 1;
            });
            // Duties added or removed by hand for this year
            const manual = (f.adjustments || []).filter(a => a.academicYear === year).reduce((s, a) => s + a.count, 0);
            const total = Object.values(counts).reduce((s, n) => s + n, 0) + manual;
            return { _id: f._id, name: f.name, initials: f.initials, department: f.department, designation: f.designation, isActive: f.isActive, counts, manual, total };
        }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

        res.json({ year, exams: exams.map(e => ({ _id: e._id, name: e.name })), rows });
    } catch (err) { fail(res, err); }
};
