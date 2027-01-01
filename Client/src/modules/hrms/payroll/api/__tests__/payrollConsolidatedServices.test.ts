import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  EmployeeLoan,
  EmployeeSalaryAssignment,
  PayrollAdjustment,
  PayrollRun,
  PayrollRunEmployee,
  PayrollSettings,
  SalaryComponent,
  SalaryStructure,
} from '../../types';
import { createPayrollId } from '../../utils/id';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const EMP_ID = '33333333-3333-4333-8333-333333333333';
const COMP_BASIC_ID = '44444444-4444-4444-8444-444444444401';
const COMP_SPEC_ID = '44444444-4444-4444-8444-444444444402';
const COMP_DELETED_ID = '44444444-4444-4444-8444-444444444499';
const STRUCT_ID = '55555555-5555-4555-8555-555555555555';
const ASSIGN_ID = '66666666-6666-4666-8666-666666666666';
const LOAN_ID = '77777777-7777-4777-8777-777777777777';
const RUN_ID = '88888888-8888-4888-8888-888888888888';

const DROPPED_TABLES = new Set([
  'salary_structure_components',
  'employee_component_overrides',
  'statutory_config',
  'payroll_run_lines',
  'employee_loan_repayments',
  'payslip_templates',
  'payslips',
  'payroll',
  'payroll_config',
  'payroll_sync_logs',
]);

type DbState = {
  users: Array<Record<string, unknown>>;
  payroll_settings: PayrollSettings[];
  salary_components: SalaryComponent[];
  salary_structures: SalaryStructure[];
  employee_salary_assignments: EmployeeSalaryAssignment[];
  payroll_runs: PayrollRun[];
  payroll_run_employees: PayrollRunEmployee[];
  payroll_adjustments: PayrollAdjustment[];
  employee_loans: EmployeeLoan[];
  payroll_audit_log: Array<Record<string, unknown>>;
  holidays: Array<Record<string, unknown>>;
  leave_types: Array<Record<string, unknown>>;
  working_day_plans: Array<Record<string, unknown>>;
  attendance: Array<Record<string, unknown>>;
  leave_requests: Array<Record<string, unknown>>;
  queriedTables: string[];
};

const { mockState } = vi.hoisted(() => ({
  mockState: {
    db: {
      users: [],
      payroll_settings: [],
      salary_components: [],
      salary_structures: [],
      employee_salary_assignments: [],
      payroll_runs: [],
      payroll_run_employees: [],
      payroll_adjustments: [],
      employee_loans: [],
      payroll_audit_log: [],
      holidays: [],
      leave_types: [],
      working_day_plans: [],
      attendance: [],
      leave_requests: [],
      queriedTables: [],
    } as DbState,
    rpcCalls: [] as Array<{ fn: string; args: unknown }>,
  },
}));

function getRowValue(row: Record<string, unknown>, path: string): unknown {
  return row[path];
}

