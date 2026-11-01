import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { saveAs } from 'file-saver';
import { LOGO_BASE64 } from './logoBase64.js';
import { TEST_SLOTS } from '../hooks/useTestAllocation';

// Report helpers for the Test Portal. Layout follows exportUtils.js so the
// documents look the same as the approved exam allotment reports.

const COLLEGE_TITLE = 'SIDDAGANGA INSTITUTE OF TECHNOLOGY, TUMAKURU - 572103';

const formatDate = (dateStr) => {
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateStr).toLocaleDateString(undefined, options);
};

const slotHeading = (slot) => `${slot.label.toUpperCase()} (${slot.time})`;

const getWatermark = () => `
    <div style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: -10; pointer-events: none; overflow: hidden; display: flex; align-items: center; justify-content: center;">
         <img src="${LOGO_BASE64}" style="width: 500px; opacity: 0.02; transform: rotate(-15deg);" alt="Watermark" />
    </div>
`;

const addWatermarkToPDF = (doc) => {
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        try {
            if (doc.saveGraphicsState) doc.saveGraphicsState();
            if (doc.setGState) {
                const GState = doc.GState || (jsPDF.API && jsPDF.API.GState);
                if (GState) {
                    doc.setGState(new GState({ opacity: 0.02 }));
                }
            }
            const imgWidth = 120;
            const imgHeight = 120;
            const x = (doc.internal.pageSize.getWidth() - imgWidth) / 2;
            const y = (doc.internal.pageSize.getHeight() - imgHeight) / 2;
            doc.addImage(LOGO_BASE64, 'PNG', x, y, imgWidth, imgHeight, undefined, 'FAST', 0);
            if (doc.restoreGraphicsState) doc.restoreGraphicsState();
        } catch (e) {
            console.warn("Watermark error:", e);
        }
    }
};

const tableStyles = {
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.5, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.3 },
    headStyles: { fillColor: [170, 170, 170], textColor: [0, 0, 0], fontStyle: 'bold', lineColor: [0, 0, 0], lineWidth: 0.3 },
    bodyStyles: { textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 }
};

const cell = (value) => `<td style="border: 1px solid #000; padding: 5px;">${value ?? ''}</td>`;
const headCell = (value) => `<th style="border: 1px solid #000; padding: 5px; text-align: left;">${value}</th>`;

