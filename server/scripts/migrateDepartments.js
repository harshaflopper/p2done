// Data migration (safe to run again after a department is renamed in config/departments.js):
//   1. Renames faculty departments from the legacy names to the official names,
//      also inside saved allotments and exam department rules
//   2. Rebuilds the Department collection to exactly the official list
//   3. Drops the 180-day auto-delete (TTL) index on saved allotments
//
// Dry run (default, changes nothing):  node scripts/migrateDepartments.js
// Apply the changes:                    node scripts/migrateDepartments.js --apply
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { OFFICIAL_DEPARTMENTS, LEGACY_DEPARTMENT_MAP } = require('../config/departments');

const apply = process.argv.includes('--apply');

const run = async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    const db = mongoose.connection.db;
    const faculties = db.collection('faculties');
    const departments = db.collection('departments');
    const sessionDatas = db.collection('sessiondatas');

    console.log(apply ? '=== APPLYING CHANGES ===' : '=== DRY RUN (no changes) ===');

    // 1. Faculty department names
    const current = await faculties.aggregate([{ $group: { _id: '$department', n: { $sum: 1 } } }]).toArray();
    const unknown = [];
    for (const { _id: oldName, n } of current) {
        if (OFFICIAL_DEPARTMENTS.includes(oldName)) continue;
        const newName = LEGACY_DEPARTMENT_MAP[oldName];
        if (!newName) {
            unknown.push(`${oldName} (${n})`);
            continue;
        }
        console.log(`  rename ${n} faculty: "${oldName}" -> "${newName}"`);
        if (apply) await faculties.updateMany({ department: oldName }, { $set: { department: newName } });
    }
    if (unknown.length > 0) {
        console.log(`  NOT MAPPED, left unchanged: ${unknown.join(', ')}`);
    }

    // 1b. Saved allotments keep a copy of each person's department: rename those
    //     too, so reports and circulars show the new names
    const renames = Object.entries(LEGACY_DEPARTMENT_MAP).filter(([oldName]) => !OFFICIAL_DEPARTMENTS.includes(oldName));
    const oldNames = renames.map(([oldName]) => oldName);
    const renameOf = Object.fromEntries(renames);
    const staleSessions = await sessionDatas.find({
        $or: [
            { 'data.deputies.department': { $in: oldNames } }, { 'data.deputies.dept': { $in: oldNames } },
            { 'data.invigilators.department': { $in: oldNames } }, { 'data.invigilators.dept': { $in: oldNames } }
        ]
    }).toArray();
    console.log(`  saved sessions with an old department name: ${staleSessions.length}`);
    if (apply) {
        const fix = (p) => ({
            ...p,
            ...(renameOf[p.department] ? { department: renameOf[p.department] } : {}),
            ...(renameOf[p.dept] ? { dept: renameOf[p.dept] } : {})
        });
        for (const doc of staleSessions) {
            await sessionDatas.updateOne({ _id: doc._id }, {
                $set: {
                    'data.deputies': (doc.data.deputies || []).map(fix),
                    'data.invigilators': (doc.data.invigilators || []).map(fix)
                }
            });
        }
    }
    // Department rules saved on exams
    const exams = db.collection('exams');
    for (const [oldName, newName] of renames) {
        const n = await exams.countDocuments({ 'deptRules.department': oldName });
        if (n === 0) continue;
        console.log(`  rename department rule on ${n} exam(s): "${oldName}" -> "${newName}"`);
        if (apply) {
            await exams.updateMany({ 'deptRules.department': oldName },
                { $set: { 'deptRules.$[r].department': newName } }, { arrayFilters: [{ 'r.department': oldName }] });
        }
    }

    // 2. Department collection = official list
    const savedNames = await departments.distinct('name');
    const toRemove = savedNames.filter(name => !OFFICIAL_DEPARTMENTS.includes(name));
    const toAdd = OFFICIAL_DEPARTMENTS.filter(name => !savedNames.includes(name));
    console.log(`  department records: remove ${toRemove.length}, add ${toAdd.length} (${toAdd.join(', ')})`);
    if (apply) {
        await departments.deleteMany({ name: { $in: toRemove } });
        for (const name of toAdd) {
            await departments.updateOne({ name }, { $setOnInsert: { name, createdAt: new Date(), updatedAt: new Date() } }, { upsert: true });
        }
    }

    // 3. Saved allotments must not expire
    const ttlIndexes = (await sessionDatas.indexes()).filter(index => index.expireAfterSeconds !== undefined);
    for (const index of ttlIndexes) {
        console.log(`  drop auto-delete index "${index.name}" (expires after ${index.expireAfterSeconds / 86400} days)`);
        if (apply) await sessionDatas.dropIndex(index.name);
    }

    console.log(apply ? 'Done.' : 'Dry run finished. Re-run with --apply to make these changes.');
    await mongoose.disconnect();
};

run().catch(err => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
