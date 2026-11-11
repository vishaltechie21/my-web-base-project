import Decimal from 'decimal.js';
import type {
  SalaryComponent,
  PayrollSettings,
  CalculationTrace,
  PTConfig,
} from '../types';
import type {
  CalculateSalaryInput,
  CalculateSalaryOutput,
  PayrollLineResult,
  LoanRecoveryResult,
} from '../types';
import { evaluateFormula, extractFormulaVariables } from './expression';
import { resolveCalculationOrder } from './resolveOrder';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

const DEFAULT_SETTINGS: PayrollSettings = {
  id: '',
  organization_id: '',
  financial_year_start_month: 4,
  pay_cycle: 'monthly',
  days_basis: 'calendar',
  rounding_rule: 'round_half_up',
  round_net_to_whole_rupee: true,
  pay_day: 1,
  lop_from_attendance: true,
  include_weekly_off_as_paid: true,
  currency: 'INR',
  created_at: '',
  updated_at: '',
};

function roundMoney(val: Decimal, rule: string = 'round_half_up'): Decimal {
  if (rule === 'round_up') {
    return val.toDecimalPlaces(2, Decimal.ROUND_UP);
  }
  if (rule === 'round_down') {
    return val.toDecimalPlaces(2, Decimal.ROUND_DOWN);
  }
  if (rule === 'nearest_whole_rupee') {
    return val.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  }
  if (rule === 'none') {
    return val;
  }
  return val.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Compute effective active days in the month for mid-month joiners or leavers.
 */
export function calculateActiveDaysInMonth(
  daysInMonth: number,
  joinDate?: string | null,
  exitDate?: string | null,
  month?: number,
  year?: number
): number {
  if (!joinDate && !exitDate) return daysInMonth;

  const currentYear = year || new Date().getFullYear();
  const currentMonth = month || new Date().getMonth() + 1;

  const monthStart = new Date(Date.UTC(currentYear, currentMonth - 1, 1));
  const monthEnd = new Date(Date.UTC(currentYear, currentMonth, 0));

  let startDay = 1;
  let endDay = daysInMonth;

  if (joinDate) {
    const jd = new Date(joinDate.slice(0, 10) + 'T00:00:00Z');
    if (jd >= monthStart && jd <= monthEnd) {
      startDay = jd.getUTCDate();
    } else if (jd > monthEnd) {
      return 0;
    }
  }

  if (exitDate) {
    const ed = new Date(exitDate.slice(0, 10) + 'T00:00:00Z');
    if (ed >= monthStart && ed <= monthEnd) {
      endDay = ed.getUTCDate();
    } else if (ed < monthStart) {
      return 0;
    }
  }

  return Math.max(0, endDay - startDay + 1);
}

function isBalancingComponent(comp: SalaryComponent): boolean {
  if (comp.type !== 'income' || comp.calc_type !== 'formula' || !comp.formula) {
    return false;
  }
  const upperCode = comp.code.toUpperCase();
  const upperFormula = comp.formula.toUpperCase();
  if (!upperFormula.includes('CTC')) return false;
  if (upperCode === 'SPECIAL' || upperCode.includes('BALANC')) return true;

  try {
    const vars = extractFormulaVariables(comp.formula);
    const referencesOtherComponent = vars.some(
      (v) => v !== 'CTC' && v !== 'CTC_MONTHLY' && v !== 'GROSS' && v !== 'PAID_DAYS' && v !== 'DAYS_IN_MONTH' && v !== 'DAYS_BASIS'
    );
    return referencesOtherComponent && upperFormula.includes('-');
  } catch {
    return false;
  }
}

/**
 * Main Financial-Precision Payroll Calculation Engine.
 *
 * Step 1: Converge the 100%-scale monthly salary structure via a 2-subpass fixed-point solver
 *         handling CTC & Gross modes, % of GROSS, balancing allowances (SPECIAL), and ESI cliffs.
 * Step 2: Apply tenure/attendance pro-rata cleanly without double-deducting LOP when earnings
 *         are already pro-rated, then compute statutory deductions, caps, adjustments & loan EMIs.
 */
export function calculateSalary(input: CalculateSalaryInput): CalculateSalaryOutput {
  const settings: PayrollSettings = { ...DEFAULT_SETTINGS, ...(input.settings || {}) };
  const attendance = input.attendanceSummary;

  let month = input.month;
  let year = input.year;

  if (!month && attendance.joinDate) {
    const parts = attendance.joinDate.split('-');
    if (parts.length >= 2) month = parseInt(parts[1], 10);
  }
  if (!month && attendance.exitDate) {
    const parts = attendance.exitDate.split('-');
    if (parts.length >= 2) month = parseInt(parts[1], 10);
  }
  if (!year && attendance.joinDate) {
    const parts = attendance.joinDate.split('-');
    if (parts.length >= 1) year = parseInt(parts[0], 10);
  }
  if (!year && attendance.exitDate) {
    const parts = attendance.exitDate.split('-');
    if (parts.length >= 1) year = parseInt(parts[0], 10);
  }

  month = month || new Date().getMonth() + 1;
  year = year || new Date().getFullYear();

  // 1. Resolve Days Basis
  let daysBasisNumber = attendance.daysInMonth;
  if (settings.days_basis === 'fixed_30') {
    daysBasisNumber = 30;
  } else if (settings.days_basis === 'working_days') {
    const totalWorkingDays = attendance.daysInMonth - (attendance.weeklyOffs || 0) - (attendance.holidays || 0);
    daysBasisNumber = Math.max(1, totalWorkingDays);
  }

  // 2. Active days & paid days
  const activeDays = calculateActiveDaysInMonth(
    attendance.daysInMonth,
    attendance.joinDate,
    attendance.exitDate,
    month,
    year
  );

  const lopDaysNumber = Math.max(0, attendance.lopDays || 0);
  let effectivePaidDays = Math.max(0, Math.min(activeDays, attendance.paidDays));

  if (settings.lop_from_attendance && lopDaysNumber > 0) {
    const maxPayableInBasis = settings.include_weekly_off_as_paid
      ? activeDays
      : Math.max(0, activeDays - (attendance.weeklyOffs || 0));
    if (effectivePaidDays > Math.max(0, maxPayableInBasis - lopDaysNumber) && attendance.paidDays >= activeDays) {
      effectivePaidDays = Math.max(0, activeDays - lopDaysNumber);
    }
  }

  const proRataFactor =
    daysBasisNumber > 0
      ? Decimal.min(1, new Decimal(effectivePaidDays).dividedBy(daysBasisNumber))
      : new Decimal(1);

  // 3. Resolve Components from Structure + Structure Overrides + Employee Overrides
  const componentsList: SalaryComponent[] = [];
  const structComps = input.structure.components || [];

  for (const sc of structComps) {
    const baseComp = sc.component || input.componentsCatalog?.find((c) => c.id === sc.component_id);
    if (!baseComp || !baseComp.is_active) continue;

    const effectiveComp: SalaryComponent = {
      ...baseComp,
      calc_type: sc.override_calc_type || baseComp.calc_type,
      default_value:
        sc.override_value !== null && sc.override_value !== undefined
          ? sc.override_value
          : baseComp.default_value,
      formula: sc.override_formula || baseComp.formula,
      payslip_order: sc.sort_order ?? baseComp.payslip_order,
    };

    const empOverride = input.employeeOverrides?.find((o) => o.component_id === baseComp.id);
    if (empOverride) {
      if (empOverride.fixed_value !== null && empOverride.fixed_value !== undefined) {
        effectiveComp.calc_type = 'fixed';
        effectiveComp.default_value = empOverride.fixed_value;
      } else if (empOverride.percentage !== null && empOverride.percentage !== undefined) {
        effectiveComp.calc_type = 'percentage';
        effectiveComp.default_value = empOverride.percentage;
        effectiveComp.percentage_of = baseComp.percentage_of || 'BASIC';
      }
    }

    componentsList.push(effectiveComp);
  }

  const orderedComponents = resolveCalculationOrder(componentsList);

  // 4. CTC vs Monthly Gross input mode setup
  const isGrossMode =
    input.inputMode === 'gross' ||
    ((!input.ctcAnnual || input.ctcAnnual === 0) && Boolean(input.grossMonthly && input.grossMonthly > 0));

  const monthlyGrossTarget = new Decimal(input.grossMonthly || 0);
  let ctcAnnualDec = new Decimal(input.ctcAnnual || 0);
  let monthlyCTCDec = ctcAnnualDec.dividedBy(12);

  if (isGrossMode && monthlyGrossTarget.isPositive()) {
    monthlyCTCDec = monthlyGrossTarget;
    ctcAnnualDec = monthlyGrossTarget.times(12);
  }

  const balancingComp = orderedComponents.find((c) => isBalancingComponent(c));
  const incomeNonBalancing = orderedComponents.filter(
    (c) => c.type === 'income' && (!balancingComp || c.code !== balancingComp.code)
  );
  const nonIncomeComponents = orderedComponents.filter((c) => c.type !== 'income');

  // 5. STEP 1: FIXED-POINT SOLVER FOR 100%-SCALE STRUCTURE
  const fullMonthMap = new Map<string, Decimal>();
  const tolerance = new Decimal(0.01);
  const maxIterations = 25;

  let prevFullGross = isGrossMode ? monthlyGrossTarget : monthlyCTCDec.times(0.85);
  let prevTotalContrib = new Decimal(0);
  let bestSnapshot: { map: Map<string, Decimal>; gross: Decimal; contrib: Decimal } | null = null;

  const evaluateComponentAmount = (
    comp: SalaryComponent,
    vars: Record<string, Decimal>,
    currentGross: Decimal
  ): Decimal => {
    let val = new Decimal(0);
    switch (comp.calc_type) {
      case 'fixed':
        val = new Decimal(comp.default_value || 0);
        break;
      case 'percentage': {
        const pct = new Decimal(comp.default_value || 0).dividedBy(100);
        const parentCode = (comp.percentage_of || 'BASIC').toUpperCase();
        let baseVal = new Decimal(0);
        if (parentCode === 'CTC' || parentCode === 'CTC_MONTHLY') {
          baseVal = monthlyCTCDec;
        } else if (parentCode === 'GROSS') {
          baseVal = currentGross;
        } else if (vars[parentCode] !== undefined) {
          baseVal = vars[parentCode];
        }
        val = baseVal.times(pct);
        break;
      }
      case 'formula': {
        if (comp.formula) {
          try {
            val = evaluateFormula(comp.formula, vars);
          } catch {
            val = new Decimal(0);
          }
        }
        break;
      }
      case 'slab': {
        if (comp.code.toUpperCase() === 'PT') {
          val = calculateProfessionalTax(
            currentGross,
            input.state || 'Maharashtra',
            input.gender || 'male',
            month,
            input.statutoryConfig?.PT?.config
          );
        }
        break;
      }
      case 'attendance_based': {
        if (comp.type === 'income') {
          if (comp.formula) {
            try {
              val = evaluateFormula(comp.formula, vars);
            } catch {
              val = new Decimal(0);
            }
          } else {
            val = new Decimal(comp.default_value || 0);
          }
        }
        break;
      }
      default:
        val = new Decimal(comp.default_value || 0);
    }

    if (comp.min_value !== null && comp.min_value !== undefined) {
      val = Decimal.max(val, new Decimal(comp.min_value));
    }
    if (comp.max_value !== null && comp.max_value !== undefined) {
      val = Decimal.min(val, new Decimal(comp.max_value));
    }

    return roundMoney(val, settings.rounding_rule);
  };

  for (let iteration = 0; iteration < maxIterations; iteration++) {
    const iterMap = new Map<string, Decimal>();
    const fullFormulaVars: Record<string, Decimal> = {
      CTC: ctcAnnualDec,
      CTC_MONTHLY: monthlyCTCDec,
      GROSS: prevFullGross,
      PAID_DAYS: new Decimal(daysBasisNumber),
      DAYS_IN_MONTH: new Decimal(attendance.daysInMonth),
      DAYS_BASIS: new Decimal(daysBasisNumber),
      LOP_DAYS: new Decimal(0),
      OT_HOURS: new Decimal(attendance.overtimeHours || 0),
      PRESENT_DAYS: new Decimal(attendance.presentDays || 0),
      LEAVE_DAYS: new Decimal(attendance.leaveDays || 0),
      HOLIDAYS: new Decimal(attendance.holidays || 0),
      WEEKLY_OFFS: new Decimal(attendance.weeklyOffs || 0),
    };

    // Carry prior pass component values so contribution/deduction symbols exist when balancing runs
    for (const [k, v] of fullMonthMap.entries()) {
      fullFormulaVars[k] = v;
    }

    // 5a. Evaluate all non-balancing income components in topological order
    let nonBalancingGross = new Decimal(0);
    for (const comp of incomeNonBalancing) {
      const code = comp.code.toUpperCase();
      const rounded = evaluateComponentAmount(comp, fullFormulaVars, prevFullGross);
      iterMap.set(code, rounded);
      fullFormulaVars[code] = rounded;
      nonBalancingGross = nonBalancingGross.plus(rounded);
    }

    // 5b. Evaluate balancing income component (e.g. SPECIAL)
    let balancingAmount = new Decimal(0);
    if (balancingComp) {
      const bCode = balancingComp.code.toUpperCase();
      if (isGrossMode && monthlyGrossTarget.isPositive()) {
        balancingAmount = Decimal.max(0, monthlyGrossTarget.minus(nonBalancingGross));
      } else {
        // Compute residual using CTC/12 minus non-balancing income and latest known contributions
        // First try the explicit formula with updated income & prev contributions
        try {
          let rawBal = evaluateFormula(balancingComp.formula || '', fullFormulaVars);
          rawBal = Decimal.max(0, rawBal);
          balancingAmount = rawBal;
        } catch {
          balancingAmount = Decimal.max(0, monthlyCTCDec.minus(nonBalancingGross).minus(prevTotalContrib));
        }
      }

      if (balancingComp.min_value !== null && balancingComp.min_value !== undefined) {
        balancingAmount = Decimal.max(balancingAmount, new Decimal(balancingComp.min_value));
      }
      if (balancingComp.max_value !== null && balancingComp.max_value !== undefined) {
        balancingAmount = Decimal.min(balancingAmount, new Decimal(balancingComp.max_value));
      }
      balancingAmount = roundMoney(balancingAmount, settings.rounding_rule);
      iterMap.set(bCode, balancingAmount);
      fullFormulaVars[bCode] = balancingAmount;
    }

    const iterFullGross = nonBalancingGross.plus(balancingAmount);
    fullFormulaVars.GROSS = iterFullGross;

    // 5c. Evaluate Contributions & Deductions against converged/updated Gross
    let iterContrib = new Decimal(0);
    for (const comp of nonIncomeComponents) {
      const code = comp.code.toUpperCase();
      const rounded = evaluateComponentAmount(comp, fullFormulaVars, iterFullGross);
      iterMap.set(code, rounded);
      fullFormulaVars[code] = rounded;
      if (comp.type === 'contribution') {
        iterContrib = iterContrib.plus(rounded);
      }
    }

    // Store snapshot
    fullMonthMap.clear();
    for (const [k, v] of iterMap.entries()) {
      fullMonthMap.set(k, v);
    }

    const grossDelta = iterFullGross.minus(prevFullGross).abs();
    const contribDelta = iterContrib.minus(prevTotalContrib).abs();

    if (!bestSnapshot || iteration > 0) {
      bestSnapshot = { map: new Map(iterMap), gross: iterFullGross, contrib: iterContrib };
    }

    // If GROSS mode, update monthlyCTCDec once contributions are known so summary CTC reflects ER share
    if (isGrossMode && monthlyGrossTarget.isPositive()) {
      monthlyCTCDec = iterFullGross.plus(iterContrib);
      ctcAnnualDec = monthlyCTCDec.times(12);
    }

    const ctcDiff = !isGrossMode && balancingComp && !ctcAnnualDec.isZero()
      ? monthlyCTCDec.minus(iterFullGross.plus(iterContrib)).abs()
      : new Decimal(0);

    prevFullGross = iterFullGross;
    prevTotalContrib = iterContrib;

    if (
      iteration > 0 &&
      grossDelta.lessThanOrEqualTo(tolerance) &&
      contribDelta.lessThanOrEqualTo(tolerance) &&
      (ctcDiff.lessThanOrEqualTo(tolerance) || balancingAmount.isZero())
    ) {
      break;
    }
  }

  const resolvedFullMonthGross = bestSnapshot ? bestSnapshot.gross : prevFullGross;

  // 6. STEP 2: APPLY PRO-RATA & EVALUATE EARNED EARNINGS / DEDUCTIONS / CONTRIBUTIONS
  const computedLines: PayrollLineResult[] = [];
  const traceMap: Record<string, CalculationTrace> = {};

  const earnedVars: Record<string, Decimal> = {
    CTC: ctcAnnualDec,
    CTC_MONTHLY: monthlyCTCDec,
    GROSS: new Decimal(0),
    PAID_DAYS: new Decimal(effectivePaidDays),
    DAYS_IN_MONTH: new Decimal(attendance.daysInMonth),
    DAYS_BASIS: new Decimal(daysBasisNumber),
    LOP_DAYS: new Decimal(lopDaysNumber),
    OT_HOURS: new Decimal(attendance.overtimeHours || 0),
    PRESENT_DAYS: new Decimal(attendance.presentDays || 0),
    LEAVE_DAYS: new Decimal(attendance.leaveDays || 0),
    HOLIDAYS: new Decimal(attendance.holidays || 0),
    WEEKLY_OFFS: new Decimal(attendance.weeklyOffs || 0),
  };

  let earnedGross = new Decimal(0);
  let hasAnyProRataIncome = false;
  let fullMonthNonProRataIncome = new Decimal(0);

  // First pass: All Income components
  for (const comp of orderedComponents) {
    if (comp.type !== 'income') continue;
    const code = comp.code.toUpperCase();
    const fullAmount = fullMonthMap.get(code) || new Decimal(0);

    let earnedAmount = fullAmount;
    if (comp.calc_type === 'attendance_based') {
      if (comp.formula) {
        try {
          earnedAmount = evaluateFormula(comp.formula, earnedVars);
        } catch {
          earnedAmount = new Decimal(0);
        }
      } else {
        const isOt = code.includes('OT') || comp.name.toLowerCase().includes('overtime');
        earnedAmount = isOt
          ? new Decimal(comp.default_value || 0).times(attendance.overtimeHours || 0)
          : fullAmount.times(proRataFactor);
      }
      if (comp.min_value !== null && comp.min_value !== undefined) {
        earnedAmount = Decimal.max(earnedAmount, new Decimal(comp.min_value));
      }
      if (comp.max_value !== null && comp.max_value !== undefined) {
        earnedAmount = Decimal.min(earnedAmount, new Decimal(comp.max_value));
      }
    } else if (comp.is_pro_rata) {
      hasAnyProRataIncome = true;
      earnedAmount = fullAmount.times(proRataFactor);
    } else {
      fullMonthNonProRataIncome = fullMonthNonProRataIncome.plus(fullAmount);
    }

    const roundedEarned = roundMoney(earnedAmount, settings.rounding_rule);
    earnedVars[code] = roundedEarned;
    earnedGross = earnedGross.plus(roundedEarned);
    earnedVars.GROSS = earnedGross;

    const trace: CalculationTrace = {
      formula: comp.formula || undefined,
      inputs: {
        fullMonthAmount: fullAmount.toNumber(),
        proRataFactor: comp.is_pro_rata ? Number(proRataFactor.toFixed(4)) : 1,
        paidDays: effectivePaidDays,
        daysBasis: daysBasisNumber,
      },
      pro_rata_factor: comp.is_pro_rata ? Number(proRataFactor.toFixed(4)) : 1,
      raw_value: earnedAmount.toNumber(),
      rounded_value: roundedEarned.toNumber(),
      applied_rule: settings.rounding_rule,
      notes:
        comp.is_pro_rata && proRataFactor.lessThan(1)
          ? `Pro-rated ${effectivePaidDays}/${daysBasisNumber} days`
          : undefined,
    };
    traceMap[code] = trace;

    computedLines.push({
      componentId: comp.id,
      componentCode: comp.code,
      componentName: comp.name,
      type: comp.type,
      amount: roundedEarned.toNumber(),
      fullMonthAmount: fullAmount.toNumber(),
      isProRata: comp.is_pro_rata,
      sortOrder: comp.payslip_order || 0,
      trace,
    });
  }

  const proRataReductionAmount = roundMoney(
    Decimal.max(0, resolvedFullMonthGross.minus(earnedGross)),
    settings.rounding_rule
  ).toNumber();

  // Second pass: Deductions and Employer Contributions
  for (const comp of orderedComponents) {
    if (comp.type === 'income') continue;
    const code = comp.code.toUpperCase();
    const fullAmount = fullMonthMap.get(code) || new Decimal(0);
    let earnedAmount = new Decimal(0);
    let lopNote: string | undefined;

    if (comp.type === 'deduction' && comp.calc_type === 'attendance_based') {
      // Prevent LOP double-deduction!
      // If income earnings were already pro-rated by paidDays/daysBasis, applying LOP again
      // against earnedGross would deduct the absent days twice.
      if (hasAnyProRataIncome) {
        if (fullMonthNonProRataIncome.isPositive() && daysBasisNumber > 0 && lopDaysNumber > 0 && !comp.is_pro_rata) {
          // Only deduct LOP on explicitly non-pro-rata salary if LOP rule requires it; by default keep 0 to respect non-pro-rata flag
          earnedAmount = new Decimal(0);
        } else {
          earnedAmount = new Decimal(0);
        }
        lopNote =
          lopDaysNumber > 0
            ? `LOP adjusted via pro-rated earnings (${effectivePaidDays}/${daysBasisNumber} paid days; reduction ₹${proRataReductionAmount})`
            : undefined;
      } else if (resolvedFullMonthGross.isPositive() && daysBasisNumber > 0 && lopDaysNumber > 0) {
        // Non-pro-rata structure: apply explicit LOP deduction once
        const perDaySalary = resolvedFullMonthGross.dividedBy(daysBasisNumber);
        earnedAmount = Decimal.min(resolvedFullMonthGross, perDaySalary.times(lopDaysNumber));
        lopNote = `${lopDaysNumber} LOP days × ₹${perDaySalary.toFixed(2)}/day`;
      }
    } else if (comp.calc_type === 'slab' && code === 'PT') {
      earnedAmount = calculateProfessionalTax(
        earnedGross,
        input.state || 'Maharashtra',
        input.gender || 'male',
        month,
        input.statutoryConfig?.PT?.config
      );
    } else if (comp.calc_type === 'formula' && comp.formula) {
      try {
        earnedAmount = evaluateFormula(comp.formula, earnedVars);
      } catch {
        earnedAmount = new Decimal(0);
      }
    } else if (comp.calc_type === 'percentage') {
      const pct = new Decimal(comp.default_value || 0).dividedBy(100);
      const parentCode = (comp.percentage_of || 'BASIC').toUpperCase();
      let baseVal = new Decimal(0);
      if (parentCode === 'CTC' || parentCode === 'CTC_MONTHLY') {
        baseVal = monthlyCTCDec;
      } else if (parentCode === 'GROSS') {
        baseVal = earnedGross;
      } else if (earnedVars[parentCode] !== undefined) {
        baseVal = earnedVars[parentCode];
      }
      earnedAmount = baseVal.times(pct);
    } else {
      earnedAmount = comp.is_pro_rata ? fullAmount.times(proRataFactor) : fullAmount;
    }

    const shouldApplyCaps = !(comp.type === 'deduction' && comp.calc_type === 'attendance_based' && earnedAmount.isZero());
    if (shouldApplyCaps) {
      if (comp.min_value !== null && comp.min_value !== undefined) {
        earnedAmount = Decimal.max(earnedAmount, new Decimal(comp.min_value));
      }
      if (comp.max_value !== null && comp.max_value !== undefined) {
        earnedAmount = Decimal.min(earnedAmount, new Decimal(comp.max_value));
      }
    }

    const roundedEarned = roundMoney(Decimal.max(0, earnedAmount), settings.rounding_rule);
    earnedVars[code] = roundedEarned;

    const trace: CalculationTrace = {
      formula: comp.formula || undefined,
      inputs: {
        earnedGross: earnedGross.toNumber(),
        basicEarned: earnedVars.BASIC ? earnedVars.BASIC.toNumber() : 0,
      },
      pro_rata_factor: comp.is_pro_rata ? Number(proRataFactor.toFixed(4)) : 1,
      raw_value: earnedAmount.toNumber(),
      rounded_value: roundedEarned.toNumber(),
      capped_min: comp.min_value ?? undefined,
      capped_max: comp.max_value ?? undefined,
      applied_rule: settings.rounding_rule,
      notes: lopNote,
    };
    traceMap[code] = trace;

    computedLines.push({
      componentId: comp.id,
      componentCode: comp.code,
      componentName: comp.name,
      type: comp.type,
      amount: roundedEarned.toNumber(),
      fullMonthAmount: fullAmount.toNumber(),
      isProRata: comp.is_pro_rata,
      sortOrder: comp.payslip_order || 0,
      trace,
    });
  }

  // 7. Adjustments (Arrears, Bonus, Reimbursements, One-time Deductions / Advances)
  if (input.adjustments && input.adjustments.length > 0) {
    for (const adj of input.adjustments) {
      const adjAmount = new Decimal(adj.amount || 0);
      if (adjAmount.isZero()) continue;

      const roundedAdj = roundMoney(adjAmount, settings.rounding_rule);
      const trace: CalculationTrace = {
        inputs: { reason: adj.reason || '', label: adj.label },
        raw_value: adjAmount.toNumber(),
        rounded_value: roundedAdj.toNumber(),
        notes: adj.reason ? `${adj.label}: ${adj.reason}` : `Adjustment: ${adj.label}`,
      };

      if (adj.type === 'earning') {
        computedLines.push({
          componentId: null,
          componentCode: adj.componentCode || `ADJ_EARN_${computedLines.length + 1}`,
          componentName: adj.label,
          type: 'income',
          amount: roundedAdj.toNumber(),
          fullMonthAmount: roundedAdj.toNumber(),
          isProRata: false,
          sortOrder: 85,
          trace,
        });
      } else {
        computedLines.push({
          componentId: null,
          componentCode: adj.componentCode || `ADJ_DED_${computedLines.length + 1}`,
          componentName: adj.label,
          type: 'deduction',
          amount: roundedAdj.toNumber(),
          fullMonthAmount: roundedAdj.toNumber(),
          isProRata: false,
          sortOrder: 185,
          trace,
        });
      }
    }
  }

  // 8. Totals
  const totalGross = computedLines
    .filter((l) => l.type === 'income')
    .reduce((sum, l) => sum.plus(new Decimal(l.amount)), new Decimal(0));

  let totalDeductions = computedLines
    .filter((l) => l.type === 'deduction')
    .reduce((sum, l) => sum.plus(new Decimal(l.amount)), new Decimal(0));

  const totalContributions = computedLines
    .filter((l) => l.type === 'contribution')
    .reduce((sum, l) => sum.plus(new Decimal(l.amount)), new Decimal(0));

  // 9. Advance / Loan EMI Recoveries with Negative-Net Carry-Forward Guard
  const loanRecoveries: LoanRecoveryResult[] = [];
  let availableForLoans = Decimal.max(0, totalGross.minus(totalDeductions));

  if (input.loans && input.loans.length > 0) {
    for (const loan of input.loans) {
      const emiDec = new Decimal(loan.emi || 0);
      const outstandingDec = new Decimal(loan.outstanding || 0);
      const targetRecovery = Decimal.min(emiDec, outstandingDec);

      let recoverable = targetRecovery;
      if (recoverable.greaterThan(availableForLoans)) {
        recoverable = availableForLoans;
      }

      const shortfall = targetRecovery.minus(recoverable);
      const remaining = Decimal.max(0, outstandingDec.minus(recoverable));

      if (recoverable.isPositive()) {
        const roundedRecoverable = roundMoney(recoverable, settings.rounding_rule);
        totalDeductions = totalDeductions.plus(roundedRecoverable);
        availableForLoans = Decimal.max(0, availableForLoans.minus(roundedRecoverable));

        computedLines.push({
          componentId: null,
          componentCode: `ADV_EMI_${loan.loanId.slice(0, 6).toUpperCase()}`,
          componentName: 'Advance / Loan EMI Recovery',
          type: 'deduction',
          amount: roundedRecoverable.toNumber(),
          fullMonthAmount: roundedRecoverable.toNumber(),
          isProRata: false,
          sortOrder: 190,
          trace: {
            inputs: { loanId: loan.loanId, emi: loan.emi, outstanding: loan.outstanding },
            raw_value: recoverable.toNumber(),
            rounded_value: roundedRecoverable.toNumber(),
            notes: shortfall.isPositive()
              ? `Partial recovery; shortfall of ₹${shortfall.toFixed(2)} carried forward`
              : `Remaining balance after EMI: ₹${remaining.toFixed(2)}`,
          },
        });
      }

      loanRecoveries.push({
        loanId: loan.loanId,
        requestedEmi: emiDec.toNumber(),
        recoveredAmount: recoverable.toNumber(),
        remainingOutstanding: remaining.toNumber(),
        carriedShortfall: shortfall.toNumber(),
      });
    }
  }

  // 10. Net Pay
  let netPayDec = totalGross.minus(totalDeductions);
  if (netPayDec.isNegative()) {
    netPayDec = new Decimal(0);
  }

  if (settings.round_net_to_whole_rupee) {
    netPayDec = netPayDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  } else {
    netPayDec = roundMoney(netPayDec, settings.rounding_rule);
  }

  const finalGross = roundMoney(totalGross, settings.rounding_rule).toNumber();
  const finalDeductions = roundMoney(totalDeductions, settings.rounding_rule).toNumber();
  const finalContributions = roundMoney(totalContributions, settings.rounding_rule).toNumber();
  const finalNet = netPayDec.toNumber();
  const finalMonthlyCTC = new Decimal(finalGross).plus(finalContributions).toNumber();

  computedLines.sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    lines: computedLines,
    fullMonthGross: roundMoney(resolvedFullMonthGross, settings.rounding_rule).toNumber(),
    proRataReductionAmount,
    gross: finalGross,
    totalDeductions: finalDeductions,
    totalContributions: finalContributions,
    netPay: finalNet,
    ctcMonthly: finalMonthlyCTC,
    ctcAnnual: new Decimal(finalMonthlyCTC).times(12).toNumber(),
    paidDays: effectivePaidDays,
    lopDays: lopDaysNumber,
    daysBasis: daysBasisNumber,
    loanRecoveries,
    trace: traceMap,
  };
}

