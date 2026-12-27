import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import { getPrintFormat } from '@shared/print';
import { drawPdfLetterhead, hexToRgb } from '@shared/print/pdfFormat';
import { formatDate } from '@shared/utils/formatters';
import type { Form16Certificate } from '../api/form16Api';
import {
  certificateName,
  EXEMPTION_LINES,
  financialYearLabel,
  form16Totals,
  GROSS_LINES,
  INVESTMENT_LINES,
  isAllowed,
  lineLabel,
  OTHER_INCOME_LINES,
  SALARY_DEDUCTION_LINES,
  type Form16AmountKey,
} from '../engine/form16';
import { numberToWords } from '../engine/words';

const QUARTERS = ['Q1 (Apr - Jun)', 'Q2 (Jul - Sep)', 'Q3 (Oct - Dec)', 'Q4 (Jan - Mar)'];

const rupees = (value: number) =>
  value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Certificate = Pick<Form16Certificate, 'data' | 'financial_year' | 'status' | 'issued_at'>;

async function buildForm16Pdf({ data, financial_year: year, status, issued_at }: Certificate): Promise<jsPDF> {
  const { employer, employee, quarters, amounts, regime } = data;
  const totals = form16Totals(amounts);
  const format = await getPrintFormat('form16');
  const accent = hexToRgb(format.accentColor);
  const doc = new jsPDF({ format: format.paper.toLowerCase(), orientation: format.orientation, compress: true });
  const margin = Math.max(format.marginMm, 5);
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = await drawPdfLetterhead(
    doc,
    { ...format, name: format.name || employer.name, address: format.address || employer.address },
    margin
  );

  const text = (value: string, size: number, style: 'bold' | 'normal' | 'italic' = 'normal', centered = false) => {
    doc.setFont('helvetica', style).setFontSize(size).setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(value, width) as string[];
    const step = size * 0.45;
    if (y + lines.length * step > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    for (const line of lines) {
      y += step;
      doc.text(line, centered ? margin + width / 2 : margin, y, { align: centered ? 'center' : 'left' });
    }
  };
  const table = (options: Parameters<typeof autoTable>[1]) => {
    autoTable(doc, {
      startY: y + 2.5,
      theme: 'grid',
      margin: margin,
      rowPageBreak: 'avoid',
      styles: { fontSize: 8, cellPadding: 0.95, lineColor: [203, 213, 225], textColor: [30, 41, 59] },
      headStyles: { fillColor: accent, textColor: 255, fontStyle: 'bold' },
      ...options,
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };

  y += 2;
  text(format.title || certificateName(year), 13, 'bold', true);
  y += 1;
  text('Certificate of tax deducted at source on salary', 9, 'normal', true);
  text(
    `${year >= 2026 ? 'Tax year' : 'Financial year'} ${financialYearLabel(year)}` +
      (year >= 2026 ? '' : `   |   Assessment year ${financialYearLabel(year + 1)}`),
    9,
    'bold',
    true
  );

  const facts: string[][] = [
    ['Employer', employer.name, 'Employee', employee.name],
    ['Address', employer.address, 'Designation', employee.designation || '-'],
    ['Employer PAN', employer.pan, 'Employee PAN', employee.pan],
    ['Employer TAN', employer.tan, 'Employee code', employee.code || '-'],
    ['Certificate no.', data.certificateNo || '-', 'Employed', `${formatDate(employee.from)} to ${formatDate(employee.to)}`],
  ];
  table({
    body: facts,
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: width * 0.15 },
      1: { cellWidth: width * 0.35 },
      2: { fontStyle: 'bold', cellWidth: width * 0.15 },
      3: { cellWidth: width * 0.35 },
    },
  });

  y += 3;
  text('Part A - Tax deducted and deposited', 10, 'bold');
  const total = (key: 'paid' | 'deducted' | 'deposited') =>
    rupees(quarters.reduce((sum, quarter) => sum + quarter[key], 0));
  table({
    head: [['Quarter', 'TDS return receipt no.', 'Salary paid', 'Tax deducted', 'Tax deposited']],
    body: quarters.map((quarter, index) => [
      QUARTERS[index],
      quarter.receiptNo || '-',
      rupees(quarter.paid),
      rupees(quarter.deducted),
      rupees(quarter.deposited),
    ]),
    foot: [['Total', '', total('paid'), total('deducted'), total('deposited')]],
    footStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    didParseCell: ({ section, column, cell }) => {
      if (section !== 'body' && column.index >= 2) cell.styles.halign = 'right';
    },
  });
  y += 1;
  text(
    'This is a summary from the employer\'s payroll. The official Part A is the one the employer downloads from TRACES.',
    7.5,
    'italic'
  );

  y += 3;
  text(`Part B - Salary and tax (${regime} tax regime)`, 10, 'bold');
  const line = (label: string, value: number): RowInput => [`    ${label}`, rupees(value), ''];
  const heading = (label: string, value: number): RowInput => [
    { content: label, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
    { content: '', styles: { fillColor: [241, 245, 249] } },
    { content: rupees(value), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
  ];
  type Lines = ReadonlyArray<Parameters<typeof lineLabel>[0] & { key: Form16AmountKey }>;
  const lines = (list: Lines) =>
    list
      .filter((item) => isAllowed(item, regime) && amounts[item.key] !== 0)
      .map((item) => line(lineLabel(item, year), amounts[item.key]));

  table({
    head: [['Particulars', 'Amount (Rs.)', 'Total (Rs.)']],
    body: [
      ...lines(GROSS_LINES),
      heading('1. Gross salary', totals.grossSalary),
      ...lines(EXEMPTION_LINES),
      heading('2. Less: exempt allowances', totals.exemptions),
      heading('3. Salary from this employer (1 - 2)', totals.netSalary),
      heading('4. Salary reported from other employers', amounts.previousEmployer),
      ...lines(SALARY_DEDUCTION_LINES),
      heading('5. Less: deductions from salary', totals.salaryDeductions),
      heading('6. Income chargeable as salary (3 + 4 - 5)', totals.salaryIncome),
      ...lines(OTHER_INCOME_LINES),
      heading('7. Other income reported by the employee', totals.otherIncome),
      heading('8. Gross total income (6 + 7)', totals.grossTotalIncome),
      ...lines(INVESTMENT_LINES),
      heading(`9. Less: deductions${year < 2026 ? ' under Chapter VI-A' : ''}`, totals.investments),
      heading('10. Total taxable income (8 - 9, rounded to Rs. 10)', totals.taxableIncome),
      line('Tax on total income', amounts.tax),
      line(`Less: rebate${year < 2026 ? ' - 87A' : ''}`, amounts.rebate),
      line('Surcharge', amounts.surcharge),
      line('Health and education cess', amounts.cess),
      heading('11. Tax payable', totals.taxPayable),
      heading(`12. Less: relief${year < 2026 ? ' - 89' : ''}`, amounts.relief),
      heading('13. Net tax payable (11 - 12)', totals.netTaxPayable),
    ],
    columnStyles: {
      0: { cellWidth: width * 0.62 },
      1: { halign: 'right', cellWidth: width * 0.19 },
      2: { halign: 'right', cellWidth: width * 0.19 },
    },
    didParseCell: ({ section, column, cell }) => {
      if (section === 'head' && column.index > 0) cell.styles.halign = 'right';
    },
  });

  // The verification and signature stay together on one page.
  if (y + 40 > pageHeight - margin) {
    doc.addPage();
    y = margin;
  }
  const deducted = quarters.reduce((sum, quarter) => sum + quarter.deducted, 0);
  y += 4;
  text('Verification', 10, 'bold');
  y += 1;
  text(
    `I, ${employer.signatory || '________________'}${employer.designation ? `, ${employer.designation}` : ''}, certify that ` +
      `Rs. ${rupees(deducted)} (${numberToWords(deducted)}) was deducted as tax from the salary of ${employee.name}, ` +
      'and that the information above is true, complete and based on the books of account and other records.',
    8.5
  );
  y += 5;
  text(`Place: ${employer.place || '-'}`, 8.5);
  text(`Date: ${issued_at ? formatDate(issued_at) : '-'}`, 8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(employer.signatory || format.signatureLabel, margin + width, y + 8, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(employer.signatory ? format.signatureLabel : '', margin + width, y + 12, { align: 'right' });
  y += 13;
  if (format.footerText) text(format.footerText, 7.5, 'italic');

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page).setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(100, 116, 139);
    doc.text(`Page ${page} of ${pages}`, margin + width, pageHeight - 5, { align: 'right' });
    if (status !== 'issued') {
      doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(190, 18, 60);
      doc.text('DRAFT - NOT ISSUED', margin, pageHeight - 5);
    }
  }
  return doc;
}

export async function downloadForm16(certificate: Certificate): Promise<void> {
  const doc = await buildForm16Pdf(certificate);
  const name = certificate.data.employee.name.replace(/[^a-zA-Z0-9]+/g, '_') || 'Employee';
  const kind = certificateName(certificate.financial_year).replace(' ', '');
  doc.save(`${kind}_${name}_${financialYearLabel(certificate.financial_year)}.pdf`);
}