function createTableBuilder(tableName: string) {
  mockState.db.queriedTables.push(tableName);
  if (DROPPED_TABLES.has(tableName)) {
    throw new Error(`Forbidden Supabase query on dropped table "${tableName}"`);
  }

  let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  let writePayload: Record<string, unknown> | Array<Record<string, unknown>> | null = null;
  let upsertConflictCol = 'id';
  let selectClause = '*';
  const filters: Array<(row: Record<string, unknown>) => boolean> = [];
  const orders: Array<{ col: string; ascending: boolean }> = [];
  let part: [number, number] | null = null;
  let limitCount: number | null = null;

  const getRowsRef = (): Array<Record<string, unknown>> => {
    const key = tableName as Exclude<keyof DbState, 'queriedTables'>;
    return (mockState.db[key] as Array<Record<string, unknown>>) || [];
  };

  const setRowsRef = (next: Array<Record<string, unknown>>) => {
    const key = tableName as Exclude<keyof DbState, 'queriedTables'>;
    (mockState.db[key] as unknown) = next;
  };

  const hydrateJoins = (row: Record<string, unknown>): Record<string, unknown> => {
    if (
      tableName === 'payroll_run_employees' &&
      selectClause.includes('run:payroll_runs')
    ) {
      const run = mockState.db.payroll_runs.find((r) => r.id === row.run_id) || null;
      return { ...row, run };
    }
    return { ...row };
  };

  const applyFilters = (rows: Array<Record<string, unknown>>) =>
    rows.filter((row) => filters.every((fn) => fn(row)));

  const execute = (): { data: unknown; error: null | { message: string } } => {
    const nowIso = new Date().toISOString();
    const current = getRowsRef();

    if (op === 'insert') {
      const items = (Array.isArray(writePayload) ? writePayload : [writePayload]).filter(
        Boolean
      ) as Array<Record<string, unknown>>;
      const inserted = items.map((item) => ({
        id: item.id || createPayrollId(),
        created_at: item.created_at || nowIso,
        updated_at: item.updated_at || nowIso,
        ...(tableName === 'payroll_settings'
          ? { statutory_configs: {}, payslip_templates: [] }
          : {}),
        ...item,
      }));
      setRowsRef([...current, ...inserted]);
      return { data: inserted.map(hydrateJoins), error: null };
    }

    if (op === 'upsert') {
      const items = (Array.isArray(writePayload) ? writePayload : [writePayload]).filter(
        Boolean
      ) as Array<Record<string, unknown>>;
      const copy = [...current];
      const resultRows: Array<Record<string, unknown>> = [];

      for (const item of items) {
        const idx = copy.findIndex((r) => r[upsertConflictCol] === item[upsertConflictCol]);
        if (idx >= 0) {
          copy[idx] = { ...copy[idx], ...item, updated_at: item.updated_at || nowIso };
          resultRows.push(copy[idx]);
        } else {
          const created = {
            id: item.id || createPayrollId(),
            created_at: nowIso,
            updated_at: nowIso,
            ...(tableName === 'payroll_settings'
              ? { statutory_configs: {}, payslip_templates: [] }
              : {}),
            ...item,
          };
          copy.push(created);
          resultRows.push(created);
        }
      }
      setRowsRef(copy);
      return { data: resultRows.map(hydrateJoins), error: null };
    }

    if (op === 'update') {
      const patch = (writePayload || {}) as Record<string, unknown>;
      const updatedRows: Array<Record<string, unknown>> = [];
      const next = current.map((row) => {
        if (filters.every((fn) => fn(row))) {
          const merged = { ...row, ...patch };
          updatedRows.push(merged);
          return merged;
        }
        return row;
      });
      setRowsRef(next);
      return { data: updatedRows.map(hydrateJoins), error: null };
    }

    if (op === 'delete') {
      const remaining: Array<Record<string, unknown>> = [];
      const deleted: Array<Record<string, unknown>> = [];
      for (const row of current) {
        if (filters.every((fn) => fn(row))) deleted.push(row);
        else remaining.push(row);
      }
      setRowsRef(remaining);
      return { data: deleted.map(hydrateJoins), error: null };
    }

    let matched = applyFilters(current).map(hydrateJoins);
    if (orders.length > 0) {
      matched = [...matched].sort((a, b) => {
        for (const o of orders) {
          const av = a[o.col];
          const bv = b[o.col];
          if (av === bv) continue;
          const cmp = String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
          return o.ascending ? cmp : -cmp;
        }
        return 0;
      });
    }
    if (part) matched = matched.slice(part[0], part[1] + 1);
    if (limitCount !== null) {
      matched = matched.slice(0, limitCount);
    }
    return { data: matched, error: null };
  };

  const builder = {
    select(cols = '*') {
      selectClause = cols;
      return builder;
    },
    insert(rows: Record<string, unknown> | Array<Record<string, unknown>>) {
      op = 'insert';
      writePayload = rows;
      return builder;
    },
    update(patch: Record<string, unknown>) {
      op = 'update';
      writePayload = patch;
      return builder;
    },
    upsert(
      rows: Record<string, unknown> | Array<Record<string, unknown>>,
      options?: { onConflict?: string }
    ) {
      op = 'upsert';
      writePayload = rows;
      if (options?.onConflict) upsertConflictCol = options.onConflict;
      return builder;
    },
    delete() {
      op = 'delete';
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push((row) => getRowValue(row, col) === val);
      return builder;
    },
    neq(col: string, val: unknown) {
      filters.push((row) => getRowValue(row, col) !== val);
      return builder;
    },
    in(col: string, vals: unknown[]) {
      const set = new Set(vals);
      filters.push((row) => set.has(getRowValue(row, col)));
      return builder;
    },
    gte(col: string, val: unknown) {
      filters.push((row) => String(getRowValue(row, col) ?? '') >= String(val ?? ''));
      return builder;
    },
    lte(col: string, val: unknown) {
      filters.push((row) => String(getRowValue(row, col) ?? '') <= String(val ?? ''));
      return builder;
    },
    or() {
      return builder;
    },
    order(col: string, opts?: { ascending?: boolean }) {
      orders.push({ col, ascending: opts?.ascending ?? true });
      return builder;
    },
    limit(n: number) {
      limitCount = n;
      return builder;
    },
    range(from: number, to: number) {
      part = [from, to];
      return builder;
    },
    async single() {
      const res = execute();
      const rows = (res.data as Array<Record<string, unknown>>) || [];
      if (rows.length === 0) {
        return { data: null, error: { message: 'No rows found' } };
      }
      return { data: rows[0], error: null };
    },
    async maybeSingle() {
      const res = execute();
      const rows = (res.data as Array<Record<string, unknown>>) || [];
      return { data: rows[0] || null, error: null };
    },
    then<TResult1 = unknown, TResult2 = never>(
      onFulfilled?: ((value: { data: unknown; error: null | { message: string } }) => TResult1 | PromiseLike<TResult1>) | null,
      onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) {
      return Promise.resolve(execute()).then(onFulfilled, onRejected);
    },
  };

  return builder;
}

