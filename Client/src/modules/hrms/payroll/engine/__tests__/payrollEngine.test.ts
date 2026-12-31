import { describe, expect, it } from 'vitest';
import Decimal from 'decimal.js';
import { calculateSalary, calculateProfessionalTax } from '../calculator';
import { computeEmployeeMonthlyAttendance } from '../attendanceAggregator';
import { evaluateFormula } from '../expression';
import { resolveCalculationOrder } from '../resolveOrder';
import type { SalaryComponent, SalaryStructure, PTConfig } from '../../types';

const nowIso = '2026-01-01T00:00:00Z';

function makeComponent(partial: Partial<SalaryComponent> & Pick<SalaryComponent, 'id' | 'code' | 'name' | 'type' | 'calc_type'>): SalaryComponent {
  return {
    organization_id: 'org-1',
    percentage_of: null,
    default_value: 0,
    formula: null,
    is_taxable: true,
    is_statutory: false,
    is_part_of_ctc: true,
    is_pro_rata: true,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 10,
    min_value: null,
    max_value: null,
    effective_from: null,
    effective_to: null,
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
    ...partial,
  };
}

function buildStandardIndiaCatalog(): SalaryComponent[] {
  return [
    makeComponent({
      id: 'c-basic',
      code: 'BASIC',
      name: 'Basic Salary',
      type: 'income',
      calc_type: 'percentage',
      percentage_of: 'CTC',
      default_value: 40,
      is_pro_rata: true,
      payslip_order: 10,
    }),
    makeComponent({
      id: 'c-hra',
      code: 'HRA',
      name: 'House Rent Allowance',
      type: 'income',
      calc_type: 'percentage',
      percentage_of: 'BASIC',
      default_value: 50,
      is_pro_rata: true,
      payslip_order: 20,
    }),
    makeComponent({
      id: 'c-conv',
      code: 'CONV',
      name: 'Conveyance Allowance',
      type: 'income',
      calc_type: 'fixed',
      default_value: 1600,
      is_pro_rata: true,
      payslip_order: 30,
    }),
    makeComponent({
      id: 'c-special',
      code: 'SPECIAL',
      name: 'Special Allowance',
      type: 'income',
      calc_type: 'formula',
      formula: 'MAX(0, (CTC / 12) - (BASIC + HRA + CONV + PF_ER + ESI_ER + EDLI + EPF_ADMIN + GRATUITY))',
      is_pro_rata: true,
      payslip_order: 50,
    }),
    makeComponent({
      id: 'c-pf-ee',
      code: 'PF_EE',
      name: 'Employee Provident Fund',
      type: 'deduction',
      calc_type: 'formula',
      formula: 'ROUND(MIN(BASIC, 15000) * 0.12, 0)',
      is_statutory: true,
      is_part_of_ctc: false,
      is_pro_rata: false,
      payslip_order: 110,
    }),
    makeComponent({
      id: 'c-esi-ee',
      code: 'ESI_EE',
      name: 'Employee ESI',
      type: 'deduction',
      calc_type: 'formula',
      formula: 'IF(GROSS <= 21000, CEIL(GROSS * 0.0075), 0)',
      is_statutory: true,
      is_part_of_ctc: false,
      is_pro_rata: false,
      payslip_order: 120,
    }),
    makeComponent({
      id: 'c-pt',
      code: 'PT',
      name: 'Professional Tax',
      type: 'deduction',
      calc_type: 'slab',
      is_statutory: true,
      is_part_of_ctc: false,
      is_pro_rata: false,
      payslip_order: 130,
    }),
    makeComponent({
      id: 'c-lop',
      code: 'LOP',
      name: 'Loss of Pay (Unpaid Leave)',
      type: 'deduction',
      calc_type: 'attendance_based',
      is_part_of_ctc: false,
      is_pro_rata: false,
      payslip_order: 140,
    }),
    makeComponent({
      id: 'c-pf-er',
      code: 'PF_ER',
      name: 'Employer PF Contribution',
      type: 'contribution',
      calc_type: 'formula',
      formula: 'ROUND(MIN(BASIC, 15000) * 0.12, 0)',
      is_statutory: true,
      is_part_of_ctc: true,
      is_pro_rata: false,
      payslip_order: 210,
    }),
    makeComponent({
      id: 'c-esi-er',
      code: 'ESI_ER',
      name: 'Employer ESI Contribution',
      type: 'contribution',
      calc_type: 'formula',
      formula: 'IF(GROSS <= 21000, CEIL(GROSS * 0.0325), 0)',
      is_statutory: true,
      is_part_of_ctc: true,
      is_pro_rata: false,
      payslip_order: 220,
    }),
    makeComponent({
      id: 'c-edli',
      code: 'EDLI',
      name: 'EDLI Contribution',
      type: 'contribution',
      calc_type: 'formula',
      formula: 'ROUND(MIN(BASIC, 15000) * 0.005, 0)',
      is_statutory: true,
      is_part_of_ctc: true,
      is_pro_rata: false,
      payslip_order: 230,
    }),
    makeComponent({
      id: 'c-epf-admin',
      code: 'EPF_ADMIN',
      name: 'EPF Admin Charges',
      type: 'contribution',
      calc_type: 'formula',
      formula: 'ROUND(MIN(BASIC, 15000) * 0.005, 0)',
      is_statutory: true,
      is_part_of_ctc: true,
      is_pro_rata: false,
      payslip_order: 240,
    }),
    makeComponent({
      id: 'c-gratuity',
      code: 'GRATUITY',
      name: 'Gratuity Provision',
      type: 'contribution',
      calc_type: 'formula',
      formula: 'ROUND(BASIC * 15 / 26 / 12, 0)',
      is_statutory: false,
      is_part_of_ctc: true,
      is_pro_rata: false,
      payslip_order: 250,
    }),
  ];
}

