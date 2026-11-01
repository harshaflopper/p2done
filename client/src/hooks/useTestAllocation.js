// Test Portal allocation.
// Same scoring approach as useExamAllocation (fewest duties first, consecutive-day
// penalty, random tie-breaker, department spread), with the test rules:
//   - 4 slots per day, no Deputy Superintendents (invigilators only)
//   - Professors: at most 1 duty in the whole test
//   - Associate Professors get 2 fewer duties than Assistant Professors
//   - At most 2 slots per person per day, never back-to-back

export const TEST_SLOTS = [
    { key: 's1', label: 'Slot 1', time: '08:30 - 10:30', half: 'am' },
    { key: 's2', label: 'Slot 2', time: '10:30 - 12:00', half: 'am' },
    { key: 's3', label: 'Slot 3', time: '02:00 - 03:30', half: 'pm' },
    { key: 's4', label: 'Slot 4', time: '03:45 - 05:15', half: 'pm' }
];

// Pairs of slots that run back-to-back on the same day
const ADJACENT = { s1: ['s2'], s2: ['s1'], s3: ['s4'], s4: ['s3'] };

const MAX_SLOTS_PER_DAY = 2;
const PROFESSOR_MAX_DUTIES = 1;
const ASSOCIATE_OFFSET = 2;

export const getDesignationGroup = (designation) => {
    const desig = (designation || '').toLowerCase().trim();
    if (desig.includes('associate') || desig.includes('assoc')) return 'ASSOCIATE';
    if (desig.includes('assistant') || desig.includes('asst')) return 'ASSISTANT';
    if (desig.includes('professor') || desig.includes('prof')) return 'PROFESSOR';
    return 'OTHER';
};

// Relievers use the same formula as the main Exam Allotment page
export const calculateRelievers = (rooms) => Math.ceil((rooms / 5) + (rooms * 0.1));

const previousDate = (dateStr) => {
    const date = new Date(dateStr);
    date.setDate(date.getDate() - 1);
    return date.toISOString().split('T')[0];
};

const toSnapshot = (f) => ({
    _id: f._id,
    name: f.name,
    initials: f.initials,
    designation: f.designation,
    department: f.department,
    phone: f.phone || ''
});

export const runTestAllocation = (config, dates, eligibleFaculty) => {
    const working = eligibleFaculty.map(f => ({
        ...f,
        group: getDesignationGroup(f.designation),
        totalAllotments: 0
    }));

    const deptSizes = {};
    working.forEach(f => {
        deptSizes[f.department] = (deptSizes[f.department] || 0) + 1;
    });

    // dayLog[date][facultyId] = [slotKeys worked that day]
    const dayLog = {};
    const allocations = {};
    const shortages = [];

    const sortedDates = [...dates].sort();

    sortedDates.forEach(date => {
        allocations[date] = {};
        dayLog[date] = {};
        const yesterday = dayLog[previousDate(date)] || {};

        TEST_SLOTS.forEach(slot => {
            const rooms = config[date]?.[slot.key]?.rooms || 0;
            const relievers = config[date]?.[slot.key]?.relievers || 0;
            const needed = rooms + relievers;
            allocations[date][slot.key] = [];
            if (needed === 0) return;

            // 1. Hard rules
            const candidates = working.filter(f => {
                if (f.group === 'PROFESSOR' && f.totalAllotments >= PROFESSOR_MAX_DUTIES) return false;
                const today = dayLog[date][f._id] || [];
                if (today.length >= MAX_SLOTS_PER_DAY) return false;
                if (today.some(s => ADJACENT[slot.key].includes(s))) return false;
                return true;
            });

            // 2. Score (lower is better). Associates carry a +2 duty offset so
            // they always sit 2 duties behind Assistant Professors.
            // Priority order: duty count (with offset) > Associates lose ties >
            // second slot today > yesterday/random. If the same-day penalty outweighed
            // a duty step, a fresh Associate would be picked over an Assistant's
            // second slot and the gap of 2 would collapse.
            candidates.forEach(f => {
                const isAssociate = f.group === 'ASSOCIATE';
                const effective = f.totalAllotments + (isAssociate ? ASSOCIATE_OFFSET : 0);
                let score = effective * 100000;
                if (isAssociate) score += 50000;
                if ((dayLog[date][f._id] || []).length > 0) score += 10000;
                if (yesterday[f._id]) score += 500;
                score += Math.random() * 900;
                f.score = score;
            });

            candidates.sort((a, b) => a.score - b.score);

            // 3. Select with the same department-spread logic as the main system
            const slotDeptCounts = {};
            const isDeptFull = (dept) => {
                const totalSize = deptSizes[dept] || 10;
                const maxAllocatable = Math.max(1, Math.ceil(totalSize * 0.65));
                return (slotDeptCounts[dept] || 0) >= maxAllocatable;
            };

            const selected = [];
            for (let i = 0; i < needed; i++) {
                if (candidates.length === 0) break;

                let chosenIndex = 0;
                if (isDeptFull(candidates[0].department)) {
                    const altIndex = candidates.findIndex(c => !isDeptFull(c.department));
                    if (altIndex > 0 && candidates[altIndex].score - candidates[0].score < 500) {
                        chosenIndex = altIndex;
                    }
                }

                const chosen = candidates[chosenIndex];
                selected.push(chosen);
                chosen.totalAllotments += 1;
                slotDeptCounts[chosen.department] = (slotDeptCounts[chosen.department] || 0) + 1;
                dayLog[date][chosen._id] = [...(dayLog[date][chosen._id] || []), slot.key];
                candidates.splice(chosenIndex, 1);
            }

            if (selected.length < needed) {
                shortages.push({ date, slot: slot.key, needed, filled: selected.length });
            }

            allocations[date][slot.key] = selected.map(toSnapshot);
        });
    });

    return { allocations, shortages };
};

// Counts duties per faculty ID from an allocations object
export const countDuties = (allocations) => {
    const counts = {};
    Object.values(allocations || {}).forEach(day => {
        Object.values(day || {}).forEach(list => {
            (list || []).forEach(p => {
                counts[p._id] = (counts[p._id] || 0) + 1;
            });
        });
    });
    return counts;
};
