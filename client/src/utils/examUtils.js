// Exam types and academic years, shared by the exam bar and New exam dialog

export const EXAM_TYPES = [
    { value: 'odd_sem_end', label: 'Odd sem end' },
    { value: 'even_sem_end', label: 'Even sem end' },
    { value: 'summer_sem_end', label: 'Summer sem end' },
    { value: 'university', label: 'University exam' }
];

export const examTypeLabel = (value) => EXAM_TYPES.find(t => t.value === value)?.label || value;

// '2026-27' style label for an academic year starting in startYear
export const academicYearLabel = (startYear) => `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;

// Years offered in the New exam dialog: the one before, the likely current one, and the next
export const academicYearOptions = (today = new Date()) => {
    const y = today.getFullYear();
    return [y - 1, y, y + 1].map(academicYearLabel);
};

// Best guess for a new exam when there is no earlier exam to copy the year from:
// from June the academic year that starts this calendar year, before June the previous one
export const guessAcademicYear = (today = new Date()) =>
    academicYearLabel(today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1);

// Default name like "Odd sem end, Dec 2026"
export const defaultExamName = (type, today = new Date()) =>
    `${examTypeLabel(type)}, ${today.toLocaleString('en-GB', { month: 'short' })} ${today.getFullYear()}`;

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
