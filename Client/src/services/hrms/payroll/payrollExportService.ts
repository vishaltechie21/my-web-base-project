import * as XLSX from 'xlsx';
import type { PayrollRun, PayrollRunEmployee } from '../../../types/payroll';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getMonthName(monthNumber: number): string {
  const date = new Date(2000, monthNumber - 1, 1);
  return date.toLocaleString('default', { month: 'short' });
}

export class PayrollExportService {
  /**
   * Export Bank Advice (NEFT format) as CSV
   * Columns: Account Number, Beneficiary Name, IFSC, Amount, Pay Date, Narration
   */
  static exportBankAdviceCsv(
    run: PayrollRun,
    employees: PayrollRunEmployee[]
  ): void {
    const monthName = getMonthName(run.month);
    const narration = `Salary for ${monthName} ${run.year}`;
    const payDate = run.paid_at
      ? new Date(run.paid_at).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];

    // Filter out employees on hold or with net_pay <= 0
    const active = employees.filter((e) => e.status !== 'on_hold' && e.net_pay > 0);

    const headers = ['Account Number', 'Beneficiary Name', 'IFSC Code', 'Amount', 'Payment Date', 'Narration', 'Bank Name', 'Email'];
    const rows = active.map((e) => [
      `"${e.employee?.bank_account_number || ''}"`,
      `"${(e.employee?.name || '').replace(/"/g, '""')}"`,
      `"${e.employee?.bank_ifsc || ''}"`,
      e.net_pay.toFixed(2),
      payDate,
      `"${narration}"`,
      `"${e.employee?.bank_name || ''}"`,
      `"${e.employee?.email || ''}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `Bank_Advice_${monthName}_${run.year}.csv`);
  }

  /**
   * Export EPFO Electronic Challan cum Return (ECR) text file
   * Standard EPFO text format delimited by #~#
   * Format: UAN#~#Member Name#~#Gross Wages#~#EPF Wages#~#EPS Wages#~#EDLI Wages#~#EE Share (12%)#~#EPS Share (8.33%)#~#ER Share (3.67%)#~#NCP Days#~#Refund of Advances
   */
  static exportPfEcr(
    run: PayrollRun,
    employees: PayrollRunEmployee[]
  ): void {
    const monthName = getMonthName(run.month);
    const active = employees.filter((e) => e.status !== 'on_hold' && e.employee?.uan_number);

    const ecrLines = active.map((e) => {
      const uan = (e.employee?.uan_number || '').trim();
      const name = (e.employee?.name || '').replace(/[#~]/g, '');
      const gross = Math.round(e.gross);

      // Find PF lines
      const pfEeLine = e.lines?.find((l) => l.component_code === 'PF_EE' || l.component_code === 'PF');
      const pfErLine = e.lines?.find((l) => l.component_code === 'PF_ER');

      // EPF Wages: capped at 15000 or basic earned
      const basicLine = e.lines?.find((l) => l.component_code === 'BASIC');
      const basicEarned = basicLine ? basicLine.amount : 0;
      const epfWage = Math.min(15000, Math.round(basicEarned));
      const epsWage = epfWage;
      const edliWage = epfWage;

      const eeShare = pfEeLine ? Math.round(pfEeLine.amount) : Math.round(epfWage * 0.12);
      const epsShare = Math.round(epsWage * 0.0833);
      const erShare = Math.max(0, (pfErLine ? Math.round(pfErLine.amount) : eeShare) - epsShare);
      const ncpDays = Math.max(0, Math.round(e.lop_days));
      const refund = 0;

      return `${uan}#~#${name}#~${gross}#~#${epfWage}#~#${epsWage}#~#${edliWage}#~#${eeShare}#~#${epsShare}#~#${erShare}#~#${ncpDays}#~#${refund}`;
    });

