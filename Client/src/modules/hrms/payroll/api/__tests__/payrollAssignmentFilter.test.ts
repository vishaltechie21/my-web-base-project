import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmployeeSalaryAssignment } from '../../types';
import type { PayrollUserBasic } from '../payrollUsersHelper';

const {
  mockFrom,
  mockFetchHrmsRosterEmployees,
  mockGetAssignments,
  mockGetSettings,
} = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockFetchHrmsRosterEmployees: vi.fn(),
  mockGetAssignments: vi.fn(),
  mockGetSettings: vi.fn(),
}));

vi.mock('@core/supabase/client', () => ({
  supabase: {
    from: mockFrom,
  },
}));

vi.mock('../payrollUsersHelper', () => ({
  fetchHrmsRosterEmployees: mockFetchHrmsRosterEmployees,
  fetchPayrollUsersMap: vi.fn(async () => new Map()),
}));

vi.mock('../salaryAssignmentService', () => ({
  SalaryAssignmentService: {
    getAssignments: mockGetAssignments,
  },
}));

vi.mock('../payrollSettingsService', () => ({
  PayrollSettingsService: {
    getSettings: mockGetSettings,
  },
}));

import {
  findAssignmentForPeriod,
  getMonthBounds,
  PayrollRunService,
} from '../payrollRunService';

