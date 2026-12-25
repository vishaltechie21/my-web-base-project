/**
 * Accounts <-> HRMS / Payroll Integration Service.
 *
 * Reads locked/approved payroll runs, statutory lines, employee loans, and
 * adjustments from HRMS tables (migration 096) and posts balanced, idempotent
 * double-entry vouchers through AccountsService -> fn_acc_post_voucher RPC.
 */

import { supabase } from '../config/database.js';
import {
  AccountsService,
  AccountsServiceError,
  type AccountsScope,
} from './accountsService.js';
import type { AccVoucherLineInput } from '../types/accounts.js';

interface PayrollRunLineJson {
  component_code?: string;
  component_name?: string;
  type?: 'income' | 'deduction' | 'contribution';
  amount?: number | string;
}

interface PayrollBreakdown {
  gross: number;
  emp_pf: number;
  emp_esi: number;
  pt: number;
  tds_192: number;
  loan_recovery: number;
  other_deductions: number;
  employer_pf: number;
  employer_esi: number;
  other_contributions: number;
  net_payable: number;
}

function round2(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function lastDayOfMonth(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 0));
  return d.toISOString().slice(0, 10);
}

function nextMonthDueDate(day: number): string {
  const now = new Date();
  const y = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
  const m = now.getMonth() === 11 ? 1 : now.getMonth() + 2;
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function classifyLine(
  breakdown: PayrollBreakdown,
  line: PayrollRunLineJson
): void {
  const code = (line.component_code || '').toUpperCase();
  const name = (line.component_name || '').toUpperCase();
  const amt = round2(line.amount);
  if (amt <= 0) return;

  const key = `${code} ${name}`;
  if (line.type === 'deduction') {
    if (key.includes('PF') || key.includes('EPF') || key.includes('PROVIDENT')) {
      breakdown.emp_pf = round2(breakdown.emp_pf + amt);
    } else if (key.includes('ESI')) {
      breakdown.emp_esi = round2(breakdown.emp_esi + amt);
    } else if (key.includes('PT') || key.includes('PROF_TAX') || key.includes('PROFESSIONAL')) {
      breakdown.pt = round2(breakdown.pt + amt);
    } else if (key.includes('TDS') || key.includes('INCOME_TAX') || key.includes('TAX')) {
      breakdown.tds_192 = round2(breakdown.tds_192 + amt);
    } else if (key.includes('LOAN') || key.includes('ADV')) {
      breakdown.loan_recovery = round2(breakdown.loan_recovery + amt);
    } else {
      breakdown.other_deductions = round2(breakdown.other_deductions + amt);
    }
  } else if (line.type === 'contribution') {
    if (key.includes('PF') || key.includes('EPF') || key.includes('EPS') || key.includes('EDLI')) {
      breakdown.employer_pf = round2(breakdown.employer_pf + amt);
    } else if (key.includes('ESI')) {
      breakdown.employer_esi = round2(breakdown.employer_esi + amt);
    } else {
      breakdown.other_contributions = round2(breakdown.other_contributions + amt);
    }
  }
}

async function getLedgerMapByCode(scope: AccountsScope, codes: string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('acc_ledgers')
    .select('id, code')
    .eq('organization_id', scope.organizationId)
    .in('code', codes);

  if (error) throw new AccountsServiceError(error.message, 500);
  const map = new Map<string, string>();
  for (const row of (data ?? []) as Array<{ id: string; code: string | null }>) {
    if (row.code) map.set(row.code, row.id);
  }
  return map;
}

function requireLedger(map: Map<string, string>, code: string): string {
  const id = map.get(code);
  if (!id) {
    throw new AccountsServiceError(
      `Missing required ledger "${code}". Click "Setup Default CoA" on Accounts Dashboard first.`,
      422
    );
  }
  return id;
}

async function computeRunBreakdown(runId: string, fallbackGross: number, fallbackNet: number, fallbackContrib: number): Promise<PayrollBreakdown> {
  const { data, error } = await supabase
    .from('payroll_run_employees')
    .select('gross, total_deductions, total_contributions, net_pay, lines, status')
    .eq('run_id', runId);

  if (error) throw new AccountsServiceError(error.message, 500);

  const b: PayrollBreakdown = {
    gross: 0,
    emp_pf: 0,
    emp_esi: 0,
    pt: 0,
    tds_192: 0,
    loan_recovery: 0,
    other_deductions: 0,
    employer_pf: 0,
    employer_esi: 0,
    other_contributions: 0,
    net_payable: 0,
  };

  for (const emp of (data ?? []) as Array<{
    gross: number | string;
    net_pay: number | string;
    lines: PayrollRunLineJson[] | null;
    status: string;
  }>) {
    if (emp.status === 'error') continue;
    b.gross = round2(b.gross + round2(emp.gross));
    b.net_payable = round2(b.net_payable + round2(emp.net_pay));
    if (Array.isArray(emp.lines)) {
      for (const line of emp.lines) classifyLine(b, line);
    }
  }

  if (b.gross === 0 && fallbackGross > 0) b.gross = round2(fallbackGross);
  if (b.net_payable === 0 && fallbackNet > 0) b.net_payable = round2(fallbackNet);
  const contribSum = round2(b.employer_pf + b.employer_esi + b.other_contributions);
  if (contribSum === 0 && fallbackContrib > 0) b.other_contributions = round2(fallbackContrib);

  return b;
}

export class AccountsHrmsService {
  static async listPayrollRuns(scope: AccountsScope) {
    const [runsRes, postedRes] = await Promise.all([
      supabase
        .from('payroll_runs')
        .select('*')
        .eq('organization_id', scope.organizationId)
        .order('year', { ascending: false })
        .order('month', { ascending: false }),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, source_entity_type, source_entity_id, voucher_date, total_amount')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'hrms')
        .in('source_entity_type', ['payroll_run', 'payroll_run_contrib'])
        .eq('is_cancelled', false),
    ]);

    if (runsRes.error) throw new AccountsServiceError(runsRes.error.message, 500);
    if (postedRes.error) throw new AccountsServiceError(postedRes.error.message, 500);

    type PostedRow = {
      id: string;
      voucher_no: string;
      source_entity_type: string | null;
      source_entity_id: string | null;
      voucher_date: string;
      total_amount: number | string;
    };
    const postedByRun = new Map<string, { accrual?: PostedRow; contrib?: PostedRow }>();
    for (const v of (postedRes.data ?? []) as PostedRow[]) {
      if (!v.source_entity_id) continue;
      const entry = postedByRun.get(v.source_entity_id) ?? {};
      if (v.source_entity_type === 'payroll_run') entry.accrual = v;
      if (v.source_entity_type === 'payroll_run_contrib') entry.contrib = v;
      postedByRun.set(v.source_entity_id, entry);
    }

    const runs = (runsRes.data ?? []) as Array<{
      id: string;
      month: number;
      year: number;
      status: string;
      total_gross: number | string;
      total_deductions: number | string;
      total_contributions: number | string;
      total_net: number | string;
      employee_count: number;
      locked_at: string | null;
      paid_at: string | null;
    }>;

    return Promise.all(
      runs.map(async (run) => {
        const breakdown = await computeRunBreakdown(
          run.id,
          Number(run.total_gross),
          Number(run.total_net),
          Number(run.total_contributions)
        );
        const posted = postedByRun.get(run.id);
        return {
          ...run,
          total_gross: round2(run.total_gross),
          total_deductions: round2(run.total_deductions),
          total_contributions: round2(run.total_contributions),
          total_net: round2(run.total_net),
          breakdown,
          posted_voucher: posted?.accrual ?? null,
          posted_contrib_voucher: posted?.contrib ?? null,
        };
      })
    );
  }

  static async postPayrollRun(scope: AccountsScope, runId: string) {
    const { data: run, error } = await supabase
      .from('payroll_runs')
      .select('*')
      .eq('organization_id', scope.organizationId)
      .eq('id', runId)
      .maybeSingle();

    if (error) throw new AccountsServiceError(error.message, 500);
    if (!run) throw new AccountsServiceError('Payroll run not found', 404);

    if (!['approved', 'locked', 'paid'].includes(run.status)) {
      throw new AccountsServiceError(
        `Payroll run must be approved, locked, or paid before posting (current: ${run.status})`,
        400
      );
    }

    const b = await computeRunBreakdown(
      run.id,
      Number(run.total_gross),
      Number(run.total_net),
      Number(run.total_contributions)
    );

    if (b.gross <= 0) {
      throw new AccountsServiceError('Payroll run has zero gross salary; nothing to post.', 400);
    }

    const ledgerMap = await getLedgerMapByCode(scope, [
      'EXP-SAL-01',
      'EXP-STAT-01',
      'LIA-SAL-PAY',
      'LIA-PF-PAY',
      'LIA-ESI-PAY',
      'LIA-PT-PAY',
      'LIA-TDS-192',
      'AST-EMP-ADV',
    ]);

    const periodLabel = `${String(run.month).padStart(2, '0')}/${run.year}`;
    const voucherDate = lastDayOfMonth(run.year, run.month);

    const accrualLines: AccVoucherLineInput[] = [
      {
        ledger_id: requireLedger(ledgerMap, 'EXP-SAL-01'),
        dr_cr: 'DR',
        amount: b.gross,
        line_narration: `Gross salary for ${periodLabel}`,
      },
    ];

    let creditsSum = 0;
    const addCr = (code: string, amount: number, note: string) => {
      const a = round2(amount);
      if (a <= 0) return;
      accrualLines.push({
        ledger_id: requireLedger(ledgerMap, code),
        dr_cr: 'CR',
        amount: a,
        line_narration: note,
      });
      creditsSum = round2(creditsSum + a);
    };

    addCr('LIA-PF-PAY', b.emp_pf, `Employee PF (${periodLabel})`);
    addCr('LIA-ESI-PAY', b.emp_esi, `Employee ESI (${periodLabel})`);
    addCr('LIA-PT-PAY', b.pt, `Professional Tax (${periodLabel})`);
    addCr('LIA-TDS-192', b.tds_192, `Salary TDS u/s 192 (${periodLabel})`);
    addCr('AST-EMP-ADV', b.loan_recovery, `Loan/Advance recovery (${periodLabel})`);

    // Put any remaining balancing figure (net + unclassified deductions) into Salaries Payable
    const residual = round2(b.gross - creditsSum);
    if (residual < 0) {
      throw new AccountsServiceError(
        `Deductions (${creditsSum}) exceed gross salary (${b.gross}); verify payroll run lines.`,
        422
      );
    }
    if (residual > 0) {
      addCr('LIA-SAL-PAY', residual, `Net Salary Payable (${periodLabel})`);
    }

    const accrualVoucher = await AccountsService.postVoucher(scope, {
      voucher_type: 'journal',
      voucher_date: voucherDate,
      reference_no: `PAY-${run.year}-${String(run.month).padStart(2, '0')}`,
      narration: `Payroll accrual for ${periodLabel} (${run.employee_count} employees)`,
      source_module: 'hrms',
      source_entity_type: 'payroll_run',
      source_entity_id: run.id,
      lines: accrualLines,
    });

    // Optional Employer Contribution journal
    const contribTotal = round2(b.employer_pf + b.employer_esi + b.other_contributions);
    let contribVoucher = null;
    if (contribTotal > 0) {
      const contribLines: AccVoucherLineInput[] = [
        {
          ledger_id: requireLedger(ledgerMap, 'EXP-STAT-01'),
          dr_cr: 'DR',
          amount: contribTotal,
          line_narration: `Employer statutory contributions (${periodLabel})`,
        },
      ];
      if (b.employer_pf > 0) {
        contribLines.push({
          ledger_id: requireLedger(ledgerMap, 'LIA-PF-PAY'),
          dr_cr: 'CR',
          amount: b.employer_pf,
          line_narration: `Employer PF/EPS/EDLI (${periodLabel})`,
        });
      }
      if (b.employer_esi > 0) {
        contribLines.push({
          ledger_id: requireLedger(ledgerMap, 'LIA-ESI-PAY'),
          dr_cr: 'CR',
          amount: b.employer_esi,
          line_narration: `Employer ESI (${periodLabel})`,
        });
      }
      if (b.other_contributions > 0) {
        contribLines.push({
          ledger_id: requireLedger(ledgerMap, 'LIA-PF-PAY'),
          dr_cr: 'CR',
          amount: b.other_contributions,
          line_narration: `Other employer contributions (${periodLabel})`,
        });
      }

      contribVoucher = await AccountsService.postVoucher(scope, {
        voucher_type: 'journal',
        voucher_date: voucherDate,
        reference_no: `PAYC-${run.year}-${String(run.month).padStart(2, '0')}`,
        narration: `Employer PF/ESI contributions for ${periodLabel}`,
        source_module: 'hrms',
        source_entity_type: 'payroll_run_contrib',
        source_entity_id: run.id,
        lines: contribLines,
      });
    }

    return { accrual_voucher: accrualVoucher, contrib_voucher: contribVoucher };
  }

  static async getStatutoryDues(scope: AccountsScope) {
    const definitions = [
      { code: 'LIA-TDS-192', label: 'TDS Payable (Sec 192 - Salary)', due_rule: '7th of next month', due_date: nextMonthDueDate(7) },
      { code: 'LIA-PF-PAY', label: 'EPF / EPS Payable (Emp + Employer)', due_rule: '15th of next month', due_date: nextMonthDueDate(15) },
      { code: 'LIA-ESI-PAY', label: 'ESI Payable (Emp + Employer)', due_rule: '15th of next month', due_date: nextMonthDueDate(15) },
      { code: 'LIA-PT-PAY', label: 'Professional Tax (PT) Payable', due_rule: 'State-specific monthly', due_date: nextMonthDueDate(20) },
      { code: 'LIA-SAL-PAY', label: 'Net Salaries Payable', due_rule: 'Per org pay day', due_date: nextMonthDueDate(5) },
      { code: 'LIA-FNF-PAY', label: 'Full & Final Settlement Payable', due_rule: 'Within 2–30 days of exit', due_date: nextMonthDueDate(30) },
    ];

    const codes = definitions.map((d) => d.code);
    const { data, error } = await supabase
      .from('acc_ledgers')
      .select('id, code, name, current_balance, current_balance_type')
      .eq('organization_id', scope.organizationId)
      .in('code', codes);

    if (error) throw new AccountsServiceError(error.message, 500);

    const byCode = new Map<string, { id: string; code: string; name: string; current_balance: number; current_balance_type: string }>();
    for (const row of (data ?? []) as Array<{ id: string; code: string; name: string; current_balance: number | string; current_balance_type: string }>) {
      byCode.set(row.code, {
        ...row,
        current_balance: round2(row.current_balance),
      });
    }

    return definitions.map((def) => {
      const ledger = byCode.get(def.code);
      const balanceCr =
        ledger && ledger.current_balance_type === 'CR' ? round2(ledger.current_balance) : 0;
      return {
        ...def,
        ledger_id: ledger?.id ?? null,
        ledger_name: ledger?.name ?? def.label,
        payable_amount: balanceCr,
        is_configured: Boolean(ledger),
      };
    });
  }

  static async remitStatutoryDue(
    scope: AccountsScope,
    input: {
      ledger_id: string;
      bank_ledger_id: string;
      amount: number;
      payment_date?: string;
      challan_ref?: string;
      narration?: string;
    }
  ) {
    const amount = round2(input.amount);
    if (!input.ledger_id || !input.bank_ledger_id) {
      throw new AccountsServiceError('Payable ledger and bank ledger are required', 400);
    }
    if (amount <= 0) {
      throw new AccountsServiceError('Remittance amount must be greater than zero', 400);
    }

    return AccountsService.postVoucher(scope, {
      voucher_type: 'payment',
      voucher_date: input.payment_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: input.ledger_id,
      reference_no: input.challan_ref?.trim() || null,
      narration: input.narration?.trim() || 'Statutory remittance / payroll payout',
      source_module: 'hrms',
      lines: [
        { ledger_id: input.ledger_id, dr_cr: 'DR', amount, line_narration: 'Statutory liability cleared' },
        { ledger_id: input.bank_ledger_id, dr_cr: 'CR', amount, line_narration: 'Bank remittance' },
      ],
    });
  }

  static async listLoans(scope: AccountsScope) {
    const [loansRes, postedRes, advLedgerRes] = await Promise.all([
      supabase
        .from('employee_loans')
        .select('*, employee:users!employee_loans_employee_id_fkey(id, name, email, department)')
        .eq('organization_id', scope.organizationId)
        .order('created_at', { ascending: false }),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, source_entity_id')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'hrms')
        .eq('source_entity_type', 'employee_loan')
        .eq('is_cancelled', false),
      supabase
        .from('acc_ledgers')
        .select('id, current_balance, current_balance_type')
        .eq('organization_id', scope.organizationId)
        .eq('code', 'AST-EMP-ADV')
        .maybeSingle(),
    ]);

    if (loansRes.error) throw new AccountsServiceError(loansRes.error.message, 500);

    const postedMap = new Map<string, { id: string; voucher_no: string }>();
    for (const v of (postedRes.data ?? []) as Array<{ id: string; voucher_no: string; source_entity_id: string | null }>) {
      if (v.source_entity_id) postedMap.set(v.source_entity_id, { id: v.id, voucher_no: v.voucher_no });
    }

    const loans = ((loansRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      ...row,
      principal: round2(row.principal),
      emi: round2(row.emi),
      outstanding: round2(row.outstanding),
      disbursed_voucher: postedMap.get(String(row.id)) ?? null,
    }));

    return {
      loans,
      advance_ledger_balance: advLedgerRes.data
        ? round2((advLedgerRes.data as { current_balance: number }).current_balance)
        : 0,
      advance_ledger_type: advLedgerRes.data
        ? String((advLedgerRes.data as { current_balance_type: string }).current_balance_type)
        : 'DR',
    };
  }

  static async disburseLoan(
    scope: AccountsScope,
    loanId: string,
    input: { bank_ledger_id: string; payment_date?: string; reference_no?: string }
  ) {
    if (!input.bank_ledger_id) {
      throw new AccountsServiceError('bank_ledger_id is required', 400);
    }

    const { data: loan, error } = await supabase
      .from('employee_loans')
      .select('id, principal, reason, employee:users!employee_loans_employee_id_fkey(name)')
      .eq('organization_id', scope.organizationId)
      .eq('id', loanId)
      .maybeSingle();

    if (error) throw new AccountsServiceError(error.message, 500);
    if (!loan) throw new AccountsServiceError('Employee loan not found', 404);

    const ledgerMap = await getLedgerMapByCode(scope, ['AST-EMP-ADV']);
    const advLedgerId = requireLedger(ledgerMap, 'AST-EMP-ADV');
    const empName = (loan as { employee?: { name?: string } | null }).employee?.name || 'Employee';
    const amount = round2((loan as { principal: number }).principal);

    return AccountsService.postVoucher(scope, {
      voucher_type: 'payment',
      voucher_date: input.payment_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: advLedgerId,
      reference_no: input.reference_no?.trim() || null,
      narration: `Loan/Advance disbursed to ${empName}${loan.reason ? ` — ${loan.reason}` : ''}`,
      source_module: 'hrms',
      source_entity_type: 'employee_loan',
      source_entity_id: loanId,
      lines: [
        { ledger_id: advLedgerId, dr_cr: 'DR', amount, line_narration: `Advance to ${empName}` },
        { ledger_id: input.bank_ledger_id, dr_cr: 'CR', amount, line_narration: 'Bank disbursement' },
      ],
    });
  }

  static async listAdjustments(scope: AccountsScope) {
    const { data, error } = await supabase
      .from('payroll_adjustments')
      .select('*, employee:users!payroll_adjustments_employee_id_fkey(id, name, email, department)')
      .eq('organization_id', scope.organizationId)
      .order('year', { ascending: false })
      .order('month', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) throw new AccountsServiceError(error.message, 500);
    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      ...row,
      amount: round2(row.amount),
    }));
  }
}