    const fileContent = ecrLines.join('\r\n');
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8;' });
    triggerDownload(blob, `PF_ECR_${monthName}_${run.year}.txt`);
  }

  /**
   * Export ESIC Monthly Contribution Return CSV
   * Columns: IP Number (10 digits), IP Name, No of Days for which wages paid, Total Monthly Wages, Reason Code for Zero days
   */
  static exportEsiReturnCsv(
    run: PayrollRun,
    employees: PayrollRunEmployee[]
  ): void {
    const monthName = getMonthName(run.month);
    const active = employees.filter((e) => e.status !== 'on_hold' && e.employee?.esi_number);

    const headers = ['IP Number', 'IP Name', 'No of Days Paid', 'Total Monthly Wages', 'Reason Code for Zero Days'];
    const rows = active.map((e) => {
      const ipNumber = (e.employee?.esi_number || '').trim();
      const ipName = (e.employee?.name || '').replace(/"/g, '""');
      const paidDays = Math.round(e.paid_days);
      const gross = e.gross.toFixed(2);
      const reasonCode = paidDays === 0 ? 'LOP' : '';

      return [`"${ipNumber}"`, `"${ipName}"`, paidDays, gross, `"${reasonCode}"`];
    });

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `ESI_Return_${monthName}_${run.year}.csv`);
  }

  /**
   * Export Complete Payroll Register as multi-sheet or comprehensive Excel file
   */
  static exportPayrollRegisterExcel(
    run: PayrollRun,
    employees: PayrollRunEmployee[]
  ): void {
    const monthName = getMonthName(run.month);

    // Collect all unique component codes across all employees for columns
    const earningsCols = new Set<string>();
    const deductionCols = new Set<string>();
    const contributionCols = new Set<string>();

    employees.forEach((emp) => {
      emp.lines?.forEach((line) => {
        if ((line.type as string) === 'income' || (line.type as string) === 'earning') {
          earningsCols.add(line.component_name || line.component_code);
        }
        if (line.type === 'deduction') deductionCols.add(line.component_name || line.component_code);
        if (line.type === 'contribution') contributionCols.add(line.component_name || line.component_code);
      });
    });

    const earningsList = Array.from(earningsCols);
    const deductionsList = Array.from(deductionCols);
    const contributionsList = Array.from(contributionCols);

    // Build Rows
    const data = employees.map((emp, index) => {
      const lineMap = new Map<string, number>();
      emp.lines?.forEach((l) => lineMap.set(l.component_name || l.component_code, l.amount));

      const row: Record<string, string | number> = {
        'S.No': index + 1,
        'Employee ID': emp.employee?.employee_id || emp.employee_id.slice(0, 8),
        'Employee Name': emp.employee?.name || 'Unknown',
        'Department': emp.employee?.department || '-',
        'Designation': emp.employee?.designation || '-',
        'PAN': emp.employee?.pan_number || '-',
        'Bank Account': emp.employee?.bank_account_number || '-',
        'IFSC': emp.employee?.bank_ifsc || '-',
        'Days in Month': emp.days_in_month,
        'Paid Days': emp.paid_days,
        'LOP Days': emp.lop_days,
        'Status': emp.status.toUpperCase(),
      };

      // Fill earnings
      earningsList.forEach((col) => {
        row[col] = lineMap.get(col) || 0;
      });
      row['Gross Pay'] = emp.gross;

      // Fill deductions
      deductionsList.forEach((col) => {
        row[col] = lineMap.get(col) || 0;
      });
      row['Total Deductions'] = emp.total_deductions;
      row['Net Pay'] = emp.net_pay;

      // Fill employer contributions
      contributionsList.forEach((col) => {
        row[`ER: ${col}`] = lineMap.get(col) || 0;
      });
      row['Total Contributions'] = emp.total_contributions;
      row['Total CTC Cost'] = emp.gross + emp.total_contributions;

      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Payroll Register');

    // Auto-fit column widths
    const colWidths = Object.keys(data[0] || {}).map((k) => ({
      wch: Math.max(k.length, 12),
    }));
    worksheet['!cols'] = colWidths;

    XLSX.writeFile(workbook, `Payroll_Register_${monthName}_${run.year}.xlsx`);
  }

  /**
   * Export Department-wise Cost Summary Excel/CSV
   */
  static exportDepartmentSummary(
    run: PayrollRun,
    employees: PayrollRunEmployee[]
  ): void {
    const monthName = getMonthName(run.month);
    const deptMap = new Map<string, {
      headcount: number;
      gross: number;
      deductions: number;
      contributions: number;
      net: number;
      totalCtc: number;
    }>();

    employees.forEach((emp) => {
      const dept = emp.employee?.department || 'Unassigned';
      const existing = deptMap.get(dept) || {
        headcount: 0,
        gross: 0,
        deductions: 0,
        contributions: 0,
        net: 0,
        totalCtc: 0,
      };

      existing.headcount += 1;
      existing.gross += emp.gross;
      existing.deductions += emp.total_deductions;
      existing.contributions += emp.total_contributions;
      existing.net += emp.net_pay;
      existing.totalCtc += emp.gross + emp.total_contributions;

      deptMap.set(dept, existing);
    });

    const summaryRows = Array.from(deptMap.entries()).map(([department, stats]) => ({
      Department: department,
      'Headcount': stats.headcount,
      'Total Gross (₹)': Math.round(stats.gross * 100) / 100,
      'Total Deductions (₹)': Math.round(stats.deductions * 100) / 100,
      'Total Net Pay (₹)': Math.round(stats.net * 100) / 100,
      'Employer Contributions (₹)': Math.round(stats.contributions * 100) / 100,
      'Total CTC Cost (₹)': Math.round(stats.totalCtc * 100) / 100,
      'Avg CTC per Employee (₹)': stats.headcount > 0 ? Math.round(stats.totalCtc / stats.headcount) : 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(summaryRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Department Summary');

    XLSX.writeFile(workbook, `Department_Cost_Summary_${monthName}_${run.year}.xlsx`);
  }

  /**
   * Export Variance Report comparing Current Run vs Previous Run
   */
  static exportVarianceReport(
    currentRun: PayrollRun,
    previousRun: PayrollRun | null,
    currentEmps: PayrollRunEmployee[],
    previousEmps: PayrollRunEmployee[]
  ): void {
    const curMonthName = getMonthName(currentRun.month);
    const prevMap = new Map<string, PayrollRunEmployee>();
    previousEmps.forEach((p) => prevMap.set(p.employee_id, p));

    const rows = currentEmps.map((cur) => {
      const prev = prevMap.get(cur.employee_id);
      const prevGross = prev ? prev.gross : 0;
      const prevNet = prev ? prev.net_pay : 0;
      const grossDiff = cur.gross - prevGross;
      const netDiff = cur.net_pay - prevNet;
      const pctChange = prevNet > 0 ? ((netDiff / prevNet) * 100).toFixed(1) + '%' : 'New Joiner';

      let changeReason = 'Normal';
      if (!prev) changeReason = 'New Joiner';
      else if (cur.lop_days > 0 && prev.lop_days === 0) changeReason = `LOP (${cur.lop_days} days)`;
      else if (Math.abs(netDiff) > 5000) changeReason = 'Significant Salary Variance';

      return {
        'Employee ID': cur.employee?.employee_id || cur.employee_id.slice(0, 8),
        'Employee Name': cur.employee?.name || 'Unknown',
        'Department': cur.employee?.department || '-',
        'Current Gross': cur.gross,
        'Previous Gross': prevGross,
        'Gross Diff': Math.round(grossDiff * 100) / 100,
        'Current Net': cur.net_pay,
        'Previous Net': prevNet,
        'Net Diff': Math.round(netDiff * 100) / 100,
        '% Change': pctChange,
        'Reason / Notes': changeReason,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Variance Analysis');

    XLSX.writeFile(workbook, `Payroll_Variance_${curMonthName}_${currentRun.year}.xlsx`);
  }
}
