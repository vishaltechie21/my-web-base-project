import Decimal from 'decimal.js';
import type {
  SalaryComponent,
  SalaryStructureComponent,
  PayrollSettings,
  CalculationTrace,
} from '../../types/payroll';
import type {
  CalculateSalaryInput,
  CalculateSalaryOutput,
  PayrollLineResult,
  LoanRecoveryResult,
} from './types';
import { evaluateFormula } from './expression';
import { resolveCalculationOrder } from './resolveOrder';

// Ensure 28 digits precision with round half up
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

/**
 * Format a Decimal to a standard 2-decimal rounded number
 */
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
  // Default: round_half_up
  return val.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Compute effective active days in the month for mid-month joiners or leavers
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
  const currentMonth = month || new Date().getMonth() + 1; // 1-12

  const monthStart = new Date(Date.UTC(currentYear, currentMonth - 1, 1));
  const monthEnd = new Date(Date.UTC(currentYear, currentMonth, 0));

  let startDay = 1;
  let endDay = daysInMonth;

  if (joinDate) {
    const jd = new Date(joinDate + 'T00:00:00Z');
    if (jd >= monthStart && jd <= monthEnd) {
      startDay = jd.getUTCDate();
    } else if (jd > monthEnd) {
      return 0; // Joined after this month
    }
  }

  if (exitDate) {
    const ed = new Date(exitDate + 'T00:00:00Z');
    if (ed >= monthStart && ed <= monthEnd) {
      endDay = ed.getUTCDate();
    } else if (ed < monthStart) {
      return 0; // Left before this month
    }
  }

  return Math.max(0, endDay - startDay + 1);
}

/**
 * Main Payroll Calculation Engine
 */