function buildStructure(catalog: SalaryComponent[]): SalaryStructure {
  return {
    id: 'struct-1',
    organization_id: 'org-1',
    name: 'Standard Indian CTC Structure',
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
    components: catalog.map((comp, idx) => ({
      id: `sc-${idx}`,
      structure_id: 'struct-1',
      component_id: comp.id,
      sort_order: comp.payslip_order,
      component: comp,
      created_at: nowIso,
      updated_at: nowIso,
    })),
  };
}

describe('Payroll Expression & Dependency Engine', () => {
  it('evaluates nested formulas safely with Decimal precision', () => {
    const res = evaluateFormula('ROUND(MIN(BASIC, 15000) * 0.12, 0) + IF(GROSS <= 21000, 100, 0)', {
      BASIC: 20000,
      GROSS: 18500,
    });
    expect(res.toNumber()).toBe(1900);
  });

  it('detects circular component dependencies cleanly', () => {
    const compA = makeComponent({
      id: 'a',
      code: 'COMP_A',
      name: 'Comp A',
      type: 'income',
      calc_type: 'formula',
      formula: 'COMP_B * 0.5',
    });
    const compB = makeComponent({
      id: 'b',
      code: 'COMP_B',
      name: 'Comp B',
      type: 'income',
      calc_type: 'formula',
      formula: 'COMP_A * 0.5',
    });
    expect(() => resolveCalculationOrder([compA, compB])).toThrow(/Circular dependency detected/);
  });
});

