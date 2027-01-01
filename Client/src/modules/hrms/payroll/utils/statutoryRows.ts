/** What a payroll run owes to PF, ESI, professional tax and the bank. The payroll screen and the reports use the same rows. */
import type { PayrollRunEmployee } from '../types';

export function pfRows(employees: PayrollRunEmployee[]) {
  const rows = employees.map((e) => {
    const pfEeLine = e.lines?.find((l) => l.component_code === 'PF_EE' || l.component_code === 'PF');
    const pfErLine = e.lines?.find((l) => l.component_code === 'PF_ER');
    const basicLine = e.lines?.find((l) => l.component_code === 'BASIC');

    const basicEarned = basicLine ? basicLine.amount : 0;
    const epfWage = Math.min(15000, Math.round(basicEarned));
    const eeShare = pfEeLine ? Math.round(pfEeLine.amount) : 0;
    const erTotal = pfErLine ? Math.round(pfErLine.amount) : 0;
    const epsShare = pfErLine ? Math.round(epfWage * 0.0833) : 0;
    const erEpfDiff = Math.max(0, erTotal - epsShare);

    return {
      row: e,
      uan: (e.employee?.uan_number || '').trim(),
      epfWage,
      eeShare,
      epsShare,
      erEpfDiff,
      ncpDays: Math.max(0, Math.round(e.lop_days)),
    };
  });

  const ecrEligible = rows.filter((r) => Boolean(r.uan));
  const missingUanCount = rows.filter((r) => !r.uan && r.eeShare > 0).length;
  const totalEe = ecrEligible.reduce((s, r) => s + r.eeShare, 0);
  const totalEr = ecrEligible.reduce((s, r) => s + r.epsShare + r.erEpfDiff, 0);
  const totalWage = ecrEligible.reduce((s, r) => s + r.epfWage, 0);

  return { rows: ecrEligible, allRows: rows, missingUanCount, totalEe, totalEr, totalWage };
}

export function esiRows(employees: PayrollRunEmployee[]) {
  const rows = employees.map((e) => {
    const esiEeLine = e.lines?.find(
      (l) => l.component_code === 'ESI_EE' || l.component_code === 'ESI'
    );
    const esiErLine = e.lines?.find((l) => l.component_code === 'ESI_ER');
    return {
      row: e,
      ipNumber: (e.employee?.esi_number || '').trim(),
      paidDays: Math.round(e.paid_days),
      gross: e.gross,
      eeEsi: esiEeLine ? esiEeLine.amount : 0,
      erEsi: esiErLine ? esiErLine.amount : 0,
      reasonCode: Math.round(e.paid_days) === 0 ? 'LOP' : '',
    };
  });

  const esiEligible = rows.filter((r) => Boolean(r.ipNumber));
  const missingIpCount = rows.filter((r) => !r.ipNumber && r.eeEsi > 0).length;
  const totalGross = esiEligible.reduce((s, r) => s + r.gross, 0);
  const totalEe = esiEligible.reduce((s, r) => s + r.eeEsi, 0);
  const totalEr = esiEligible.reduce((s, r) => s + r.erEsi, 0);

  return { rows: esiEligible, missingIpCount, totalGross, totalEe, totalEr };
}

export function ptRows(employees: PayrollRunEmployee[]) {
  const stateSummary = new Map<string, { count: number; tax: number }>();
  const rows = employees.map((e) => {
    const ptLine = e.lines?.find(
      (l) => l.component_code === 'PT' || l.component_name.toLowerCase().includes('professional tax')
    );
    const stateName = e.employee?.state?.trim() || 'Unspecified';
    const tax = ptLine ? ptLine.amount : 0;
    if (tax > 0) {
      const cur = stateSummary.get(stateName) || { count: 0, tax: 0 };
      cur.count += 1;
      cur.tax += tax;
      stateSummary.set(stateName, cur);
    }
    return { row: e, stateName, tax };
  });

  const totalPt = rows.reduce((s, r) => s + r.tax, 0);
  const taxableCount = rows.filter((r) => r.tax > 0).length;
  return {
    rows,
    totalPt,
    taxableCount,
    stateBreakdown: Array.from(stateSummary.entries()),
  };
}

export function bankRows(employees: PayrollRunEmployee[]) {
  const rows = employees.filter((e) => e.net_pay > 0);
  const missingBankCount = rows.filter(
    (e) => !e.employee?.bank_account_number || !e.employee?.bank_ifsc
  ).length;
  const totalNet = rows.reduce((s, e) => s + e.net_pay, 0);
  return { rows, missingBankCount, totalNet };
}

/** Somebody on hold is not paid, so they are in none of these lists. */
export const paidEmployees = (employees: PayrollRunEmployee[]) => employees.filter((employee) => employee.status !== 'on_hold');
