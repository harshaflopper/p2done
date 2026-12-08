// One-time migration for multiple exams (safe to run again):
//   1. Drops the old unique index (date, session) so each exam can have its own sessions
//   2. Puts saved allotments that have no exam into one exam (only if there are any)
//   3. Creates the (examId, date, session) index and recounts faculty duties
//   Also drops any auto-delete (TTL) index on saved allotments
//
// Dry run (default, changes nothing):  node scripts/migrateExams.js
// Apply the changes:                    node scripts/migrateExams.js --apply
// Name the exam for old allotments:     --name "Odd sem end" --year 2026-27
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Exam = require('../models/Exam');
const AcademicYear = require('../models/AcademicYear');

const apply = process.argv.includes('--apply');
const arg = (flag, fallback) => {
    const i = process.argv.indexOf(flag);
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const run = async () => {
    const options = process.env.MONGODB_DB_NAME ? { dbName: process.env.MONGODB_DB_NAME } : {};
    await mongoose.connect(process.env.MONGODB_URI, options);
    const db = mongoose.connection.db;
    const sessions = db.collection('sessiondatas');

    console.log(`${apply ? '=== APPLYING CHANGES ===' : '=== DRY RUN (no changes) ==='} database: ${db.databaseName}`);

    // 1. Old index
    const indexes = await sessions.indexes();
    if (indexes.some(i => i.name === 'date_1_session_1')) {
        console.log('  drop index date_1_session_1 (one exam only)');
        if (apply) await sessions.dropIndex('date_1_session_1');
    }

    // Saved allotments must never auto-delete. The test branch's model still declares
    // a 180-day TTL and recreates it when that server starts on this database.
    for (const index of indexes.filter(i => i.expireAfterSeconds !== undefined)) {
        console.log(`  drop auto-delete index "${index.name}" (${index.expireAfterSeconds / 86400} days)`);
        if (apply) await sessions.dropIndex(index.name);
    }

    // 2. Allotments without an exam
    const orphanCount = await sessions.countDocuments({ examId: { $exists: false } });
    if (orphanCount > 0) {
        const name = arg('--name', 'Earlier exam');
        const academicYear = arg('--year', '2026-27');
        console.log(`  ${orphanCount} saved sessions have no exam -> new exam "${name}" in ${academicYear}`);
        if (apply) {
            const exam = await Exam.create({ name, academicYear });
            await sessions.updateMany({ examId: { $exists: false } }, { $set: { examId: exam._id } });
        }
    } else {
        console.log('  no saved sessions without an exam');
    }

    // Fields from the earlier one-active-exam design are no longer used
    const oldFields = await db.collection('exams').countDocuments({ $or: [{ status: { $exists: true } }, { type: { $exists: true } }] });
    if (oldFields > 0) {
        console.log(`  remove old status/type fields from ${oldFields} exam(s)`);
        if (apply) await db.collection('exams').updateMany({}, { $unset: { status: '', type: '' } });
    }

    // Every exam's academic year has a year record
    for (const label of await Exam.find().distinct('academicYear')) {
        if (!(await AcademicYear.exists({ label }))) {
            console.log(`  add academic year ${label}`);
            if (apply) await AcademicYear.create({ label });
        }
    }

    // 3. New index and duty recount
    if (!indexes.some(i => i.name === 'examId_1_date_1_session_1')) {
        console.log('  create index examId_1_date_1_session_1');
        if (apply) await sessions.createIndex({ examId: 1, date: 1, session: 1 }, { unique: true, name: 'examId_1_date_1_session_1' });
    }
    if (apply) {
        const { syncFacultyDuties } = require('../controllers/allocationController');
        await syncFacultyDuties();
        console.log('  faculty duties recounted');
    }

    console.log(apply ? 'Done.' : 'Dry run finished. Re-run with --apply to make these changes.');
    await mongoose.disconnect();
};

run().catch(err => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
