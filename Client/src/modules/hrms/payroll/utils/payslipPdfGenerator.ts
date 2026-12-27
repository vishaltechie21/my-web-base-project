import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PayslipDetailPayload } from '../types';
import { numberToWords } from '../engine/words';
import { formatDateTime } from '@shared/utils/formatters';
import { getPrintFormat } from '@shared/print';
import { drawPdfLetterhead, hexToRgb } from '@shared/print/pdfFormat';
import { payslipFormat } from './payslipFormat';

interface AutoTableState {
  finalY: number;
}

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: AutoTableState;
};

const getLastAutoTableFinalY = (doc: JsPdfWithAutoTable, fallback = 30) => {
  return doc.lastAutoTable?.finalY ?? fallback;
};

function formatCurrency(val: number): string {
  return Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Generates an interactive/downloadable dynamic Payslip PDF directly from payroll_run_employees.lines,
 * honoring PayslipTemplate layout flags, attendance/leave/holiday counts, and employer contributions.
 */
export async function generateDynamicPayslipPDF(payload: PayslipDetailPayload): Promise<jsPDF> {
  const { run, runEmployee, month, year, template } = payload;
  const emp = runEmployee.employee;
  const layout = template?.layout || {};
  const format = payslipFormat(await getPrintFormat('payslip'), payload);
  const primaryRgb = hexToRgb(format.accentColor);

  const doc = new jsPDF({ format: format.paper.toLowerCase(), orientation: format.orientation });
  const pdfDoc: JsPdfWithAutoTable = doc;
  const margin = Math.max(format.marginMm, 5);
  const right = doc.internal.pageSize.getWidth() - margin;
  const contentWidth = right - margin;
  /** Column widths were drawn for a 182 mm wide table. */
  const col = (width: number) => (width * contentWidth) / 182;
  const table = { theme: 'grid' as const, margin: { left: margin, right: margin } };

  const monthName = new Date(year, month - 1, 1).toLocaleString('default', { month: 'long' });
  const headingY = await drawPdfLetterhead(doc, format, margin);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...primaryRgb);
  doc.text(
    `${format.title || 'Payslip for'} ${monthName} ${year}`.toUpperCase(),
    margin + contentWidth / 2,
    headingY + 5,
    { align: 'center' }
  );

  doc.setTextColor(17, 24, 39);

  // Employee Details Grid (respecting template toggles)
  const empRows: string[][] = [
    ['Employee Name', emp?.name || 'N/A', 'Employee Code', emp?.employee_id || runEmployee.employee_id.slice(0, 8)],
  ];

  const pairItems: Array<[string, string]> = [];
  if (layout.employeeDetails?.showDepartment !== false) {
    pairItems.push(['Department', emp?.department || 'N/A']);
  }
  if (layout.employeeDetails?.showDesignation !== false) {
    pairItems.push(['Designation', emp?.designation || 'N/A']);
  }
  if (layout.employeeDetails?.showDoj !== false) {
    pairItems.push(['Date of Joining', emp?.date_of_joining ? String(emp.date_of_joining).slice(0, 10) : 'N/A']);
  }
  if (layout.employeeDetails?.showPan !== false) {
    pairItems.push(['PAN Number', emp?.pan_number || 'N/A']);
  }
  if (layout.employeeDetails?.showUan !== false) {
    pairItems.push(['UAN Number', emp?.uan_number || 'N/A']);
  }
  if (layout.employeeDetails?.showEsi !== false) {
    pairItems.push(['ESI Number', emp?.esi_number || 'N/A']);
  }
  if (layout.employeeDetails?.showBank !== false) {
    pairItems.push([
      'Bank Account',
      emp?.bank_account_number
        ? `${emp.bank_account_number}${emp.bank_ifsc ? ` (${emp.bank_ifsc})` : ''}`
        : 'N/A',
    ]);
    pairItems.push(['Bank Name', emp?.bank_name || 'N/A']);
  }

  for (let i = 0; i < pairItems.length; i += 2) {
    const left = pairItems[i];
    const right = pairItems[i + 1] || ['', ''];
    empRows.push([left[0], left[1], right[0], right[1]]);
  }

  autoTable(doc, {
    startY: headingY + 9,
    ...table,
    styles: { fontSize: 8, cellPadding: 1.8, lineColor: [226, 232, 240] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [244, 251, 249], cellWidth: col(34) },
      1: { cellWidth: col(57) },
      2: { fontStyle: 'bold', fillColor: [244, 251, 249], cellWidth: col(34) },
      3: { cellWidth: col(57) },
    },
    body: empRows,
  });

  // Attendance & Leave Summary Strip
  const attItems: Array<[string, string]> = [];
  if (layout.attendance?.showTotalDays !== false) {
    attItems.push(['Calendar Days', String(runEmployee.days_in_month)]);
  }
  if (layout.attendance?.showPresent !== false) {
    attItems.push(['Present Days', String(runEmployee.present_days)]);
  }
  attItems.push(['Paid Days', String(runEmployee.paid_days)]);
  if (layout.attendance?.showLop !== false) {
    attItems.push(['LOP / Unpaid', String(runEmployee.lop_days)]);
  }
  attItems.push(['Leaves', String(runEmployee.leave_days)]);
  if (layout.attendance?.showHolidays !== false) {
    attItems.push(['Holidays', String(runEmployee.holidays)]);
  }
  if (layout.attendance?.showWeeklyOffs !== false) {
    attItems.push(['Weekly Offs', String(runEmployee.weekly_offs)]);
  }
  if ((runEmployee.overtime_hours || 0) > 0) {
    attItems.push(['Overtime Hrs', String(runEmployee.overtime_hours)]);
  }

  const attHead = [attItems.map((item) => item[0])];
  const attBody = [attItems.map((item) => item[1])];

  autoTable(doc, {
    startY: getLastAutoTableFinalY(pdfDoc) + 3,
    head: attHead,
    body: attBody,
    ...table,
    headStyles: { fillColor: [244, 251, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5, halign: 'center' },
    styles: { fontSize: 8, cellPadding: 1.8, halign: 'center', lineColor: [226, 232, 240] },
  });

  // Dynamic Earnings & Deductions Columns
  const lines = runEmployee.lines || [];
  const earningLines = lines.filter((l) => (l.type as string) === 'income' || (l.type as string) === 'earning');
  const deductionLines = lines.filter((l) => l.type === 'deduction');
  const contributionLines = lines.filter((l) => l.type === 'contribution');

  const earningsTitle = layout.earnings?.title || 'Earnings';
  const deductionsTitle = layout.deductions?.title || 'Deductions';
  const rowCount = Math.max(earningLines.length, deductionLines.length, 1);

  const ledgerBody: string[][] = [];
  for (let i = 0; i < rowCount; i++) {
    const e = earningLines[i];
    const d = deductionLines[i];
    ledgerBody.push([
      e ? e.component_name : '',
      e ? formatCurrency(e.amount) : '',
      d ? d.component_name : '',
      d ? formatCurrency(d.amount) : '',
    ]);
  }
  ledgerBody.push([
    'Total Gross Earnings',
    formatCurrency(runEmployee.gross),
    'Total Deductions',
    formatCurrency(runEmployee.total_deductions),
  ]);

  autoTable(doc, {
    startY: getLastAutoTableFinalY(pdfDoc) + 4,
    head: [[earningsTitle, 'Amount (INR)', deductionsTitle, 'Amount (INR)']],
    body: ledgerBody,
    ...table,
    headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2, lineColor: [226, 232, 240] },
    columnStyles: {
      0: { cellWidth: col(60) },
      1: { halign: 'right', cellWidth: col(31) },
      2: { cellWidth: col(60) },
      3: { halign: 'right', cellWidth: col(31) },
    },
    didParseCell: (data) => {
      if (data.row.index === ledgerBody.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [248, 250, 252];
      }
    },
  });

  // Net Payable Box
  const symbol = layout.netPay?.currencySymbol || 'INR ';
  const netRows: string[][] = [
    ['NET PAYABLE TAKE-HOME', `${symbol}${formatCurrency(runEmployee.net_pay)}`],
  ];
  if (layout.netPay?.showInWords !== false) {
    netRows.push(['Amount in Words', numberToWords(runEmployee.net_pay)]);
  }

  autoTable(doc, {
    startY: getLastAutoTableFinalY(pdfDoc) + 3,
    body: netRows,
    ...table,
    styles: { fontSize: 9, fontStyle: 'bold', cellPadding: 2.5, lineColor: [204, 251, 241] },
    columnStyles: {
      0: { cellWidth: col(50), fillColor: [244, 251, 249], textColor: primaryRgb },
      1: { cellWidth: col(132), fillColor: [255, 255, 255] },
    },
  });

  // Employer Contributions (if template enabled and rows exist)
  if (layout.contributions?.show !== false && contributionLines.length > 0) {
    const contribRows = contributionLines.map((c) => [c.component_name, formatCurrency(c.amount)]);
    contribRows.push(['Total Employer Contributions', formatCurrency(runEmployee.total_contributions)]);

    autoTable(doc, {
      startY: getLastAutoTableFinalY(pdfDoc) + 4,
      head: [[layout.contributions?.title || 'Employer Statutory Contributions (Part of CTC)', 'Amount (INR)']],
      body: contribRows,
      ...table,
      headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: 'bold', fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 1.6, lineColor: [226, 232, 240] },
      columnStyles: {
        0: { cellWidth: col(132) },
        1: { halign: 'right', cellWidth: col(50) },
      },
      didParseCell: (data) => {
        if (data.row.index === contribRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
  }

  // Footer
  let footerY = getLastAutoTableFinalY(pdfDoc) + 10;
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  if (runEmployee.notes) {
    doc.setTextColor(71, 85, 105);
    doc.text(`Remarks: ${runEmployee.notes}`, margin, footerY, { maxWidth: contentWidth });
    footerY += 6;
  }

  doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 116, 139);
  const printedOn = format.showPrintedOn ? `Printed ${formatDateTime(new Date().toISOString())}` : '';
  const note = [format.footerText, printedOn].filter(Boolean).join('\n');
  doc.text(note, margin, footerY, { maxWidth: contentWidth * 0.68 });
  if (run?.status) {
    doc.text(`Payroll Status: ${run.status.replace(/_/g, ' ').toUpperCase()}`, right, footerY, { align: 'right' });
  }

  if (format.showSignature) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(format.signatureLabel, right, footerY + 14, { align: 'right' });
  }

  return doc;
}