/** Like the real database, never more than 1000 rows for one question. */
function createQueryChain(data: unknown[] = []) {
  const result = { data: data.slice(0, 1000), error: null };
  const chain: {
    select: () => typeof chain;
    eq: () => typeof chain;
    in: () => typeof chain;
    gte: () => typeof chain;
    lte: () => typeof chain;
    order: () => typeof chain;
    range: (from: number, to: number) => typeof chain;
    or: () => Promise<typeof result>;
    then: (
      onFulfilled?: ((value: typeof result) => unknown) | null,
      onRejected?: ((reason: unknown) => unknown) | null
    ) => Promise<unknown>;
  } = {
    select: () => chain,
    eq: () => chain,
    in: () => chain,
    gte: () => chain,
    lte: () => chain,
    order: () => chain,
    range: (from, to) => createQueryChain(data.slice(from, to + 1)),
    or: async () => result,
    then: (onFulfilled, onRejected) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

function makeEmp(
  id: string,
  name: string,
  overrides: Partial<PayrollUserBasic> = {}
): PayrollUserBasic {
  return {
    id,
    name,
    email: `${id}@example.com`,
    role: 'employee',
    status: 'active',
    employee_id: id.toUpperCase(),
    pan_number: 'ABCDE1234F',
    bank_account_number: '1234567890',
    bank_ifsc: 'HDFC0000123',
    ...overrides,
  };
}

function makeAssignment(
  id: string,
  employeeId: string,
  approvalStatus: 'approved' | 'pending' | 'rejected',
  effectiveFrom = '2026-04-01',
  effectiveTo: string | null = null,
  structureName = 'Standard CTC'
): EmployeeSalaryAssignment {
  return {
    id,
    organization_id: 'org-1',
    employee_id: employeeId,
    structure_id: 'struct-1',
    ctc_annual: 600000,
    effective_from: effectiveFrom,
    effective_to: effectiveTo,
    approval_status: approvalStatus,
    structure: {
      id: 'struct-1',
      organization_id: 'org-1',
      name: structureName,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

describe('Monthly Payroll Run — Assigned Salary Structure Filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSettings.mockResolvedValue({
      include_weekly_off_as_paid: true,
      lop_from_attendance: true,
    });
    mockFrom.mockImplementation(() => createQueryChain([]));
  });

  it('findAssignmentForPeriod prefers approved over pending and rejects out-of-window assignments', () => {
    const { monthStart, monthEnd } = getMonthBounds(8, 2026);
    const assignments: EmployeeSalaryAssignment[] = [
      makeAssignment('a-rejected', 'emp-1', 'rejected', '2026-01-01', null),
      makeAssignment('a-pending', 'emp-1', 'pending', '2026-08-01', null),
      makeAssignment('a-approved', 'emp-1', 'approved', '2026-06-01', null),
      makeAssignment('a-future', 'emp-2', 'approved', '2026-09-01', null),
    ];

    expect(findAssignmentForPeriod(assignments, 'emp-1', monthStart, monthEnd)?.id).toBe(
      'a-approved'
    );
    expect(findAssignmentForPeriod(assignments, 'emp-2', monthStart, monthEnd)).toBeNull();
    expect(findAssignmentForPeriod(assignments, 'emp-missing', monthStart, monthEnd)).toBeNull();
  });

  it('getMonthlyAttendancePreview returns only employees with non-rejected salary assignments for the month', async () => {
    const roster: PayrollUserBasic[] = [
      makeEmp('emp-approved', 'Aditi Srivastava'),
      makeEmp('emp-pending', 'Rahul Sharma'),
      makeEmp('emp-rejected', 'Vikram Rao'),
      makeEmp('emp-unassigned', 'Abhishek Broker'),
      makeEmp('emp-future', 'Neha Future'),
    ];
    const assignments: EmployeeSalaryAssignment[] = [
      makeAssignment('asg-1', 'emp-approved', 'approved', '2026-04-01', null, 'Executive CTC'),
      makeAssignment('asg-2', 'emp-pending', 'pending', '2026-08-01', null, 'Standard Staff'),
      makeAssignment('asg-3', 'emp-rejected', 'rejected', '2026-04-01', null, 'Draft CTC'),
      makeAssignment('asg-4', 'emp-future', 'approved', '2026-09-01', null, 'Future CTC'),
    ];

    mockFetchHrmsRosterEmployees.mockResolvedValue(roster);
    mockGetAssignments.mockResolvedValue(assignments);

    const rows = await PayrollRunService.getMonthlyAttendancePreview('org-1', 8, 2026);

    expect(rows.map((r) => r.employee.id)).toEqual(['emp-approved', 'emp-pending']);
    expect(rows[0].assignment).toMatchObject({
      structureName: 'Executive CTC',
      approvalStatus: 'approved',
    });
    expect(rows[1].assignment).toMatchObject({
      structureName: 'Standard Staff',
      approvalStatus: 'pending',
    });
  });

  it('getMonthlyAttendancePreview counts everybody when a month has more than 1000 attendance rows', async () => {
    const roster = Array.from({ length: 40 }, (_, index) => makeEmp(`emp-${index}`, `Employee ${index}`));
    mockFetchHrmsRosterEmployees.mockResolvedValue(roster);
    mockGetAssignments.mockResolvedValue(roster.map(({ id }) => makeAssignment(`asg-${id}`, id, 'approved')));
    const attendance = roster.flatMap(({ id }) =>
      Array.from({ length: 31 }, (_, day) => ({ user_id: id, date: `2026-08-${String(day + 1).padStart(2, '0')}`, status: 'present' }))
    );
    mockFrom.mockImplementation((table: string) => createQueryChain(table === 'attendance' ? attendance : []));

    const rows = await PayrollRunService.getMonthlyAttendancePreview('org-1', 8, 2026);

    expect(rows).toHaveLength(40);
    expect(new Set(rows.map(({ aggregate }) => aggregate.paidDays))).toEqual(new Set([31]));
  });

  it('getMonthlyAttendancePreview returns [] immediately when no employee has a salary structure', async () => {
    mockFetchHrmsRosterEmployees.mockResolvedValue([makeEmp('emp-1', 'Agent One')]);
    mockGetAssignments.mockResolvedValue([]);

    const rows = await PayrollRunService.getMonthlyAttendancePreview('org-1', 8, 2026);

    expect(rows).toEqual([]);
  });

  it('getPrecheckBlockers scopes compliance warnings to assigned staff and avoids false missing-assignment blocker when staff are assigned', async () => {
    const roster: PayrollUserBasic[] = [
      makeEmp('emp-ok', 'Assigned Staff', {
        bank_account_number: '111122223333',
        bank_ifsc: 'SBIN0001234',
        pan_number: 'ABCDE1234F',
      }),
      makeEmp('emp-broker-1', 'Broker Without Salary', {
        bank_account_number: null,
        bank_ifsc: null,
        pan_number: null,
      }),
      makeEmp('emp-broker-2', 'Agent Without Salary', {
        bank_account_number: null,
        bank_ifsc: null,
        pan_number: null,
      }),
    ];
    const assignments: EmployeeSalaryAssignment[] = [
      makeAssignment('asg-1', 'emp-ok', 'approved', '2026-04-01', null),
    ];

    mockFetchHrmsRosterEmployees.mockResolvedValue(roster);
    mockGetAssignments.mockResolvedValue(assignments);

    const report = await PayrollRunService.getPrecheckBlockers('org-1', 8, 2026);

    expect(report.totalEmployees).toBe(3);
    expect(report.assignedEmployeesCount).toBe(1);
    expect(report.eligibleEmployees).toBe(1);
    expect(report.blockers.find((b) => b.code === 'MISSING_SALARY_ASSIGNMENT')).toBeUndefined();
    expect(report.warnings.find((w) => w.code === 'MISSING_BANK_DETAILS')).toBeUndefined();
    expect(report.warnings.find((w) => w.code === 'MISSING_PAN')).toBeUndefined();
  });

  it('getPrecheckBlockers flags MISSING_SALARY_ASSIGNMENT when zero employees have a salary structure', async () => {
    mockFetchHrmsRosterEmployees.mockResolvedValue([
      makeEmp('emp-1', 'Staff One'),
      makeEmp('emp-2', 'Staff Two'),
    ]);
    mockGetAssignments.mockResolvedValue([]);

    const report = await PayrollRunService.getPrecheckBlockers('org-1', 8, 2026);

    expect(report.assignedEmployeesCount).toBe(0);
    expect(report.blockers.map((b) => b.code)).toContain('MISSING_SALARY_ASSIGNMENT');
  });
});