vi.mock('@core/supabase/client', () => ({
  supabase: {
    from: (table: string) => createTableBuilder(table),
    rpc: async (fn: string, args: unknown) => {
      mockState.rpcCalls.push({ fn, args });
      return { data: null, error: { message: 'mocked rpc unavailable' } };
    },
  },
}));

import { LoanService } from '../loanService';
import { PayrollRunService } from '../payrollRunService';
import { PayslipService } from '../payslipService';
import { SalaryAssignmentService } from '../salaryAssignmentService';
import { SalaryComponentService } from '../salaryComponentService';
import { SalaryStructureService } from '../salaryStructureService';
import { StatutoryConfigService } from '../statutoryConfigService';

const NOW = '2026-11-01T00:00:00.000Z';

function seedBaseFixtures() {
  mockState.db = {
    users: [
      {
        id: ORG_ID,
        name: 'Vishray Technology',
        email: 'org@vishray.test',
        role: 'organization',
        status: 'active',
        address: 'Sector 62',
        city: 'Noida',
        state: 'Uttar Pradesh',
      },
      {
        id: ADMIN_ID,
        name: 'Admin User',
        email: 'admin@vishray.test',
        role: 'administrator',
        organization_id: ORG_ID,
        status: 'active',
      },
      {
        id: EMP_ID,
        name: 'Aditi Srivastava',
        email: 'aditi@vishray.test',
        role: 'employee',
        organization_id: ORG_ID,
        status: 'active',
        employee_id: 'MG20',
        department: 'Engineering',
        designation: 'Software Engineer',
        state: 'Maharashtra',
        date_of_joining: '2025-01-10',
        hrms_team_only: false,
      },
    ],
    payroll_settings: [
      {
        id: '99999999-9999-4999-8999-999999999999',
        organization_id: ORG_ID,
        financial_year_start_month: 4,
        pay_cycle: 'monthly',
        days_basis: 'calendar',
        rounding_rule: 'round_half_up',
        round_net_to_whole_rupee: true,
        pay_day: 1,
        lop_from_attendance: true,
        include_weekly_off_as_paid: true,
        currency: 'INR',
        statutory_configs: {
          PF: {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            organization_id: ORG_ID,
            type: 'PF',
            effective_from: '2026-04-01',
            effective_to: null,
            created_at: NOW,
            updated_at: NOW,
            config: {
              ee_rate_percent: 12,
              er_rate_percent: 12,
              wage_ceiling: 15000,
              eps_rate_percent: 8.33,
              epf_diff_rate_percent: 3.67,
              edli_rate_percent: 0.5,
              admin_rate_percent: 0.5,
              allow_actual_wage: false,
            },
          },
        },
        payslip_templates: [
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            organization_id: ORG_ID,
            name: 'Standard Payslip Template',
            is_default: true,
            layout: { header: { showLogo: true, primaryColor: '#0D9488' } },
            created_at: NOW,
            updated_at: NOW,
          },
        ],
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    salary_components: [
      {
        id: COMP_BASIC_ID,
        organization_id: ORG_ID,
        code: 'BASIC',
        name: 'Basic Salary',
        type: 'income',
        calc_type: 'percentage',
        percentage_of: 'CTC',
        default_value: 50,
        formula: null,
        is_taxable: true,
        is_statutory: true,
        is_part_of_ctc: true,
        is_pro_rata: true,
        is_recurring: true,
        show_on_payslip: true,
        payslip_order: 10,
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: COMP_SPEC_ID,
        organization_id: ORG_ID,
        code: 'SPECIAL',
        name: 'Special Allowance',
        type: 'income',
        calc_type: 'formula',
        percentage_of: null,
        default_value: 0,
        formula: 'MAX(0, (CTC / 12) - BASIC)',
        is_taxable: true,
        is_statutory: false,
        is_part_of_ctc: true,
        is_pro_rata: true,
        is_recurring: true,
        show_on_payslip: true,
        payslip_order: 20,
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    salary_structures: [
      {
        id: STRUCT_ID,
        organization_id: ORG_ID,
        name: 'Simple CTC Structure',
        description: 'Consolidated test structure',
        is_active: true,
        components: [
          {
            id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
            structure_id: STRUCT_ID,
            component_id: COMP_BASIC_ID,
            sort_order: 1,
            override_calc_type: null,
            override_value: null,
            override_formula: null,
            created_at: NOW,
            updated_at: NOW,
          },
          {
            id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
            structure_id: STRUCT_ID,
            component_id: COMP_SPEC_ID,
            sort_order: 2,
            override_calc_type: null,
            override_value: null,
            override_formula: null,
            created_at: NOW,
            updated_at: NOW,
          },
          {
            // Stale binding whose component was deleted should be gracefully omitted on hydration
            id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
            structure_id: STRUCT_ID,
            component_id: COMP_DELETED_ID,
            sort_order: 3,
            override_calc_type: null,
            override_value: null,
            override_formula: null,
            created_at: NOW,
            updated_at: NOW,
          },
        ],
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    employee_salary_assignments: [
      {
        id: ASSIGN_ID,
        organization_id: ORG_ID,
        employee_id: EMP_ID,
        structure_id: STRUCT_ID,
        ctc_annual: 600000,
        gross_monthly: null,
        effective_from: '2026-04-01',
        effective_to: null,
        overrides: [
          {
            id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
            assignment_id: ASSIGN_ID,
            component_id: COMP_BASIC_ID,
            fixed_value: 25000,
            percentage: null,
            created_at: NOW,
            updated_at: NOW,
          },
        ],
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    payroll_runs: [
      {
        id: RUN_ID,
        organization_id: ORG_ID,
        month: 11,
        year: 2026,
        status: 'draft',
        total_gross: 0,
        total_deductions: 0,
        total_contributions: 0,
        total_net: 0,
        employee_count: 0,
        processed_by: ADMIN_ID,
        metadata: {},
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    payroll_run_employees: [],
    payroll_adjustments: [
      {
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01',
        organization_id: ORG_ID,
        employee_id: EMP_ID,
        month: 11,
        year: 2026,
        label: 'Spot Bonus',
        type: 'earning',
        amount: 2000,
        reason: 'Festival bonus',
        status: 'pending',
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    employee_loans: [
      {
        id: LOAN_ID,
        organization_id: ORG_ID,
        employee_id: EMP_ID,
        principal: 10000,
        emi: 2500,
        start_month: 10,
        start_year: 2026,
        outstanding: 7500,
        status: 'active',
        reason: 'Medical advance',
        repayments: [
          {
            id: 'rep-oct-2026',
            loan_id: LOAN_ID,
            run_employee_id: 'old-oct-run-emp',
            amount: 2500,
            repayment_date: '2026-10-31',
            notes: 'Recovered in Oct 2026',
            created_at: '2026-10-31T10:00:00Z',
          },
        ],
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    payroll_audit_log: [
      {
        id: 'log-assign-approved',
        organization_id: ORG_ID,
        entity: 'employee_salary_assignment',
        entity_id: ASSIGN_ID,
        action: 'ASSIGNMENT_APPROVED',
        new_value: { status: 'approved', reviewed_by: ADMIN_ID, reviewed_by_name: 'Admin User' },
        user_id: ADMIN_ID,
        at: NOW,
      },
    ],
    holidays: [],
    leave_types: [],
    working_day_plans: [],
    attendance: [
      // Give Aditi full present days in Nov 2026 so net_pay comfortably covers 2500 EMI
      ...Array.from({ length: 20 }, (_, i) => ({
        user_id: EMP_ID,
        date: `2026-11-${String(i + 2).padStart(2, '0')}`,
        status: 'present',
        total_work_hours: 8,
      })),
    ],
    leave_requests: [],
    queriedTables: [],
  };
  mockState.rpcCalls = [];
}

describe('Payroll 9-Table Consolidated JSONB Schema Services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedBaseFixtures();
  });

  it('StatutoryConfigService reads/writes inside payroll_settings.statutory_configs without touching statutory_config', async () => {
    const initial = await StatutoryConfigService.getConfigs(ORG_ID);
    expect(initial.PF?.config.ee_rate_percent).toBe(12);
    expect(initial.ESI).toBeNull();

    const savedEsi = await StatutoryConfigService.saveConfig(
      ORG_ID,
      'ESI',
      { ee_rate_percent: 0.75, er_rate_percent: 3.25, wage_ceiling: 21000 },
      '2026-11-01',
      ADMIN_ID
    );

    expect(savedEsi.type).toBe('ESI');
    const after = await StatutoryConfigService.getConfigs(ORG_ID);
    expect(after.PF?.config.ee_rate_percent).toBe(12);
    expect(after.ESI?.config.wage_ceiling).toBe(21000);
    expect(mockState.db.payroll_audit_log.some((l) => l.action === 'STATUTORY_ESI_UPDATED')).toBe(true);
    expect(mockState.db.queriedTables).not.toContain('statutory_config');
  });

  it('PayslipService manages templates in payroll_settings.payslip_templates and payslip_meta on payroll_run_employees', async () => {
    const tpls = await PayslipService.getTemplates(ORG_ID);
    expect(tpls).toHaveLength(1);
    expect(tpls[0].is_default).toBe(true);

    const created = await PayslipService.createTemplate(ORG_ID, {
      name: 'Executive Clean Layout',
      is_default: true,
      layout: { header: { primaryColor: '#0F766E' } },
    });

    const updatedList = await PayslipService.getTemplates(ORG_ID);
    expect(updatedList).toHaveLength(2);
    expect(updatedList.find((t) => t.id === created.id)?.is_default).toBe(true);
    expect(updatedList.find((t) => t.id === tpls[0].id)?.is_default).toBe(false);

    await expect(PayslipService.deleteTemplate(created.id, ORG_ID)).rejects.toThrow(
      /Cannot delete the default template/i
    );
    await PayslipService.deleteTemplate(tpls[0].id, ORG_ID);
    expect(await PayslipService.getTemplates(ORG_ID)).toHaveLength(1);

    // Calculate run first, then check getPayslipDetail & recordPayslipGeneration
    const calc = await PayrollRunService.calculateRun(ORG_ID, RUN_ID);
    const runEmpId = calc.employees[0].id;

    const firstRev = await PayslipService.recordPayslipGeneration(runEmpId, created.id, 'p1.pdf');
    expect(firstRev.version).toBe(1);

    const secondRev = await PayslipService.recordPayslipGeneration(runEmpId, created.id, 'p2.pdf');
    expect(secondRev.version).toBe(2);

    const detail = await PayslipService.getPayslipDetail(runEmpId);
    expect(detail.payslipRecord?.version).toBe(2);
    expect(detail.runEmployee.lines?.length).toBeGreaterThan(0);
    expect(mockState.db.queriedTables).not.toContain('payslips');
    expect(mockState.db.queriedTables).not.toContain('payslip_templates');
  });

  it('SalaryStructureService and SalaryAssignmentService hydrate embedded JSONB components and overrides', async () => {
    const structures = await SalaryStructureService.getStructures(ORG_ID);
    expect(structures).toHaveLength(1);
    // Deleted component ID is cleanly omitted on hydration
    expect(structures[0].components?.map((c) => c.component_id)).toEqual([
      COMP_BASIC_ID,
      COMP_SPEC_ID,
    ]);
    expect(structures[0].components?.[0].component?.code).toBe('BASIC');

    const savedStruct = await SalaryStructureService.saveStructure(ORG_ID, {
      name: 'Minimalist Structure',
      is_active: true,
      components: [{ component_id: COMP_BASIC_ID, sort_order: 1 }],
    });
    expect(savedStruct.components).toHaveLength(1);
    expect(savedStruct.components?.[0].component?.code).toBe('BASIC');

    const newAssign = await SalaryAssignmentService.assignSalary(ORG_ID, {
      employee_id: EMP_ID,
      structure_id: savedStruct.id,
      ctc_annual: 720000,
      effective_from: '2026-12-01',
      created_by: ADMIN_ID,
      autoApprove: true,
      overrides: [{ component_id: COMP_BASIC_ID, fixed_value: 30000 }],
    });

    expect(newAssign.overrides).toHaveLength(1);
    expect(newAssign.overrides?.[0].component?.code).toBe('BASIC');
    expect(newAssign.structure?.id).toBe(savedStruct.id);
    expect(mockState.db.queriedTables).not.toContain('salary_structure_components');
    expect(mockState.db.queriedTables).not.toContain('employee_component_overrides');
  });

  it('PayrollRunService embeds lines in payroll_run_employees, posts EMI on lock idempotently, and reverses cleanly on reopen', async () => {
    // 1. Calculate Run
    const calculated = await PayrollRunService.calculateRun(ORG_ID, RUN_ID);
    expect(calculated.run.status).toBe('calculated');
    expect(calculated.employees).toHaveLength(1);

    const runEmp = calculated.employees[0];
    expect(runEmp.lines?.some((l) => l.component_code === 'BASIC')).toBe(true);
    expect(runEmp.lines?.some((l) => l.component_code.startsWith('ADV_EMI_'))).toBe(true);

    // 2. Lock Run -> Loan repayment appended & adjustment marked applied
    await PayrollRunService.updateRunStatus(ORG_ID, RUN_ID, 'locked', ADMIN_ID);

    let repayments = await LoanService.getRepayments(LOAN_ID);
    expect(repayments).toHaveLength(2);
    expect(repayments[0].run_employee_id).toBe(runEmp.id);
    expect(repayments[0].amount).toBe(2500);

    let loans = await LoanService.getLoans(ORG_ID, EMP_ID);
    expect(loans[0].outstanding).toBe(5000);
    expect(mockState.db.payroll_adjustments[0].status).toBe('applied');

    // 3. Mark Paid -> Strictly idempotent (must NOT double-deduct loan EMI)
    await PayrollRunService.updateRunStatus(ORG_ID, RUN_ID, 'paid', ADMIN_ID);
    repayments = await LoanService.getRepayments(LOAN_ID);
    expect(repayments).toHaveLength(2);
    loans = await LoanService.getLoans(ORG_ID, EMP_ID);
    expect(loans[0].outstanding).toBe(5000);

    // 4. Reopen Run -> Reverses Nov repayment only, preserves Oct repayment, restores outstanding & adjustments
    const reopened = await PayrollRunService.reopenRun(
      ORG_ID,
      RUN_ID,
      ADMIN_ID,
      'Recalculating attendance regularization'
    );
    expect(reopened.status).toBe('under_review');

    repayments = await LoanService.getRepayments(LOAN_ID);
    expect(repayments).toHaveLength(1);
    expect(repayments[0].id).toBe('rep-oct-2026');

    loans = await LoanService.getLoans(ORG_ID, EMP_ID);
    expect(loans[0].outstanding).toBe(7500);
    expect(loans[0].status).toBe('active');
    expect(mockState.db.payroll_adjustments[0].status).toBe('pending');

    // 5. Update loan status preserves existing embedded repayments JSONB
    await LoanService.updateLoan(ORG_ID, LOAN_ID, {
      status: 'paused',
      repayments: [], // Caller passing empty/stale field must be stripped
    });
    const updatedRepayments = await LoanService.getRepayments(LOAN_ID);
    expect(updatedRepayments).toHaveLength(1);

    expect(mockState.db.queriedTables).not.toContain('payroll_run_lines');
    expect(mockState.db.queriedTables).not.toContain('employee_loan_repayments');
  });

  it('pays a national holiday the company never entered, and only that day', async () => {
    Object.assign(mockState.db.payroll_runs[0], { month: 10 });
    const absentOn = async (day: number) => {
      mockState.db.payroll_run_employees = [];
      mockState.db.attendance = Array.from({ length: 31 }, (_, i) => ({
        user_id: EMP_ID,
        date: `2026-10-${String(i + 1).padStart(2, '0')}`,
        status: i + 1 === day ? 'absent' : 'present',
        total_work_hours: 8,
      }));
      return (await PayrollRunService.calculateRun(ORG_ID, RUN_ID)).employees[0];
    };
    const holiday = await absentOn(2); // Gandhi Jayanti
    const workingDay = await absentOn(5);
    expect(holiday.holidays).toBe(1);
    expect([holiday.lop_days, workingDay.lop_days]).toEqual([0, 1]);
    expect(holiday.net_pay).toBeGreaterThan(workingDay.net_pay);
  });

  it('SalaryComponentService.seedDefaults fallback populates embedded structure & template cleanly', async () => {
    mockState.db.salary_components = [];
    mockState.db.salary_structures = [];
    mockState.db.payroll_settings = [];

    await SalaryComponentService.seedDefaults(ORG_ID);

    expect(mockState.db.salary_components.length).toBeGreaterThanOrEqual(16);
    expect(mockState.db.salary_structures).toHaveLength(1);
    expect(mockState.db.salary_structures[0].components?.length).toBe(16);

    const templates = await PayslipService.getTemplates(ORG_ID);
    expect(templates).toHaveLength(1);
    expect(templates[0].name).toBe('Standard Payslip Template');

    const stat = await StatutoryConfigService.getConfigs(ORG_ID);
    expect(stat.PF).not.toBeNull();
    expect(stat.ESI).not.toBeNull();
    expect(stat.PT).not.toBeNull();

    // Ensure zero dropped tables were touched across the entire fallback seed
    for (const table of DROPPED_TABLES) {
      expect(mockState.db.queriedTables).not.toContain(table);
    }
  });
});
