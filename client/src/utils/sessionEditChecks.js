// Helpers for Edit Session Allotment: swapping, replacing with a free faculty
// member, and checking that a change does not create a duty clash.
// sessionData shape: { date: { morning|afternoon: { deputies: [], invigilators: [] } } }

import { deptRuleAllows, ruleActiveOn, requestAllows, sessionSemesters } from './examUtils';

const SESSIONS = ['morning', 'afternoon'];
const listKeyFor = (role) => (role === 'Deputy' ? 'deputies' : 'invigilators');

const normalize = (s) => (s || '').replace(/^dr\.|^prof\./i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

// Identity of a person across sessions: faculty _id when present, otherwise the name
export const personKey = (p) => (p?._id ? String(p._id) : `name:${normalize(p?.name)}`);

export const isTrueProfessor = (designation) => {
    const d = (designation || '').toLowerCase();
    return d.includes('professor') && !d.includes('assistant') && !d.includes('associate');
};

const peopleIn = (data, date, session) => {
    const s = data[date]?.[session];
    return s ? [...(s.deputies || []), ...(s.invigilators || [])] : [];
};

// { personKey: number of duties } across every loaded date and session
export const countDuties = (data) => {
    const counts = {};
    Object.keys(data).forEach(date => SESSIONS.forEach(session => {
        peopleIn(data, date, session).forEach(p => {
            const key = personKey(p);
            counts[key] = (counts[key] || 0) + 1;
        });
    }));
    return counts;
};

// Swap two duty slots; each slot keeps its room and serial number
export const applySwap = (data, src, tgt) => {
    const updated = JSON.parse(JSON.stringify(data));
    const srcList = updated[src.date][src.session][listKeyFor(src.role)];
    const tgtList = updated[tgt.date][tgt.session][listKeyFor(tgt.role)];
    const srcPerson = srcList[src.index];
    const tgtPerson = tgtList[tgt.index];

    srcList[src.index] = { ...tgtPerson, room: srcPerson.room || '', slNo: srcPerson.slNo || src.index + 1 };
    tgtList[tgt.index] = { ...srcPerson, room: tgtPerson.room || '', slNo: tgtPerson.slNo || tgt.index + 1 };
    return updated;
};

// Put a faculty member from the directory into a slot; the slot keeps its room and serial number
export const applyReplace = (data, src, faculty) => {
    const updated = JSON.parse(JSON.stringify(data));
    const list = updated[src.date][src.session][listKeyFor(src.role)];
    const old = list[src.index];
    list[src.index] = {
        _id: faculty._id,
        name: faculty.name,
        initials: faculty.initials,
        designation: faculty.designation,
        department: faculty.department,
        dept: faculty.department,
        email: faculty.email || '',
        phone: faculty.phone || '',
        isActive: faculty.isActive,
        room: old.room || '',
        slNo: old.slNo || src.index + 1
    };
    return updated;
};

// Checks the given people on the given dates after a change.
// Returns [{ level: 'error' | 'warn', text }]; errors must block the change.
export const findClashes = (data, people, dates) => {
    const issues = [];
    people.forEach(person => {
        const key = personKey(person);
        [...new Set(dates)].forEach(date => {
            const working = SESSIONS.filter(session => {
                const count = peopleIn(data, date, session).filter(p => personKey(p) === key).length;
                if (count > 1) {
                    issues.push({ level: 'error', text: `${person.name} would be on duty twice in ${date} ${session.toUpperCase()}.` });
                }
                return count > 0;
            });
            if (working.length === 2) {
                issues.push({ level: 'warn', text: `${person.name} would have both AM and PM duty on ${date}.` });
            }
            // Same rule the main allotment follows: avoid duty on back-to-back calendar days
            if (working.length > 0) {
                [shiftDate(date, -1), shiftDate(date, 1)].forEach(otherDate => {
                    const worksOtherDay = SESSIONS.some(session => peopleIn(data, otherDate, session).some(p => personKey(p) === key));
                    if (worksOtherDay) {
                        const pair = [date, otherDate].sort();
                        issues.push({ level: 'warn', text: `${person.name} would be on duty on consecutive days (${pair[0]} and ${pair[1]}).` });
                    }
                });
            }
        });
    });
    // The same consecutive-day pair can be found from both of its dates
    return issues.filter((issue, index) => issues.findIndex(other => other.text === issue.text) === index);
};

// 'YYYY-MM-DD' moved by a number of calendar days
const shiftDate = (dateStr, days) => {
    const d = new Date(`${dateStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().split('T')[0];
};

// Faculty from the directory who can take a slot: active, right role, not already in that session,
// not on leave and not blocked by the exam's department rules.
// Sorted so those free all day and with fewest duties come first.
// replacing: the person now in the slot (they leave it, so they do not count toward a department limit)
// requests: { facultyId: { from, to, semesters } } approved faculty requests of the exam
export const freeFacultyFor = (data, allFaculty, date, session, role, leaves = [], deptRules = {}, replacing = null, requests = {}) => {
    const semester = sessionSemesters(data[date]?.[session]?.examInfo);
    const sessionPeople = peopleIn(data, date, session);
    const inSession = new Set(sessionPeople.map(personKey));
    const leavingIndex = replacing ? sessionPeople.findIndex(p => personKey(p) === personKey(replacing)) : -1;
    const staying = sessionPeople.filter((_, i) => i !== leavingIndex);
    const otherSession = session === 'morning' ? 'afternoon' : 'morning';
    const inOtherSession = new Set(peopleIn(data, date, otherSession).map(personKey));
    const counts = countDuties(data);
    const wantProfessor = role === 'Deputy';

    return allFaculty
        .filter(f => f.isActive && isTrueProfessor(f.designation) === wantProfessor)
        // Not those on leave in this session
        .filter(f => !leaves.some(l => l.facultyId === f._id && l.date === date && (l.session === 'both' || l.session === session)))
        // Not those whose department is excluded from this exam or already at its limit in this session
        .filter(f => deptRuleAllows(deptRules, f.department, staying, date))
        // Not those whose approved request rules out this date or this semester
        .filter(f => requestAllows(requests[f._id], date, semester))
        .map(f => {
            const key = personKey(f);
            const nameKey = `name:${normalize(f.name)}`;
            return {
                faculty: f,
                // Older allotments may only carry the name, so check both identities
                busyThisSession: inSession.has(key) || inSession.has(nameKey),
                busyOtherSession: inOtherSession.has(key) || inOtherSession.has(nameKey),
                duties: (counts[key] || 0) + (key !== nameKey ? counts[nameKey] || 0 : 0)
            };
        })
        .filter(c => !c.busyThisSession)
        .sort((a, b) =>
            Number(a.busyOtherSession) - Number(b.busyOtherSession) ||
            a.duties - b.duties ||
            a.faculty.name.localeCompare(b.faculty.name)
        );
};

// Department rules broken in the given sessions: [{ level: 'error', text }]
// sessions: [{ date, session }]
export const deptRuleIssues = (data, deptRules, sessions) => {
    const issues = [];
    const seen = new Set();
    sessions.forEach(({ date, session }) => {
        const key = `${date}|${session}`;
        if (seen.has(key)) return;
        seen.add(key);
        const counts = {};
        peopleIn(data, date, session).forEach(p => {
            const dept = p.department || p.dept;
            if (dept) counts[dept] = (counts[dept] || 0) + 1;
        });
        Object.entries(counts).forEach(([dept, n]) => {
            const rule = deptRules?.[dept];
            if (!rule || !ruleActiveOn(rule, date)) return;
            if (rule.mode === 'exclude') {
                issues.push({ level: 'error', text: `${dept} is not in this exam (department rule), but has ${n} on duty in ${date} ${session.toUpperCase()}.` });
            } else if (n > (rule.max || 1)) {
                issues.push({ level: 'error', text: `${dept} may have at most ${rule.max || 1} per session, but would have ${n} in ${date} ${session.toUpperCase()}.` });
            }
        });
    });
    return issues;
};

// People placed in a session their approved request rules out: [{ level: 'error', text }]
export const requestIssues = (data, requests, sessions) => {
    const issues = [];
    const seen = new Set();
    sessions.forEach(({ date, session }) => {
        const key = `${date}|${session}`;
        if (seen.has(key)) return;
        seen.add(key);
        const semester = sessionSemesters(data[date]?.[session]?.examInfo);
        peopleIn(data, date, session).forEach(p => {
            if (p._id && !requestAllows(requests?.[p._id], date, semester)) {
                issues.push({ level: 'error', text: `${p.name} has an approved request that rules out ${date} ${session.toUpperCase()}.` });
            }
        });
    });
    return issues;
};
