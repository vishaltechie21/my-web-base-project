import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CrmUserProfile } from '@shared/types/user';

interface PayslipEmployee extends CrmUserProfile {
  pan_number?: string | null;
  bank_name?: string | null;
  date_of_joining?: string | null;
  bank_account_number?: string | null;
}

interface AutoTableState {
  finalY: number;
}

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: AutoTableState;
};

const getLastAutoTableFinalY = (doc: JsPdfWithAutoTable, fallback = 30) => {
  return doc.lastAutoTable?.finalY ?? fallback;
};

function numberToWords(num: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.max(0, num));
  if (n === 0) return 'Zero Rupees Only';

  function inWords(val: number): string {
    if (val < 20) return a[val];
    if (val < 100) return b[Math.floor(val / 10)] + (val % 10 !== 0 ? ' ' + a[val % 10] : '');
    if (val < 1000) return a[Math.floor(val / 100)] + ' Hundred' + (val % 100 !== 0 ? ' ' + inWords(val % 100) : '');
    if (val < 100000) return inWords(Math.floor(val / 1000)) + ' Thousand' + (val % 1000 !== 0 ? ' ' + inWords(val % 1000) : '');
    if (val < 10000000) return inWords(Math.floor(val / 100000)) + ' Lakh' + (val % 100000 !== 0 ? ' ' + inWords(val % 100000) : '');
    return inWords(Math.floor(val / 10000000)) + ' Crore' + (val % 10000000 !== 0 ? ' ' + inWords(val % 10000000) : '');
  }

  return inWords(n) + ' Rupees Only';
}

interface PayslipData {
  employee: PayslipEmployee;
  month: string;
  year: number;
  workingDays: number;
  totalDays: number;
  leaveDays: number;
  baseSalary: number;
  generatedSalary: number;
  pfAmount?: number;
  esiAmount?: number;
  overtimePay?: number;
  latePenalty?: number;
}

export const generatePayslipPDF = async (data: PayslipData) => {
  const { employee, month, year, workingDays, totalDays, leaveDays, baseSalary, generatedSalary } = data;
  const doc = new jsPDF();
  const pdfDoc: JsPdfWithAutoTable = doc;

  // Load Logo
  const logoUrl = '/logo.png';
  try {
    const img = new Image();
    img.src = logoUrl;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });
    doc.addImage(img, 'PNG', 10, 10, 25, 12);
  } catch (_error) {
    console.error('Logo could not be loaded');
  }

  // Header
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Vishray Technology Product Pvt. Ltd.', 105, 15, { align: 'center' });
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('H-174, Ground Floor, Sector- 63, Noida- 201301', 105, 20, { align: 'center' });

  // Employee Information
  autoTable(doc, {
    startY: 30,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.5, lineColor: [200, 200, 200] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [245, 245, 245], cellWidth: 35 },
      1: { cellWidth: 60 },
      2: { fontStyle: 'bold', fillColor: [245, 245, 245], cellWidth: 35 },
      3: { cellWidth: 60 }
    },
    body: [
      ['Employee Name', employee.name || 'N/A', 'Month/Year', `${month} ${year}`],
      ['Employee ID', employee.employee_id || 'N/A', 'PAN No.', employee.pan_number || 'N/A'],
      ['Designation', employee.designation || 'N/A', 'Location', 'Noida'],
      ['Department', employee.department || 'N/A', 'Bank Name', employee.bank_name || 'N/A'],
      ['DOJ', employee.date_of_joining || 'N/A', 'Bank A/c No.', employee.bank_account_number || 'N/A']
    ]
  });

  // Working Days Info (LWP = totalDays - (workingDays + leaveDays))
  const paidDays = workingDays + leaveDays;
  const lopDays = Math.max(0, totalDays - paidDays);

  autoTable(doc, {
    startY: getLastAutoTableFinalY(pdfDoc) + 3,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.5, lineColor: [200, 200, 200] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [245, 245, 245], cellWidth: 35 },
      1: { cellWidth: 60 },
      2: { fontStyle: 'bold', fillColor: [245, 245, 245], cellWidth: 35 },
      3: { cellWidth: 60 }
    },
    body: [
      ['Total Calendar Days', totalDays.toString(), 'Paid Days (Present+Paid Leave)', paidDays.toString()],
      ['LOP / Unpaid Days', lopDays.toString(), 'Paid Leaves (SL/CL/EL/Holidays)', leaveDays.toString()]
    ]
  });

  // Payslip for Month Header
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const payslipHeaderY = getLastAutoTableFinalY(pdfDoc) + 8;
  doc.text(`PAYSLIP FOR THE MONTH OF ${month.toUpperCase()} ${year}`, 105, payslipHeaderY, { align: 'center' });

  // Earnings & Deductions Breakdown
  const basicWage = Math.round(baseSalary * 0.5);
  const hra = Math.round(baseSalary * 0.25);
  const conveyance = 1600;
  const medical = 800;
  const otherEarnings = Math.max(0, baseSalary - (basicWage + hra + conveyance + medical));

  const earnings = [
    ['Basic Salary', basicWage.toFixed(2)],
    ['HRA', hra.toFixed(2)],
    ['Conveyance Allowance', conveyance.toFixed(2)],
    ['Medical Allowance', medical.toFixed(2)],
    ['Special / Other Allowances', otherEarnings.toFixed(2)],
    ['Total Gross Earnings', baseSalary.toFixed(2)]
  ];

  const epf = data.pfAmount || 0;
  const esi = data.esiAmount || 0;
  const leaveDeduction = Math.max(0, baseSalary - generatedSalary - (epf + esi));
  const totalDeductions = epf + esi + leaveDeduction;

  const deductions = [
    ['Provident Fund (EPF)', epf.toFixed(2)],
    ['ESIC / Health Insurance', esi.toFixed(2)],
    ['Professional Tax', '0.00'],
    ['TDS / Income Tax', '0.00'],
    ['Unpaid Leave (LOP) Deduction', leaveDeduction.toFixed(2)],
    ['Total Deductions', totalDeductions.toFixed(2)]
  ];

  const tableBody = [];
  for (let i = 0; i < Math.max(earnings.length, deductions.length); i++) {
    tableBody.push([
      earnings[i]?.[0] || '', earnings[i]?.[1] || '',
      deductions[i]?.[0] || '', deductions[i]?.[1] || ''
    ]);
  }

  autoTable(doc, {
    startY: payslipHeaderY + 3,
    head: [['Earnings', 'Amount (Rs)', 'Deductions', 'Amount (Rs)']],
    body: tableBody,
    theme: 'grid',
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 1.5, lineColor: [200, 200, 200] },
    columnStyles: {
      0: { cellWidth: 60 },
      1: { halign: 'right', cellWidth: 35 },
      2: { cellWidth: 60 },
      3: { halign: 'right', cellWidth: 35 }
    }
  });

  // Net Salary
  const netInWords = numberToWords(generatedSalary);

  autoTable(doc, {
    startY: getLastAutoTableFinalY(pdfDoc, payslipHeaderY + 3) + 2,
    body: [
      ['NET PAYABLE AMOUNT', `Rs. ${generatedSalary.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
      ['Amount in Words', netInWords]
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, fontStyle: 'bold', cellPadding: 2, lineColor: [200, 200, 200] },
    columnStyles: {
      0: { cellWidth: 50, fillColor: [245, 245, 245] },
      1: { cellWidth: 140 }
    }
  });

  // Footer Notice
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.text('Note: This is a computer-generated payslip and does not require a physical signature.', 10, getLastAutoTableFinalY(pdfDoc) + 12);

  return doc;
};

