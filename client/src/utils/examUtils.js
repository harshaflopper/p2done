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

// Duties a faculty member already did in other exams of the same academic year:
// { facultyId: count }. Used so fairness carries across the whole year.
export const yearBaseline = (faculty, exam) => {
    const counts = {};
    if (!exam) return counts;
    faculty.forEach(f => {
        const n = (f.duties || []).filter(d => d.academicYear === exam.academicYear && d.examId && d.examId !== exam._id).length;
        if (n > 0) counts[f._id] = n;
    });
    return counts;
};