const saveDoc = (docContent, title, filename) => {
    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>${title}</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 20px; line-height: 1.4; }
                table { page-break-inside: auto; }
                tr { page-break-inside: avoid; page-break-after: auto; }
            </style>
        </head>
        <body>
            ${docContent}
        </body>
        </html>
    `;
    const blob = new Blob([htmlContent], { type: 'application/msword' });
    saveAs(blob, filename);
};

const today = () => new Date().toISOString().split('T')[0];

// Iterates every non-empty date/slot pair in order
const forEachSlot = (allocations, callback) => {
    Object.keys(allocations).sort().forEach(date => {
        TEST_SLOTS.forEach(slot => {
            const list = allocations[date]?.[slot.key] || [];
            if (list.length === 0) return;
            callback(date, slot, list);
        });
    });
};

// Builds { department: [{ name, initials, designation, duties: [{date, slot}] }] }
const groupByDepartment = (allocations, targetDept) => {
    const deptData = {};
    forEachSlot(allocations, (date, slot, list) => {
        list.forEach(p => {
            const dept = p.department || 'Other';
            if (targetDept && dept !== targetDept) return;
            if (!deptData[dept]) deptData[dept] = {};
            if (!deptData[dept][p._id]) {
                deptData[dept][p._id] = { name: p.name, initials: p.initials, designation: p.designation, duties: [] };
            }
            deptData[dept][p._id].duties.push({ date, slot });
        });
    });
    return deptData;
};

// ---------- Slot-wise reports ----------

export const generateTestSlotReport = (allocations, config, testInfo) => {
    let docContent = '';

    forEachSlot(allocations, (date, slot, list) => {
        const rooms = config[date]?.[slot.key]?.rooms || 0;
        const relievers = config[date]?.[slot.key]?.relievers || 0;

        docContent += `
            <div style="position: relative; overflow: hidden; padding: 20px;">
                ${getWatermark()}
                <div style="position: relative; z-index: 10;">
                    <div style="text-align: center; font-weight: bold; font-size: 16px; margin-bottom: 8px;">${COLLEGE_TITLE}</div>
                    <div style="text-align: center; font-weight: bold; font-size: 13px; margin-bottom: 20px;">TEST INVIGILATION DUTY - ${testInfo.mainDepartment}</div>
                    <div style="margin-bottom: 15px;">
                        <span style="display: inline-block; margin-right: 30px;"><strong>Date of Test:</strong> ${formatDate(date)}</span>
                        <span style="display: inline-block; margin-right: 30px;"><strong>Number of Rooms:</strong> ${rooms}</span>
                        <span style="display: inline-block; margin-right: 30px;"><strong>Reliever:</strong> ${relievers}</span>
                        <span style="display: inline-block; margin-right: 30px;"><strong>Total Invigilators:</strong> ${list.length}</span>
                    </div>
                    <div style="font-weight: bold; font-size: 14px; margin: 20px 0 10px 0; text-align: center;">${slotHeading(slot)}</div>

                    <div style="font-weight: bold; margin: 15px 0 5px 0;">List of Invigilators</div>
                    <table style="border-collapse: collapse; width: 100%; margin-bottom: 15px;">
                        <tr>
                            ${headCell('Sl No')}${headCell('Name')}${headCell('Designation')}${headCell('Initials')}${headCell('Contact No')}${headCell('Dept')}${headCell('Alloted Room / Relieving ( R )')}
                        </tr>
                        ${list.map((p, idx) => `
                            <tr>
                                ${cell(idx + 1)}${cell(p.name)}${cell(p.designation)}${cell(p.initials)}${cell(p.phone)}${cell(p.department)}${cell('')}
                            </tr>
                        `).join('')}
                    </table>
                </div>
            </div>
            <br style="page-break-after: always;" />
        `;
    });

    saveDoc(docContent, 'Test Allotment Report', `SIT_Test_Allotment_${today()}.doc`);
};

export const generateTestSlotPDF = (allocations, config, testInfo) => {
    try {
        const doc = new jsPDF();
        let isFirstPage = true;

        forEachSlot(allocations, (date, slot, list) => {
            if (!isFirstPage) doc.addPage();
            isFirstPage = false;

            const rooms = config[date]?.[slot.key]?.rooms || 0;
            const relievers = config[date]?.[slot.key]?.relievers || 0;

            doc.addImage(LOGO_BASE64, 'PNG', 4, 3.5, 22, 22);

            doc.setTextColor(0, 0, 0);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(COLLEGE_TITLE, 105, 15, { align: 'center' });
            doc.setFontSize(11);
            doc.text(`TEST INVIGILATION DUTY - ${testInfo.mainDepartment}`, 105, 21, { align: 'center' });

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10);
            doc.text(`Date: ${formatDate(date)}    ${slotHeading(slot)}`, 14, 30);
            doc.text(`Rooms: ${rooms}    Relievers: ${relievers}    Total Invigilators: ${list.length}`, 14, 36);

            autoTable(doc, {
                startY: 42,
                head: [['Sl No', 'Name', 'Designation', 'Initials', 'Mobile', 'Dept', 'Room']],
                body: list.map((p, idx) => [idx + 1, p.name, p.designation || '', p.initials || '-', p.phone || '-', p.department || '', '']),
                ...tableStyles
            });
        });

        addWatermarkToPDF(doc);
        doc.save(`SIT_Test_Allotment_${today()}.pdf`);
    } catch (error) {
        console.error("PDF Generation Error:", error);
        alert("Failed to generate PDF. See console for details.");
    }
};

// ---------- Department-wise reports ----------

const dutyLine = (d) => `${formatDate(d.date)} - ${d.slot.label} (${d.slot.time})`;

export const generateTestDepartmentReport = (allocations, testInfo, targetDept = null) => {
    const deptData = groupByDepartment(allocations, targetDept);
    let docContent = '';

    Object.keys(deptData).sort().forEach(dept => {
        const people = Object.values(deptData[dept]).sort((a, b) => a.name.localeCompare(b.name));

        docContent += `
            <div style="position: relative; overflow: hidden; padding: 20px;">
                ${getWatermark()}
                <div style="position: relative; z-index: 10;">
                    <div style="text-align: center; font-weight: bold; font-size: 16px; margin-bottom: 8px;">${COLLEGE_TITLE}</div>
                    <div style="text-align: center; font-weight: bold; font-size: 13px; margin-bottom: 20px;">TEST INVIGILATION DUTY - ${testInfo.mainDepartment}</div>
                    <div style="font-weight: bold; font-size: 14px; margin: 10px 0;">Department: ${dept}</div>
                    <table style="border-collapse: collapse; width: 100%; margin-bottom: 15px;">
                        <tr>
                            ${headCell('Sl No')}${headCell('Name')}${headCell('Designation')}${headCell('Initials')}${headCell('Duties')}${headCell('Date / Slot')}
                        </tr>
                        ${people.map((p, idx) => `
                            <tr>
                                ${cell(idx + 1)}${cell(p.name)}${cell(p.designation)}${cell(p.initials)}${cell(p.duties.length)}${cell(p.duties.map(dutyLine).join('<br/>'))}
                            </tr>
                        `).join('')}
                    </table>
                </div>
            </div>
            <br style="page-break-after: always;" />
        `;
    });

    const suffix = targetDept ? `_${targetDept.replace(/[^a-z0-9]/gi, '_')}` : '';
    saveDoc(docContent, 'Test Department Report', `SIT_Test_Department_Report${suffix}_${today()}.doc`);
};

export const generateTestDepartmentPDF = (allocations, testInfo, targetDept = null) => {
    try {
        const deptData = groupByDepartment(allocations, targetDept);
        const doc = new jsPDF();
        let isFirstPage = true;

        Object.keys(deptData).sort().forEach(dept => {
            if (!isFirstPage) doc.addPage();
            isFirstPage = false;

            const people = Object.values(deptData[dept]).sort((a, b) => a.name.localeCompare(b.name));

            doc.addImage(LOGO_BASE64, 'PNG', 4, 3.5, 22, 22);
            doc.setTextColor(0, 0, 0);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(COLLEGE_TITLE, 105, 15, { align: 'center' });
            doc.setFontSize(11);
            doc.text(`TEST INVIGILATION DUTY - ${testInfo.mainDepartment}`, 105, 21, { align: 'center' });
            doc.text(`Department: ${dept}`, 14, 32);

            autoTable(doc, {
                startY: 38,
                head: [['Sl No', 'Name', 'Designation', 'Initials', 'Duties', 'Date / Slot']],
                body: people.map((p, idx) => [idx + 1, p.name, p.designation || '', p.initials || '-', p.duties.length, p.duties.map(dutyLine).join('\n')]),
                ...tableStyles
            });
        });

        addWatermarkToPDF(doc);
        const suffix = targetDept ? `_${targetDept.replace(/[^a-z0-9]/gi, '_')}` : '';
        doc.save(`SIT_Test_Department_Report${suffix}_${today()}.pdf`);
    } catch (error) {
        console.error("PDF Generation Error:", error);
        alert("Failed to generate PDF. See console for details.");
    }
};
