// Helpers for academic years and exams

// Names offered while typing a new exam's name (anything else can be typed too)
export const EXAM_NAME_SUGGESTIONS = ['Odd sem end', 'Even sem end', 'Summer sem end'];

export const STATUS_LABELS = {
    planned: 'Planned',
    in_progress: 'In progress',
    completed: 'Completed'
};

export const STATUS_STYLES = {
    planned: 'bg-amber-50 text-amber-800 border-amber-400',
    in_progress: 'bg-retro-blue/15 text-retro-dark border-retro-blue',
    completed: 'bg-slate-100 text-slate-600 border-slate-300'
};

const formatShort = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// "1 Dec to 20 Dec" or "No dates yet"
export const examDateRange = (exam) => (exam?.firstDate
    ? (exam.firstDate === exam.lastDate ? formatShort(exam.firstDate) : `${formatShort(exam.firstDate)} to ${formatShort(exam.lastDate)}`)
    : 'No dates yet');

// Academic year running today (June to May), e.g. '2026-27'
export const todaysAcademicYear = () => {
    const now = new Date();
    const start = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
    return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};

// Duties added or removed by hand for one academic year
export const manualDuties = (f, academicYear) =>
    (f.adjustments || []).filter(a => a.academicYear === academicYear).reduce((s, a) => s + a.count, 0);

// Duties a faculty member already has in the same academic year outside this exam
// (other exams plus manual adjustments): { facultyId: count }.
// Used so fairness carries across the whole year.
export const yearBaseline = (faculty, exam) => {
    const counts = {};
    if (!exam) return counts;
    faculty.forEach(f => {
        const n = (f.duties || []).filter(d => d.academicYear === exam.academicYear && d.examId && d.examId !== exam._id).length
            + manualDuties(f, exam.academicYear);
        if (n !== 0) counts[f._id] = Math.max(0, n);
    });
    return counts;
};

// Leave: is this faculty member away on this date and session of the exam?
export const isOnLeave = (leaves, facultyId, date, session) => (leaves || []).some(l =>
    l.facultyId === facultyId && l.date === date && (l.session === 'both' || l.session === session));

export const LEAVE_SESSION_LABELS = { both: 'Full day', morning: 'AM only', afternoon: 'PM only' };

// Department rules of an exam as { department: { mode: 'exclude' | 'limit', max, from, to } }
export const deptRuleMap = (exam) => Object.fromEntries((exam?.deptRules || []).map(r => [r.department, r]));

// A rule with a date range (from/to, YYYY-MM-DD, either may be empty) only applies inside it
export const ruleActiveOn = (rule, date) => !date || ((!rule.from || date >= rule.from) && (!rule.to || date <= rule.to));

// Can one more person from this department be put into a session on `date` that already
// has `peopleInSession`? 'exclude' never; 'limit' only below the maximum.
export const deptRuleAllows = (rules, department, peopleInSession = [], date = null) => {
    const rule = rules?.[department];
    if (!rule || !ruleActiveOn(rule, date)) return true;
    if (rule.mode === 'exclude') return false;
    const already = peopleInSession.filter(p => (p.department || p.dept) === department).length;
    return already < (rule.max || 1);
};

const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// "1 Jan to 15 Jan", "from 1 Jan", "until 15 Jan" or ''
export const dateRangeLabel = (from, to) => (from && to ? `${shortDate(from)} to ${shortDate(to)}`
    : from ? `from ${shortDate(from)}` : to ? `until ${shortDate(to)}` : '');

// Short text for a rule, e.g. "Not in this exam" or "Max 1 per session, 26 Dec to 31 Dec"
export const deptRuleLabel = (rule) => {
    const base = rule.mode === 'exclude' ? 'Not in this exam' : `Max ${rule.max || 1} per session`;
    const range = dateRangeLabel(rule.from, rule.to);
    return range ? `${rule.mode === 'exclude' ? 'Not on duty' : base}, ${range}` : base;
};

// ---- Faculty requests (per exam, approved by the Principal) ----
// { facultyId: { from, to, semesters: [numbers], reason } }
export const requestMap = (exam) => Object.fromEntries((exam?.facultyRequests || []).map(r => [r.facultyId, r]));

// Semesters writing in a session: examInfo/config { semesters: [..] }, or the older single { semester }
export const sessionSemesters = (info) => {
    if (Array.isArray(info?.semesters)) return info.semesters.map(Number).filter(n => n >= 1 && n <= 8);
    return info?.semester ? [Number(info.semester)] : [];
};

// Can this person be given a duty on `date` in a session where `semesters` are writing?
// - available only from/to: the date must be inside the window
// - only these semesters: EVERY semester of the session must be allowed (strict: a mixed session
//   with one disallowed semester is ruled out), and an untagged session is not allowed
// `semesters` may be an array or a single semester number.
export const requestAllows = (request, date, semesters) => {
    if (!request) return true;
    if (request.from && date < request.from) return false;
    if (request.to && date > request.to) return false;
    if (request.semesters?.length) {
        const list = Array.isArray(semesters) ? semesters : (semesters ? [Number(semesters)] : []);
        return list.length > 0 && list.every(s => request.semesters.includes(Number(s)));
    }
    return true;
};

// ---- Staff needed in a session ----
// Students per hall: rooms = intake / 24, always rounded up
export const STUDENTS_PER_ROOM = 24;
export const roomsFromIntake = (intake) => {
    const n = parseInt(intake, 10);
    return n > 0 ? Math.ceil(n / STUDENTS_PER_ROOM) : 0;
};
// Default relievers and deputies (DCS) for a number of rooms; both can be changed per session
// Relievers and Tatkal (spares) together. Sessions of 2 or 3 rooms get two people, one of each.
export const defaultRelievers = (rooms) => {
    if (!(rooms > 0)) return 0;
    const people = Math.ceil((rooms / 5) + (rooms * 0.1));
    return rooms > 1 ? Math.max(2, people) : people;
};
export const defaultDeputies = (rooms) => (rooms > 0 ? Math.ceil(rooms / 7) : 0);
// Deputies of a session: the number set by hand, else one per seven rooms
export const deputiesFor = (info) => {
    const rooms = info?.rooms || 0;
    if (rooms === 0) return 0;
    const set = info?.deputies;
    return Number.isInteger(set) && set >= 0 ? set : defaultDeputies(rooms);
};

// Short text for a request, e.g. "1 Jan to 15 Jan · Sem 5, 7"
export const requestLabel = (r) => [
    dateRangeLabel(r.from, r.to),
    r.semesters?.length ? `Sem ${[...r.semesters].sort((a, b) => a - b).join(', ')}` : ''
].filter(Boolean).join(' · ');

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];
