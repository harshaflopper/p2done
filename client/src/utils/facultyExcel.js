import * as XLSX from 'xlsx';

// Excel template and parsing for the faculty list upload

// Column headers used in the template and accepted on upload
export const FACULTY_COLUMNS = ['Name', 'Initials', 'Designation', 'Email', 'Phone', 'Active'];

const fileNameFor = (department) => `${department.replace(/[^a-z0-9]+/gi, '_')}_Faculty.xlsx`;

// Builds the department's template, pre-filled with its current faculty
export const downloadFacultyTemplate = (department, faculty) => {
    const rows = faculty.length > 0
        ? faculty.map(f => ({
            Name: f.name,
            Initials: f.initials,
            Designation: f.designation,
            Email: f.email || '',
            Phone: f.phone || '',
            Active: f.isActive ? 'Yes' : 'No'
        }))
        : [{ Name: '', Initials: '', Designation: '', Email: '', Phone: '', Active: 'Yes' }];

    const sheet = XLSX.utils.json_to_sheet(rows, { header: FACULTY_COLUMNS });
    sheet['!cols'] = [{ wch: 32 }, { wch: 10 }, { wch: 22 }, { wch: 30 }, { wch: 14 }, { wch: 8 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Faculty');
    XLSX.writeFile(book, fileNameFor(department));
};

// Reads the first sheet and maps columns by header name (case-insensitive)
export const readFacultyRows = async (file) => {
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sheet = book.Sheets[book.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

    return raw
        .map((row, index) => {
            const get = (column) => {
                const key = Object.keys(row).find(k => k.trim().toLowerCase() === column.toLowerCase());
                return key ? row[key] : '';
            };
            return {
                rowNumber: index + 2,
                name: get('Name'),
                initials: get('Initials'),
                designation: get('Designation'),
                email: get('Email'),
                phone: get('Phone'),
                active: get('Active')
            };
        })
        // Skip completely empty rows
        .filter(r => [r.name, r.initials, r.designation, r.email, r.phone].some(v => String(v).trim() !== ''));
};