describe('Salary Calculation Solver (Step 1 & Step 2)', () => {
  it('solves ₹6,00,000 Annual CTC accurately with capped PF & Maharashtra PT', () => {
    const catalog = buildStandardIndiaCatalog();
    const structure = buildStructure(catalog);

    const out = calculateSalary({
      structure,
      componentsCatalog: catalog,
      ctcAnnual: 600000,
      month: 11,
      year: 2026,
      state: 'Maharashtra',
      gender: 'male',
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 30,
        lopDays: 0,
        presentDays: 25,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 5,
      },
    });

    // Monthly CTC = 50,000
    // BASIC = 20,000, HRA = 10,000, CONV = 1,600
    // PF_ER = 1,800, EDLI = 75, EPF_ADMIN = 75, GRATUITY = 962, ESI_ER = 0 (gross > 21k)
    // SPECIAL = 50000 - (20000+10000+1600+1800+75+75+962) = 15,488
    // GROSS = 47,088; Contributions = 2,912; Monthly CTC = 50,000
    expect(out.ctcMonthly).toBe(50000);
    expect(out.gross).toBe(47088);
    expect(out.totalContributions).toBe(2912);
    expect(out.lines.find((l) => l.componentCode === 'BASIC')?.amount).toBe(20000);
    expect(out.lines.find((l) => l.componentCode === 'HRA')?.amount).toBe(10000);
    expect(out.lines.find((l) => l.componentCode === 'SPECIAL')?.amount).toBe(15488);
    expect(out.lines.find((l) => l.componentCode === 'PF_EE')?.amount).toBe(1800);
    expect(out.lines.find((l) => l.componentCode === 'ESI_EE')?.amount).toBe(0);
    expect(out.lines.find((l) => l.componentCode === 'PT')?.amount).toBe(200);
    expect(out.netPay).toBe(45088);
  });

  it('converges ESI-eligible ₹2,40,000 Annual CTC accurately with full GROSS visibility', () => {
    const catalog = buildStandardIndiaCatalog();
    const structure = buildStructure(catalog);

    const out = calculateSalary({
      structure,
      componentsCatalog: catalog,
      ctcAnnual: 240000, // ₹20,000/mo -> Gross ~18,000 <= 21,000 so ESI applies
      month: 11,
      year: 2026,
      state: 'Maharashtra',
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 30,
        lopDays: 0,
        presentDays: 25,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 5,
      },
    });

    const esiEr = out.lines.find((l) => l.componentCode === 'ESI_ER')?.amount || 0;
    const esiEe = out.lines.find((l) => l.componentCode === 'ESI_EE')?.amount || 0;
    expect(out.gross).toBeLessThanOrEqual(21000);
    expect(esiEr).toBeGreaterThan(0);
    expect(esiEe).toBeGreaterThan(0);
    // ESI_ER must match CEIL(GROSS * 0.0325) of final converged GROSS
    expect(esiEr).toBe(Math.ceil(out.gross * 0.0325));
    expect(out.ctcMonthly).toBe(20000);
  });

  it('supports Monthly Gross input mode without subtracting employer contributions from Gross', () => {
    const catalog = buildStandardIndiaCatalog();
    const structure = buildStructure(catalog);

    const out = calculateSalary({
      structure,
      componentsCatalog: catalog,
      inputMode: 'gross',
      grossMonthly: 35000,
      month: 11,
      year: 2026,
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 30,
        lopDays: 0,
        presentDays: 25,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 5,
      },
    });

    expect(out.gross).toBe(35000);
    expect(out.totalContributions).toBeGreaterThan(0);
    expect(out.ctcMonthly).toBe(out.gross + out.totalContributions);
  });

  it('prevents double-deducting LOP when earnings are already pro-rated', () => {
    const catalog = buildStandardIndiaCatalog().filter((c) => ['BASIC', 'HRA', 'CONV', 'SPECIAL', 'LOP'].includes(c.code));
    // Custom fixed structure totalling 30,000 gross
    const fixedBasic = makeComponent({ id: 'b', code: 'BASIC', name: 'Basic', type: 'income', calc_type: 'fixed', default_value: 20000, is_pro_rata: true, payslip_order: 10 });
    const fixedAllow = makeComponent({ id: 'a', code: 'ALLOW', name: 'Allowance', type: 'income', calc_type: 'fixed', default_value: 10000, is_pro_rata: true, payslip_order: 20 });
    const lop = catalog.find((c) => c.code === 'LOP')!;
    const struct = buildStructure([fixedBasic, fixedAllow, lop]);

    const out = calculateSalary({
      structure: struct,
      ctcAnnual: 360000,
      month: 11,
      year: 2026,
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 25,
        lopDays: 5,
        presentDays: 20,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 5,
      },
    });

    // Pro-rata earnings = 30,000 * (25/30) = 25,000
    // LOP deduction line MUST be 0 so it is not double-deducted to 20,833.33
    expect(out.fullMonthGross).toBe(30000);
    expect(out.gross).toBe(25000);
    expect(out.lines.find((l) => l.componentCode === 'LOP')?.amount).toBe(0);
    expect(out.netPay).toBe(25000);
  });

  it('applies LOP deduction cleanly once when structure earnings are non-pro-rata', () => {
    const fixedBasic = makeComponent({ id: 'b', code: 'BASIC', name: 'Basic', type: 'income', calc_type: 'fixed', default_value: 30000, is_pro_rata: false, payslip_order: 10 });
    const lop = makeComponent({ id: 'l', code: 'LOP', name: 'LOP Deduction', type: 'deduction', calc_type: 'attendance_based', is_pro_rata: false, payslip_order: 100 });
    const struct = buildStructure([fixedBasic, lop]);

    const out = calculateSalary({
      structure: struct,
      ctcAnnual: 360000,
      month: 11,
      year: 2026,
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 25,
        lopDays: 5,
        presentDays: 20,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 5,
      },
    });

    expect(out.gross).toBe(30000);
    expect(out.lines.find((l) => l.componentCode === 'LOP')?.amount).toBe(5000);
    expect(out.netPay).toBe(25000);
  });

  it('prorates salary accurately for mid-month joiners', () => {
    const basic = makeComponent({ id: 'b', code: 'BASIC', name: 'Basic', type: 'income', calc_type: 'fixed', default_value: 30000, is_pro_rata: true, payslip_order: 10 });
    const struct = buildStructure([basic]);

    const out = calculateSalary({
      structure: struct,
      ctcAnnual: 360000,
      month: 11,
      year: 2026,
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 30,
        lopDays: 0,
        presentDays: 15,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 0,
        joinDate: '2026-11-16',
      },
    });

    // Joined Nov 16 in 30-day month -> 15 active days -> 15/30 = 50%
    expect(out.paidDays).toBe(15);
    expect(out.gross).toBe(15000);
    expect(out.netPay).toBe(15000);
  });

  it('protects net pay from going negative during Loan EMI recovery and tracks shortfall', () => {
    const basic = makeComponent({ id: 'b', code: 'BASIC', name: 'Basic', type: 'income', calc_type: 'fixed', default_value: 10000, is_pro_rata: true, payslip_order: 10 });
    const tax = makeComponent({ id: 't', code: 'TDS', name: 'TDS', type: 'deduction', calc_type: 'fixed', default_value: 7000, is_pro_rata: false, payslip_order: 110 });
    const struct = buildStructure([basic, tax]);

    const out = calculateSalary({
      structure: struct,
      ctcAnnual: 120000,
      month: 11,
      year: 2026,
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 30,
        lopDays: 0,
        presentDays: 30,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 0,
      },
      loans: [{ loanId: 'loan-abcdef', emi: 5000, outstanding: 20000 }],
    });

    // Available after TDS (7000) is 3000, so EMI recovers 3000 and carries 2000 forward
    expect(out.netPay).toBe(0);
    expect(out.loanRecoveries[0].recoveredAmount).toBe(3000);
    expect(out.loanRecoveries[0].carriedShortfall).toBe(2000);
    expect(out.loanRecoveries[0].remainingOutstanding).toBe(17000);
  });

  it('prioritizes configured org PT slabs before statutory defaults', () => {
    const ptConfig: PTConfig = {
      states: {
        Gujarat: {
          slabs: [
            { min_gross: 0, max_gross: 11999, tax: 0 },
            { min_gross: 12000, max_gross: null, tax: 200 },
          ],
        },
        Maharashtra: {
          female_slabs: [
            { min_gross: 0, max_gross: 25000, tax: 0 },
            { min_gross: 25001, max_gross: null, tax: 200, february_tax: 300 },
          ],
          male_slabs: [
            { min_gross: 0, max_gross: 7500, tax: 0 },
            { min_gross: 7501, max_gross: 10000, tax: 175 },
            { min_gross: 10001, max_gross: null, tax: 200, february_tax: 300 },
          ],
        },
      },
    };

    expect(calculateProfessionalTax(new Decimal(13000), 'gujarat', 'male', 5, ptConfig).toNumber()).toBe(200);
    expect(calculateProfessionalTax(new Decimal(24000), 'Maharashtra', 'female', 2, ptConfig).toNumber()).toBe(0);
    expect(calculateProfessionalTax(new Decimal(30000), 'Maharashtra', 'male', 2, ptConfig).toNumber()).toBe(300);
  });
});

