import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CrmUserProfile } from '../types/user';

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
      ['Employee Name', employee.name || 'N/A', 'Month', `${month} ${year}`],
      ['Employee ID', employee.employee_id || 'N/A', 'PAN No.', employee.pan_number || 'N/A'],
      ['Designation', employee.designation || 'N/A', 'Location', 'Noida'],
      ['Department', employee.department || 'N/A', 'Bank Name', employee.bank_name || 'N/A'],
      ['DOJ', employee.date_of_joining || 'N/A', 'Bank A/c No.', employee.bank_account_number || 'N/A']
    ]
  });

  // Working Days Info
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
      ['Total Working days', totalDays, 'Paid Days', workingDays + leaveDays],
      ['LOP Days', Math.max(0, totalDays - (workingDays + leaveDays)), 'Leaves Taken', leaveDays]
    ]
  });

  // Payslip for Month Header
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const payslipHeaderY = getLastAutoTableFinalY(pdfDoc) + 8;
  doc.text(`Payslip for ${month} ${year}`, 105, payslipHeaderY, { align: 'center' });

  // Earnings & Deductions
  const basicWage = baseSalary * 0.5;
  const hra = baseSalary * 0.25;
  const conveyance = 1600;
  const medical = 800;
  const otherEarnings = baseSalary - (basicWage + hra + conveyance + medical);

  const earnings = [
    ['Basic Wage', basicWage.toFixed(2)],
    ['HRA', hra.toFixed(2)],
    ['Conveyance Allowances', conveyance.toFixed(2)],
    ['Medical Allowances', medical.toFixed(2)],
    ['Other Allowances', Math.max(0, otherEarnings).toFixed(2)],
    ['Total Earnings', baseSalary.toFixed(2)]
  ];

  const epf = data.pfAmount || 0;
  const esi = data.esiAmount || 0;
  const leaveDeduction = baseSalary - generatedSalary;
  const totalDeductions = epf + esi + leaveDeduction;

  const deductions = [
    ['EPF', epf.toFixed(2)],
    ['Professional Tax', '0.00'],
    ['TDS', '0.00'],
    ['ESIC/Health Insurance', esi.toFixed(2)],
    ['Leave Deductions', leaveDeduction.toFixed(2)],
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
    head: [['Earnings', 'Amount', 'Deductions', 'Amount']],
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
  autoTable(doc, {
    startY: getLastAutoTableFinalY(pdfDoc, payslipHeaderY + 3),
    body: [
      ['Net Salary', `Rs. ${generatedSalary.toFixed(2)}`, '', '']
    ],
    theme: 'grid',
    styles: { fontSize: 9, fontStyle: 'bold', cellPadding: 2, lineColor: [200, 200, 200] },
    columnStyles: {
      0: { cellWidth: 60, fillColor: [245, 245, 245] },
      1: { cellWidth: 35, halign: 'right' },
      2: { cellWidth: 60 },
      3: { cellWidth: 35 }
    }
  });

  // Info Column on the right (like in image)
  autoTable(doc, {
    startY: payslipHeaderY + 3,
    margin: { left: 140 },
    body: [
      ['Basic Wage', '50% OF Salary'],
      ['HRA', '50% of basic wages'],
      ['Conveyance Allowances', '1600'],
      ['Medical Allowances', '800'],
      ['Other Allowances', 'remaining amount'],
      ['Total Earnings', 'Inhand salary']
    ],
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.5, lineColor: [200, 200, 200] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [245, 245, 245], cellWidth: 30 },
      1: { cellWidth: 30 }
    }
  });

  // Footer
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.text('Note : This is a computer generated payslip and does not require authentication.', 10, getLastAutoTableFinalY(pdfDoc, payslipHeaderY + 3) + 10);

  return doc;
};
