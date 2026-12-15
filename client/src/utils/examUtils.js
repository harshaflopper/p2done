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

// Department rules of an exam as { department: { mode: 'exclude' | 'limit', max } }
export const deptRuleMap = (exam) => Object.fromEntries((exam?.deptRules || []).map(r => [r.department, r]));

// Can one more person from this department be put into a session that already
// has `peopleInSession`? 'exclude' never; 'limit' only below the maximum.
export const deptRuleAllows = (rules, department, peopleInSession = []) => {
    const rule = rules?.[department];
    if (!rule) return true;
    if (rule.mode === 'exclude') return false;
    const already = peopleInSession.filter(p => (p.department || p.dept) === department).length;
    return already < (rule.max || 1);
};

// Short text for a rule, e.g. "Not in this exam" or "Max 1 per session"
export const deptRuleLabel = (rule) => (rule.mode === 'exclude' ? 'Not in this exam' : `Max ${rule.max || 1} per session`);