export function calculateSalary(input: CalculateSalaryInput): CalculateSalaryOutput {
  const settings: PayrollSettings = { ...DEFAULT_SETTINGS, ...(input.settings || {}) };
  const attendance = input.attendanceSummary;

  // Resolve month & year (fallback to joinDate or exitDate if given, else current date)
  let month = input.month;
  let year = input.year;

  if (!month) {
    if (attendance.joinDate) {
      const parts = attendance.joinDate.split('-');
      if (parts.length >= 2) month = parseInt(parts[1], 10);
    } else if (attendance.exitDate) {
      const parts = attendance.exitDate.split('-');
      if (parts.length >= 2) month = parseInt(parts[1], 10);
    }
  }
  if (!year) {
    if (attendance.joinDate) {
      const parts = attendance.joinDate.split('-');
      if (parts.length >= 1) year = parseInt(parts[0], 10);
    } else if (attendance.exitDate) {
      const parts = attendance.exitDate.split('-');
      if (parts.length >= 1) year = parseInt(parts[0], 10);
    }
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

  // 2. Active days (mid-month joiner / leaver)
  const activeDays = calculateActiveDaysInMonth(
    attendance.daysInMonth,
    attendance.joinDate,
    attendance.exitDate,
    month,
    year
  );

  // Paid days calculation
  const lopDaysNumber = Math.max(0, attendance.lopDays || 0);
  let effectivePaidDays = Math.max(0, Math.min(activeDays, attendance.paidDays));

  // If LOP is driven by attendance and explicit LOP days provided
  if (settings.lop_from_attendance && lopDaysNumber > 0) {
    effectivePaidDays = Math.max(0, activeDays - lopDaysNumber);
  }

  // Pro-rata factor
  const proRataFactor = daysBasisNumber > 0
    ? Decimal.min(1, new Decimal(effectivePaidDays).dividedBy(daysBasisNumber))
    : new Decimal(1);

  // 3. Resolve Components from Structure + Overrides + Catalog
  const componentsList: SalaryComponent[] = [];
  const structComps = input.structure.components || [];

  for (const sc of structComps) {
    const baseComp = sc.component || input.componentsCatalog?.find((c) => c.id === sc.component_id);
    if (!baseComp || !baseComp.is_active) continue;

    // Apply structure overrides
    const effectiveComp: SalaryComponent = {
      ...baseComp,
      calc_type: sc.override_calc_type || baseComp.calc_type,
      default_value: sc.override_value !== null && sc.override_value !== undefined ? sc.override_value : baseComp.default_value,
      formula: sc.override_formula || baseComp.formula,
      payslip_order: sc.sort_order ?? baseComp.payslip_order,
    };

    // Apply employee-specific overrides
    const empOverride = input.employeeOverrides?.find((o) => o.component_id === baseComp.id);
    if (empOverride) {
      if (empOverride.fixed_value !== null && empOverride.fixed_value !== undefined) {
        effectiveComp.calc_type = 'fixed';
        effectiveComp.default_value = empOverride.fixed_value;
      } else if (empOverride.percentage !== null && empOverride.percentage !== undefined) {
        effectiveComp.calc_type = 'percentage';
        effectiveComp.default_value = empOverride.percentage;
      }
    }

    componentsList.push(effectiveComp);
  }

  // Topologically sort components to resolve calculation order
  const orderedComponents = resolveCalculationOrder(componentsList);

  // 4. CTC / Gross Setup
  let ctcAnnualDec = new Decimal(input.ctcAnnual || 0);
  let monthlyCTCDec = ctcAnnualDec.dividedBy(12);

  if (ctcAnnualDec.isZero() && input.grossMonthly) {
    // Forward Gross calculation mode
    monthlyCTCDec = new Decimal(input.grossMonthly);
    ctcAnnualDec = monthlyCTCDec.times(12);
  }

  // 5. STEP 1: SOLVE FULL-MONTH SALARY STRUCTURE AT 100% SCALE
  // Balancing component (e.g. SPECIAL allowance)
  const balancingComp = orderedComponents.find(
    (c) => c.type === 'income' && c.calc_type === 'formula' && c.formula && c.formula.includes('CTC')
  );

  let balancingValue = new Decimal(0);
  const maxIterations = balancingComp ? 15 : 1;
  const tolerance = new Decimal(0.01);

  const fullMonthMap = new Map<string, Decimal>();

  for (let iteration = 0; iteration < maxIterations; iteration++) {
    fullMonthMap.clear();

    const fullFormulaVars: Record<string, Decimal> = {
      CTC: ctcAnnualDec,
      CTC_MONTHLY: monthlyCTCDec,
      GROSS: new Decimal(0),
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

    let runningFullGross = new Decimal(0);
    let runningFullEmployerCost = new Decimal(0);

    for (const comp of orderedComponents) {
      const code = comp.code.toUpperCase();
      let fullAmount = new Decimal(0);

      if (balancingComp && comp.code === balancingComp.code && iteration > 0) {
        fullAmount = balancingValue;
      } else {
        switch (comp.calc_type) {
          case 'fixed':
            fullAmount = new Decimal(comp.default_value || 0);
            break;

          case 'percentage': {
            const pct = new Decimal(comp.default_value || 0).dividedBy(100);
            const parentCode = (comp.percentage_of || 'BASIC').toUpperCase();

            let baseVal = new Decimal(0);
            if (parentCode === 'CTC') {
              baseVal = monthlyCTCDec;
            } else if (parentCode === 'GROSS') {
              baseVal = runningFullGross;
            } else if (fullFormulaVars[parentCode]) {
              baseVal = fullFormulaVars[parentCode];
            }

            fullAmount = baseVal.times(pct);
            break;
          }

          case 'formula': {
            if (comp.formula) {
              try {
                fullFormulaVars.GROSS = runningFullGross;
                fullAmount = evaluateFormula(comp.formula, fullFormulaVars);
              } catch {
                fullAmount = new Decimal(0);
              }
            }
            break;
          }

          case 'slab': {
            if (comp.code === 'PT') {
              fullAmount = calculateProfessionalTax(
                runningFullGross,
                input.state || 'Maharashtra',
                input.gender || 'male',
                month,
                input.statutoryConfig?.PT?.config
              );
            }
            break;
          }

          default:
            fullAmount = new Decimal(comp.default_value || 0);
        }
      }

      // Min/Max caps
      if (comp.min_value !== null && comp.min_value !== undefined) {
        fullAmount = Decimal.max(fullAmount, new Decimal(comp.min_value));
      }
      if (comp.max_value !== null && comp.max_value !== undefined) {
        fullAmount = Decimal.min(fullAmount, new Decimal(comp.max_value));
      }

      const roundedFull = roundMoney(fullAmount, settings.rounding_rule);
      fullMonthMap.set(code, roundedFull);
      fullFormulaVars[code] = roundedFull;

      if (comp.type === 'income') {
        runningFullGross = runningFullGross.plus(roundedFull);
        fullFormulaVars.GROSS = runningFullGross;
      } else if (comp.type === 'contribution') {
        runningFullEmployerCost = runningFullEmployerCost.plus(roundedFull);
      }
    }

    if (balancingComp && !ctcAnnualDec.isZero()) {
      const currentTotalCost = runningFullGross.plus(runningFullEmployerCost);
      const diff = monthlyCTCDec.minus(currentTotalCost);
      if (diff.abs().lessThanOrEqualTo(tolerance)) {
        break;
      }
      balancingValue = Decimal.max(0, balancingValue.plus(diff));
    } else {
      break;
    }
  }

  // 6. STEP 2: APPLY PRO-RATA AND EVALUATE EARNED AMOUNTS & DEDUCTIONS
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

  // First pass: Calculate all Income components
  for (const comp of orderedComponents) {
    if (comp.type !== 'income') continue;
    const code = comp.code.toUpperCase();
    const fullAmount = fullMonthMap.get(code) || new Decimal(0);

    let earnedAmount = fullAmount;
    if (comp.is_pro_rata) {
      earnedAmount = fullAmount.times(proRataFactor);
    }

    const roundedEarned = roundMoney(earnedAmount, settings.rounding_rule);
    earnedVars[code] = roundedEarned;
    earnedGross = earnedGross.plus(roundedEarned);
    earnedVars.GROSS = earnedGross;

    const trace: CalculationTrace = {
      formula: comp.formula || undefined,
      inputs: { fullMonthAmount: fullAmount.toNumber(), proRataFactor: proRataFactor.toNumber() },
      pro_rata_factor: comp.is_pro_rata ? proRataFactor.toNumber() : 1,
      raw_value: earnedAmount.toNumber(),
      rounded_value: roundedEarned.toNumber(),
      applied_rule: settings.rounding_rule,
      notes: comp.is_pro_rata && effectivePaidDays < daysBasisNumber ? `Pro-rated ${effectivePaidDays}/${daysBasisNumber} days` : undefined,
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

  // Second pass: Calculate Contributions and Deductions on earned amounts
  for (const comp of orderedComponents) {
    if (comp.type === 'income') continue;
    const code = comp.code.toUpperCase();
    let earnedAmount = new Decimal(0);
    const fullAmount = fullMonthMap.get(code) || new Decimal(0);

    if (comp.type === 'deduction' && comp.calc_type === 'attendance_based') {
      // Direct LOP deduction if structure models LOP as a deduction row
      if (earnedGross.isPositive() && daysBasisNumber > 0 && lopDaysNumber > 0) {
        const perDaySalary = earnedGross.dividedBy(daysBasisNumber);
        earnedAmount = perDaySalary.times(lopDaysNumber);
      }
    } else if (comp.calc_type === 'slab' && comp.code === 'PT') {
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
      if (parentCode === 'GROSS') {
        baseVal = earnedGross;
      } else if (earnedVars[parentCode]) {
        baseVal = earnedVars[parentCode];
      }
      earnedAmount = baseVal.times(pct);
    } else {
      earnedAmount = fullAmount;
    }

    const roundedEarned = roundMoney(earnedAmount, settings.rounding_rule);
    earnedVars[code] = roundedEarned;

    const trace: CalculationTrace = {
      formula: comp.formula || undefined,
      inputs: { earnedGross: earnedGross.toNumber() },
      pro_rata_factor: 1,
      raw_value: earnedAmount.toNumber(),
      rounded_value: roundedEarned.toNumber(),
      applied_rule: settings.rounding_rule,
    };
    traceMap[code] = trace;

    computedLines.push({
      componentId: comp.id,
      componentCode: comp.code,
      componentName: comp.name,
      type: comp.type,
      amount: roundedEarned.toNumber(),
      fullMonthAmount: fullAmount.toNumber(),
      isProRata: false,
      sortOrder: comp.payslip_order || 0,
      trace,
    });
  }

  // 7. Adjustments (Arrears, Bonus, Advances)
  if (input.adjustments && input.adjustments.length > 0) {
    for (const adj of input.adjustments) {
      const adjAmount = new Decimal(adj.amount || 0);
      if (adjAmount.isZero()) continue;

      const roundedAdj = roundMoney(adjAmount, settings.rounding_rule);
      const trace: CalculationTrace = {
        inputs: { reason: adj.reason || '', label: adj.label },
        raw_value: adjAmount.toNumber(),
        rounded_value: roundedAdj.toNumber(),
        notes: `Adjustment: ${adj.label}`,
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

  // 8. Totals Calculation
  const totalGross = computedLines
    .filter((l) => l.type === 'income')
    .reduce((sum, l) => sum.plus(new Decimal(l.amount)), new Decimal(0));

  let totalDeductions = computedLines
    .filter((l) => l.type === 'deduction')
    .reduce((sum, l) => sum.plus(new Decimal(l.amount)), new Decimal(0));

  const totalContributions = computedLines
    .filter((l) => l.type === 'contribution')
    .reduce((sum, l) => sum.plus(new Decimal(l.amount)), new Decimal(0));

  // 9. Loan Recoveries with Negative Net Guard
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
        availableForLoans = availableForLoans.minus(roundedRecoverable);

        computedLines.push({
          componentId: null,
          componentCode: `LOAN_EMI_${loan.loanId.slice(0, 8)}`,
          componentName: 'Loan EMI Recovery',
          type: 'deduction',
          amount: roundedRecoverable.toNumber(),
          fullMonthAmount: roundedRecoverable.toNumber(),
          isProRata: false,
          sortOrder: 190,
          trace: {
            inputs: { loanId: loan.loanId, emi: loan.emi, outstanding: loan.outstanding },
            raw_value: recoverable.toNumber(),
            rounded_value: roundedRecoverable.toNumber(),
            notes: shortfall.isPositive() ? `Shortfall of ₹${shortfall.toFixed(2)} carried forward` : undefined,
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
 * State-specific Professional Tax (PT) Slab Resolver
 */
export function calculateProfessionalTax(
  gross: Decimal,
  state: string,
  gender: 'male' | 'female' | 'other' = 'male',
  month: number = 1,
  config?: any
): Decimal {
  const grossNum = gross.toNumber();
  const normalizedState = (state || 'Maharashtra').trim();

  // 1. Maharashtra Rule
  if (normalizedState.toLowerCase() === 'maharashtra') {
    if (gender === 'female' && grossNum <= 25000) {
      return new Decimal(0);
    }
    if (grossNum <= 7500) {
      return new Decimal(0);
    }
    if (grossNum <= 10000) {
      return new Decimal(175);
    }
    return month === 2 ? new Decimal(300) : new Decimal(200);
  }

  // 2. Karnataka Rule
  if (normalizedState.toLowerCase() === 'karnataka') {
    return grossNum >= 15000 ? new Decimal(200) : new Decimal(0);
  }

  // 3. Configurable Slabs if provided in statutory config
  const stateConfig = config?.states?.[normalizedState] || config?.states?.['Default'];
  if (stateConfig?.slabs) {
    for (const slab of stateConfig.slabs) {
      const min = slab.min_gross ?? 0;
      const max = slab.max_gross ?? Infinity;
      if (grossNum >= min && (slab.max_gross === null || grossNum <= max)) {
        if (month === 2 && slab.february_tax !== undefined) {
          return new Decimal(slab.february_tax);
        }
        return new Decimal(slab.tax || 0);
      }
    }
  }

  // Fallback: Default standard slab
  return grossNum >= 15000 ? new Decimal(200) : new Decimal(0);
}