/**
 * State-specific Professional Tax (PT) Slab Resolver.
 * Prioritizes organization-configured PT slabs (case-insensitive state lookup)
 * before falling back to standard Maharashtra / Karnataka / Default slabs.
 */
export function calculateProfessionalTax(
  gross: Decimal,
  state: string,
  gender: 'male' | 'female' | 'other' = 'male',
  month: number = 1,
  config?: PTConfig | Record<string, unknown> | null
): Decimal {
  const grossNum = gross.toNumber();
  const normalizedState = (state || 'Maharashtra').trim().toLowerCase();

  // 1. Dynamic org statutory PT config lookup
  const statesObj = (config as PTConfig | undefined)?.states;
  if (statesObj && typeof statesObj === 'object') {
    const matchedKey = Object.keys(statesObj).find(
      (k) => k.trim().toLowerCase() === normalizedState
    ) || Object.keys(statesObj).find((k) => k.trim().toLowerCase() === 'default');

    if (matchedKey) {
      const stateRule = statesObj[matchedKey];
      const slabs =
        gender === 'female' && stateRule?.female_slabs && stateRule.female_slabs.length > 0
          ? stateRule.female_slabs
          : stateRule?.male_slabs && stateRule.male_slabs.length > 0
            ? stateRule.male_slabs
            : stateRule?.slabs || [];

      for (const slab of slabs) {
        const min = slab.min_gross ?? 0;
        const max = slab.max_gross ?? Infinity;
        if (grossNum >= min && (slab.max_gross === null || slab.max_gross === undefined || grossNum <= max)) {
          if (month === 2 && slab.february_tax !== undefined) {
            return new Decimal(slab.february_tax);
          }
          return new Decimal(slab.tax || 0);
        }
      }
    }
  }

  // 2. Built-in statutory fallbacks
  if (normalizedState === 'maharashtra') {
    if (gender === 'female' && grossNum <= 25000) return new Decimal(0);
    if (grossNum <= 7500) return new Decimal(0);
    if (grossNum <= 10000) return new Decimal(175);
    return month === 2 ? new Decimal(300) : new Decimal(200);
  }

  if (normalizedState === 'karnataka') {
    return grossNum >= 15000 ? new Decimal(200) : new Decimal(0);
  }

  return grossNum >= 15000 ? new Decimal(200) : new Decimal(0);
}
