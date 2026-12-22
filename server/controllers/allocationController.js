const SessionData = require('../models/SessionData');
const SessionConfig = require('../models/SessionConfig'); // Keeping for legacy or if needed, but SessionData supersedes it
const AllocationDetail = require('../models/AllocationDetail'); // Keeping for legacy reference or cleanup

const Faculty = require('../models/Faculty');
const Exam = require('../models/Exam');
const { debug } = require('../utils/logger');
const { resolveExam, currentAcademicYear } = require('../utils/examHelper');

// Helper to sync duties to Faculty profiles.
// duties: every duty in every exam, tagged with its exam.
// totalAllotments: duties in the current academic year (all exams of that year).
const syncFacultyDuties = async () => {
    try {
        const allSessions = await SessionData.find().lean();
        const allFaculty = await Faculty.find().lean();
        const exams = Object.fromEntries((await Exam.find().lean()).map(e => [String(e._id), e]));
        const countedYear = await currentAcademicYear();

        // Normalizer
        const normalize = (s) => (s || '').replace(/^dr\.|^prof\./i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

        // 1. Map normalized names/initials to Faculty IDs
        // Match allotted people by their faculty _id first (survives renames), then by name/initials
        const facultyIds = new Set(allFaculty.map(f => f._id.toString()));
        const facultyMap = {};
        allFaculty.forEach(f => {
            const id = f._id.toString();
            if (f.initials) facultyMap[normalize(f.initials)] = id;
            if (f.name) facultyMap[normalize(f.name)] = id;
        });

        // 2. Aggregate duties per faculty
        const facultyUpdates = {}; // { facultyId: { duties: [], count: 0 } }

        // Initialize for all faculty to ensure we clear old duties if they are removed
        allFaculty.forEach(f => {
            facultyUpdates[f._id.toString()] = { duties: [], count: 0 };
        });

        allSessions.forEach(doc => {
            const { date, session, data } = doc;
            const exam = exams[String(doc.examId)] || {};

            const processPerson = (person, role) => {
                if (!person.name && !person.initials) return;

                const normName = normalize(person.name);
                const normInitials = normalize(person.initials);

                // Try to find faculty ID
                const personId = person._id ? String(person._id) : '';
                const fid = facultyIds.has(personId) ? personId : (facultyMap[normName] || facultyMap[normInitials]);

                if (fid) {
                    facultyUpdates[fid].duties.push({
                        date,
                        session,
                        room: (person.room && person.room.trim() !== '') ? person.room.trim() : 'Unassigned',
                        role,
                        designation: person.designation || person.dept || '',
                        examId: exam._id ? String(exam._id) : '',
                        examName: exam.name || '',
                        academicYear: exam.academicYear || ''
                    });
                    if (exam.academicYear && exam.academicYear === countedYear) {
                        facultyUpdates[fid].count++;
                    }
                }
            };

            if (data.deputies) data.deputies.forEach(p => processPerson(p, 'Deputy'));
            if (data.invigilators) data.invigilators.forEach(p => processPerson(p, 'Invigilator'));
        });

        // Manual adjustments of the counted year
        allFaculty.forEach(f => {
            (f.adjustments || []).forEach(a => {
                if (a.academicYear === countedYear) facultyUpdates[f._id.toString()].count += a.count;
            });
        });

        // 3. Bulk Write Updates
        const ops = Object.keys(facultyUpdates).map(fid => ({
            updateOne: {
                filter: { _id: fid },
                update: {
                    $set: {
                        duties: facultyUpdates[fid].duties,
                        totalAllotments: facultyUpdates[fid].count
                    }
                }
            }
        }));

        if (ops.length > 0) {
            await Faculty.bulkWrite(ops);
            debug(`Synced duties for ${ops.length} faculty members.`);
        }

    } catch (err) {
        console.error('Error syncing faculty duties:', err);
        // Don't throw, just log. This is a side effect.
    }
};

// @desc    Save bulk allocations (SessionData Document Approach)
// @route   POST /api/allocations
// @access  Public
exports.saveAllocations = async (req, res) => {
    try {
        // password confirms the save; replaceAll (sent by the Allotment page) means the body is the
        // whole exam, so sessions left out of it are removed. The rest is date-keyed data.
        const { password, replaceAll, ...sessionData } = req.body;

        if (!password) {
            return res.status(400).json({ msg: 'Password is required to confirm allotment' });
        }

        // Middleware strips password, so re-fetch user
        const user = await require('../models/User').findById(req.user._id);
        if (password !== 'AUTO_SAVE_BYPASS') {
            if (!user || !(await user.matchPassword(password))) {
                return res.status(401).json({ msg: 'Invalid Password. Save failed.' });
            }
        }

        // Allotments are saved into the chosen exam (?examId=), which must still be editable
        const exam = await resolveExam(req);
        if (!exam) {
            return res.status(400).json({ msg: 'Choose an exam on the Home page first.' });
        }
        if (!exam.editable) {
            return res.status(403).json({ msg: `${exam.name} is completed and read-only. Unlock it on the Home page to change it.` });
        }

        debug('Saving sessions for dates:', Object.keys(sessionData).length);

        const ops = [];

        // Fetch existing data to preserve rooms if they exist
        const existingSessions = await SessionData.find({ examId: exam._id }).lean();
        const existingDataMap = {};
        existingSessions.forEach(doc => {
            if (!existingDataMap[doc.date]) existingDataMap[doc.date] = {};
            existingDataMap[doc.date][doc.session] = doc.data;
        });

        // Iterate and prepare bulk operations or individual upserts
        for (const date in sessionData) {
            // Skip if key is somehow not a date or if it's empty (though ...rest handles that mostly)
            if (typeof sessionData[date] !== 'object') continue;

            for (const session in sessionData[date]) {
                const data = sessionData[date][session];
                
                // PRESERVE EXISTING ROOMS
                if (existingDataMap[date] && existingDataMap[date][session]) {
                    const oldData = existingDataMap[date][session];
                    
                    // A new allotment that changed who is in the session gets fresh rooms: keeping the old
                    // rooms of only the people who stayed would leave the others blank.
                    const ids = list => (list || []).map(inv => String(inv._id)).sort().join();
                    const samePeople = ids(data.invigilators) === ids(oldData.invigilators);

                    if (data.invigilators && oldData.invigilators && (!replaceAll || samePeople)) {
                        const oldRoomMap = {};
                        oldData.invigilators.forEach(inv => {
                            if (inv._id && inv.room && inv.room !== 'Unassigned') {
                                oldRoomMap[inv._id] = inv.room;
                            }
                        });
                        
                        data.invigilators.forEach(inv => {
                            if (inv._id && oldRoomMap[inv._id] && (!inv.room || inv.room === 'Unassigned')) {
                                inv.room = oldRoomMap[inv._id];
                            }
                        });
                    }
                }

                ops.push({
                    updateOne: {
                        filter: { examId: exam._id, date, session },
                        update: {
                            $set: {
                                examId: exam._id,
                                date,
                                session,
                                data
                            }
                        },
                        upsert: true
                    }
                });
            }
        }

        if (ops.length > 0) {
            await SessionData.bulkWrite(ops);

            // A full re-allotment replaces the exam: drop days or sessions no longer in it
            if (replaceAll === true) {
                const kept = ops.map(op => ({ date: op.updateOne.filter.date, session: op.updateOne.filter.session }));
                await SessionData.deleteMany({ examId: exam._id, $nor: kept });
            }
        }

        // Trigger Sync
        await syncFacultyDuties();

        res.json({ msg: 'Allocations saved successfully (Document Mode)', stats: { sessions: ops.length }, examId: exam._id });

    } catch (err) {
        console.error('SessionData Save Error:', err);
        res.status(500).send(`Server Error: ${err.message}`);
    }
};

// @desc    Get all allocations (Reconstruct SessionData with Mobile Numbers)
// @route   GET /api/allocations
// @access  Public
exports.getAllAllocations = async (req, res) => {
    try {
        // Fetch all faculty from DB without field projection so Phone/mobile/contact properties are not stripped
        const facultyList = await require('../models/Faculty').find().lean();
        // Only the chosen exam (?examId=)
        const exam = await resolveExam(req);
        if (!exam) return res.json({});
        const docs = await SessionData.find({ examId: exam._id }).lean();


        const extractPhoneVal = (f) => f.Phone || f.phone || f.mobile || f.Mobile || f.contact || f.Contact || f.phone_no || f.mobile_no || '';
        const normalize = (s) => (s || '').replace(/^dr\.|^prof\./i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

        const facultyMap = {};
        const facultyById = {};
        facultyList.forEach(f => {
            const phoneStr = extractPhoneVal(f);
            const data = {
                phone: phoneStr,
                department: f.department || f.dept || '',
                name: f.name,
                initials: f.initials,
                designation: f.designation
            };
            facultyById[f._id.toString()] = data;
            if (f.initials) facultyMap[normalize(f.initials)] = data;
            if (f.name) facultyMap[normalize(f.name)] = data;
        });


        const sessionData = {};

        docs.forEach(doc => {
            if (!sessionData[doc.date]) {
                sessionData[doc.date] = {};
            }
            // Deep clone data to modify it
            const enrichedData = JSON.parse(JSON.stringify(doc.data));

            // Helper to inject info
            const injectInfo = (person) => {
                const normInitials = normalize(person.initials);
                const normName = normalize(person.name);

                // Match by faculty _id first; older records fall back to name/initials
                const byId = person._id ? facultyById[String(person._id)] : null;
                const info = byId || facultyMap[normName] || facultyMap[normInitials];

                if (byId) {
                    // Show the faculty member's current details even if they were edited after allotment
                    person.name = byId.name;
                    person.initials = byId.initials;
                    person.designation = byId.designation;
                }

                if (info) {
                    // Inject EVERY possible alias to be safe with exportUtils.js
                    person.phone = info.phone;
                    person.contact = info.phone;
                    person.mobile = info.phone;

                    person.dept = info.department;
                    person.department = info.department;
                } else {
                    debug('No faculty record matched an allotted person');
                }
            };

            // Inject Phone Numbers & Department (Deputies & Invigilators)
            if (enrichedData.deputies) {
                enrichedData.deputies.forEach(injectInfo);
            }
            if (enrichedData.invigilators) {
                enrichedData.invigilators.forEach(injectInfo);
            }

            sessionData[doc.date][doc.session] = enrichedData;
        });

        res.json(sessionData);

    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Clear one exam's allocations (?examId=); other exams are kept
// @route   DELETE /api/allocations
// @access  Private/Admin
exports.clearAllocations = async (req, res) => {
    try {
        const { password } = req.body;

        if (!password) {
            return res.status(400).json({ msg: 'Password is required to confirm deletion' });
        }

        // Middleware strips password, so re-fetch user with password
        const user = await require('../models/User').findById(req.user._id);

        if (!user || !(await user.matchPassword(password))) {
            return res.status(401).json({ msg: 'Invalid Password. Deletion failed.' });
        }

        const exam = await resolveExam(req);
        if (!exam) {
            return res.status(400).json({ msg: 'Choose an exam on the Home page first.' });
        }
        if (!exam.editable) {
            return res.status(403).json({ msg: `${exam.name} is completed and read-only. Unlock it on the Home page to clear it.` });
        }

        const result = await SessionData.deleteMany({ examId: exam._id });
        // Legacy collections are no longer used
        await AllocationDetail.deleteMany({});
        await SessionConfig.deleteMany({});

        // Recount duties so the other exams of the year still count
        await syncFacultyDuties();

        res.json({ msg: `Cleared ${result.deletedCount} sessions of ${exam.name}. Other exams are kept.` });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Get allocations for a specific faculty (Legacy/Search support)
// @route   GET /api/allocations/faculty/:id
// @access  Public
exports.getFacultyAllocations = async (req, res) => {
    try {
        const { id } = req.params;
        const faculty = await Faculty.findById(id);

        if (!faculty) {
            return res.status(404).json({ msg: 'Faculty not found' });
        }


        res.json(faculty.duties || []);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Search allocations (by name or initials)
// @route   GET /api/allocations/search
// @access  Public
exports.searchAllocations = async (req, res) => {
    try {
        const { q } = req.query;
        if (!q) return res.status(400).json({ msg: 'Query parameter q is required' });

        // Search inside the 'data' object using regex
        // We look for 'data.deputies.name', 'data.invigilators.name', etc.
        const regex = new RegExp(q, 'i');

        const docs = await SessionData.find({
            $or: [
                { 'data.deputies.name': regex },
                { 'data.invigilators.name': regex },
                { 'data.deputies.initials': regex },
                { 'data.invigilators.initials': regex }
            ]
        });

        // We need to flatten this to a list of allocations for the UI to display search results?
        // Or just return the sessions?
        // Legacy returned a list of allocation objects.
        const results = [];
        docs.forEach(doc => {
            const { deputies, invigilators } = doc.data;
            if (deputies) {
                deputies.forEach(d => {
                    if (d.name.match(regex) || (d.initials && d.initials.match(regex))) {
                        results.push({ ...d, date: doc.date, session: doc.session, role: 'Deputy' });
                    }
                });
            }
            if (invigilators) {
                invigilators.forEach(i => {
                    if (i.name.match(regex) || (i.initials && i.initials.match(regex))) {
                        results.push({ ...i, date: doc.date, session: doc.session, role: 'Invigilator' });
                    }
                });
            }
        });

        res.json(results);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

exports.syncFacultyDuties = syncFacultyDuties;
