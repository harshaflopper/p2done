// Official SIT department names. The Department collection is kept in sync
// with this list by scripts/migrateDepartments.js.
const OFFICIAL_DEPARTMENTS = [
    'Architecture',
    'Biotechnology',
    'Chemical Engineering',
    'Chemistry',
    'Civil Engineering',
    'Computer Science & Engineering',
    'Electrical and Electronics Engineering',
    'Electronics & Telecommunication Engineering',
    'Electronics and Communication Engineering',
    'Electronics and Instrumentation Engineering',
    'Information Science And Engineering',
    'Industrial Engineering and Management',
    'Master of Business Administration',
    'Master of Computer Application',
    'Mathematics',
    'Mechanical Engineering',
    'Physics',
    'Siddaganga Semiconductor Fab (SSF)'
];

// Old department names (as imported from the legacy data) -> official names
const LEGACY_DEPARTMENT_MAP = {
    'ARCH': 'Architecture',
    'BIO-TECHNOLOGY': 'Biotechnology',
    'CHEMICAL ENGINEERING': 'Chemical Engineering',
    'CIVIL ENGINEERING': 'Civil Engineering',
    'COMPUTER SCIENCE AND ENGINEERING': 'Computer Science & Engineering',
    'ECE  ELECTRONICS AND COMMUNICATION ENGINEERING': 'Electronics and Communication Engineering',
    'EEE  ELECTRICAL ENGINEERING': 'Electrical and Electronics Engineering',
    'TELECOMMUNICATION AND ENGINEERING': 'Electronics & Telecommunication Engineering',
    'IT ELECTRONICS AND INSTRUMENTATION': 'Electronics and Instrumentation Engineering',
    'INFORMATION SCIENCE AND ENGINEERING': 'Information Science And Engineering',
    'INDUSTRIAL ENGINEERING AND MANAGEMENT': 'Industrial Engineering and Management',
    'MBA': 'Master of Business Administration',
    'MCA': 'Master of Computer Application',
    'MECHANICAL ENGINEERING': 'Mechanical Engineering',
    'NANO TECHNOLOGY': 'Siddaganga Semiconductor Fab (SSF)',
    // Department renamed in December 2026
    'Nanotechnology': 'Siddaganga Semiconductor Fab (SSF)',
    'PHYSICS': 'Physics'
};

module.exports = { OFFICIAL_DEPARTMENTS, LEGACY_DEPARTMENT_MAP };