describe('Monthly Attendance, Leave, Holiday & Weekly Off Aggregator', () => {
  it('correctly aggregates present, late, half_day, absent, paid/unpaid leaves, recurring holidays, and Mon-Fri working plan', () => {
    const leaveTypesMap = new Map([
      ['lt-paid', { id: 'lt-paid', name: 'Casual Leave', is_paid: true, is_short_leave: false }],
      ['lt-lop', { id: 'lt-lop', name: 'Loss of Pay', is_paid: false, is_short_leave: false }],
    ]);

    // November 2026:
    // Days: 30. Sundays: 1, 8, 15, 22, 29 (5). Saturdays: 7, 14, 21, 28 (4).
    // Suppose working plan is Mon-Fri [1,2,3,4,5] -> 9 weekly offs (Sat+Sun).
    // Add recurring holiday on Nov 14 (Saturday? Let's use Nov 11 Wednesday for holiday!) -> 1 holiday on working day.
    // Remaining working days = 30 - 9 - 1 = 20 working days.
    const agg = computeEmployeeMonthlyAttendance({
      month: 11,
      year: 2026,
      employee: { id: 'emp-1' },
      workingDayPlan: { id: 'plan-1', working_days: [1, 2, 3, 4, 5] },
      holidays: [{ id: 'h-1', name: 'Foundation Day', date: '2024-11-11', is_recurring: true }],
      leaveTypesMap,
      approvedLeaves: [
        // Nov 4-5: 2 Paid Leaves
        { start_date: '2026-11-04', end_date: '2026-11-05', leave_type_id: 'lt-paid', status: 'approved' },
        // Nov 6: 1 Unpaid LOP Leave
        { start_date: '2026-11-06', end_date: '2026-11-06', leave_type_id: 'lt-lop', status: 'approved' },
      ],
      attendanceRecords: [
        { date: '2026-11-02', status: 'present', total_work_hours: 10 }, // +1 present, +1 OT hr
        { date: '2026-11-03', status: 'present', remarks: 'Arrived Late' }, // +1 present, +1 late
        { date: '2026-11-09', status: 'half_day' }, // +0.5 present, +0.5 absent LOP
        { date: '2026-11-10', status: 'absent' }, // +1 absent LOP
      ],
      settings: {
        include_weekly_off_as_paid: true,
        lop_from_attendance: true,
      },
      todayDateStr: '2026-12-01',
    });

    // Explicit records exist -> working days before today missing punch count as absent under lop_from_attendance=true
    // Working days marked: Nov 2 (P), 3 (P), 4 (PaidL), 5 (PaidL), 6 (UnpaidL), 9 (HD -> 0.5P + 0.5A), 10 (A), 11 (Holiday).
    // Remaining past working days Nov 12,13,16,17,18,19,20,23,24,25,26,27,30 = 13 unmarked -> counted as absent since emp has logs!
    expect(agg.holidays).toBe(1);
    expect(agg.weeklyOffs).toBe(9);
    expect(agg.lateDays).toBe(1);
    expect(agg.halfDays).toBe(1);
    expect(agg.paidLeaveDays).toBe(2);
    expect(agg.unpaidLeaveDays).toBe(1);
    expect(agg.presentDays).toBe(2.5);
    expect(agg.overtimeHours).toBe(1);
    expect(agg.lopDays).toBe(15.5); // 13 unmarked + 1 absent + 0.5 half_day + 1 unpaidLeave
    expect(agg.paidDays).toBe(14.5); // 2.5 present + 2 paidLeave + 1 holiday + 9 weeklyOff
  });

  it('does not count future dates in a current partial month as LOP absent days', () => {
    const leaveTypesMap = new Map();
    const agg = computeEmployeeMonthlyAttendance({
      month: 11,
      year: 2026,
      employee: { id: 'emp-1' },
      workingDayPlan: null, // Mon-Sat [1..6], 5 Sundays in Nov 2026
      holidays: [],
      leaveTypesMap,
      approvedLeaves: [],
      attendanceRecords: [
        { date: '2026-11-02', status: 'present' },
        { date: '2026-11-03', status: 'absent' },
      ],
      settings: {
        include_weekly_off_as_paid: true,
        lop_from_attendance: true,
      },
      todayDateStr: '2026-11-09',
    });

    expect(agg.isPartialMonth).toBe(true);
    // Nov 10..30 upcoming days are NOT marked absent LOP during mid-month run
    expect(agg.lopDays).toBeLessThan(10);
    expect(agg.paidDays + agg.lopDays).toBe(30);
  });

  it('counts today as absent only when the day is over, or when somebody marked it', () => {
    const on = (todayDateStr: string, today?: string) =>
      computeEmployeeMonthlyAttendance({
        month: 11,
        year: 2026,
        employee: { id: 'emp-1' },
        workingDayPlan: null,
        holidays: [],
        leaveTypesMap: new Map(),
        approvedLeaves: [],
        attendanceRecords: [
          { date: '2026-11-02', status: 'present' },
          { date: '2026-11-03', status: 'present' },
          ...(today ? [{ date: '2026-11-04', status: today }] : []),
        ],
        settings: { include_weekly_off_as_paid: true, lop_from_attendance: true },
        todayDateStr,
      });

    expect(on('2026-11-04')).toMatchObject({ lopDays: 0, paidDays: 30 });
    expect(on('2026-11-05')).toMatchObject({ lopDays: 1, paidDays: 29 });
    expect(on('2026-11-04', 'absent')).toMatchObject({ lopDays: 1, paidDays: 29 });
    expect(on('2026-11-04', 'present')).toMatchObject({ lopDays: 0, paidDays: 30 });
  });
});
