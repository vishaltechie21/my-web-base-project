import { supabase } from '../config/database.js';
import type { SalaryComponent } from '../types/payroll.js';

export interface AttendanceMonthSummary {
  total_days_in_month: number;
  present_days: number;
  absent_days: number;
  half_days: number;
  paid_leaves: number;
  unpaid_leaves: number;
  total_work_hours: number;
  overtime_hours: number;
  late_penalty_hours: number;
  late_days: number;
}

export class PayrollEngineService {
  private static resolvePerDaySalary(
    salaryStructure: { per_day_salary: number | null; salary: number | null },
    month: number,
    year: number
  ): number {
    const configuredPerDay = Number(salaryStructure.per_day_salary || 0);
    if (configuredPerDay > 0) return configuredPerDay;

    const monthlySalary = Number(salaryStructure.salary || 0);
    if (monthlySalary <= 0) return 0;

    const totalDaysInMonth = new Date(year, month, 0).getDate();
    if (totalDaysInMonth <= 0) return 0;

    return monthlySalary / totalDaysInMonth;
  }

  /**
   * Calculate payroll for a single employee for a specific month and year
   */
  static async calculateEmployeePayroll(userId: string, month: number, year: number) {
    // 1. Fetch Salary Structure from users table
    const { data: salaryStructure, error: structureError } = await supabase
      .from('users')
      .select('id, organization_id, salary, per_day_salary, overtime_rate, deduction_per_late, salary_allowances, salary_deductions, pf_enabled, pf_amount, esi_enabled, esi_amount')
      .eq('id', userId)
      .single();

    if (structureError || !salaryStructure) {
      throw new Error(`Salary structure (user profile) not found for user ${userId}`);
    }

    // 2. Fetch Attendance & Leave Summary for the Month
    const summary = await this.getAttendanceSummary(userId, month, year);

    const totalDaysInMonth = summary.total_days_in_month;
    const effectivePerDaySalary = this.resolvePerDaySalary(salaryStructure, month, year);

    // Total unpaid days = absent days + unpaid leaves (LWP) + half-day fractions
    const unpaidDays = summary.absent_days + summary.unpaid_leaves + (summary.half_days * 0.5);
    const payableDays = Math.max(0, totalDaysInMonth - unpaidDays);

    // 3. Base Calculation Logic
    // Full monthly salary is given if 0 unpaid days. Otherwise deduct per day for LWP/Absent.
    const absentDeduction = Math.round(unpaidDays * effectivePerDaySalary);
    const monthlySalary = Number(salaryStructure.salary || 0);
    const basePay = monthlySalary > 0 
      ? Math.max(0, monthlySalary - absentDeduction)
      : Math.round(payableDays * effectivePerDaySalary);
    
    // Allowances
    let allowancesTotal = 0;
    const allowancesBreakdown = (salaryStructure.salary_allowances as SalaryComponent[] || []).map((comp: SalaryComponent) => {
      let amount = 0;
      if (comp.type === 'fixed') {
        amount = comp.amount;
      } else if (comp.type === 'percentage') {
        amount = (monthlySalary * comp.amount) / 100;
      }
      allowancesTotal += amount;
      return { ...comp, calculated_amount: amount };
    });

    // Overtime
    const overtimePay = Math.round(summary.overtime_hours * (salaryStructure.overtime_rate || 0));

    // Deductions
    const latePenaltyDeduction = Math.round(summary.late_days * (salaryStructure.deduction_per_late || 0));
    
    let otherDeductionsTotal = 0;
    const deductionsBreakdown = (salaryStructure.salary_deductions as SalaryComponent[] || []).map((comp: SalaryComponent) => {
      let amount = 0;
      if (comp.type === 'fixed') {
        amount = comp.amount;
      } else if (comp.type === 'percentage') {
        amount = (monthlySalary * comp.amount) / 100;
      }
      otherDeductionsTotal += amount;
      return { ...comp, calculated_amount: amount };
    });

    // Statutory Deductions (PF & ESI)
    const pfAmount = salaryStructure.pf_enabled ? Number(salaryStructure.pf_amount || 0) : 0;
    const esiAmount = salaryStructure.esi_enabled ? Number(salaryStructure.esi_amount || 0) : 0;
    const statutoryDeductionsTotal = pfAmount + esiAmount;

    // Totals
    const grossSalary = Math.round(basePay + overtimePay + allowancesTotal);
    const totalDeductions = Math.round(latePenaltyDeduction + statutoryDeductionsTotal + otherDeductionsTotal);
    const netSalary = Math.max(0, grossSalary - totalDeductions);

    return {
      user_id: userId,
      organization_id: salaryStructure.organization_id || userId,
      month,
      year,
      present_days: summary.present_days,
      absent_days: summary.absent_days,
      half_days: summary.half_days,
      paid_leaves: summary.paid_leaves,
      total_work_hours: summary.total_work_hours,
      overtime_hours: summary.overtime_hours,
      late_penalty_hours: summary.late_penalty_hours,
      late_days: summary.late_days,
      
      base_pay: basePay,
      overtime_pay: overtimePay,
      allowances_total: allowancesTotal,
      allowances_breakdown: allowancesBreakdown,
      gross_salary: grossSalary,
      
      late_penalty_deduction: latePenaltyDeduction,
      absent_deduction: absentDeduction,
      statutory_deductions_total: statutoryDeductionsTotal,
      other_deductions_total: otherDeductionsTotal,
      deductions_breakdown: deductionsBreakdown,
      
      net_salary: netSalary,
      status: 'generated',
      generated_at: new Date().toISOString(),
      metadata: {
        total_days: totalDaysInMonth,
        unpaid_days: unpaidDays,
        payable_days: payableDays,
        effective_per_day_salary: effectivePerDaySalary,
        pf_enabled: salaryStructure.pf_enabled ?? false,
        pf_amount: pfAmount,
        esi_enabled: salaryStructure.esi_enabled ?? false,
        esi_amount: esiAmount,
        employee_slip_enabled: true
      }
    };
  }

  /**
   * Fetch attendance summary from daily logs and approved leave records
   */
  private static async getAttendanceSummary(userId: string, month: number, year: number): Promise<AttendanceMonthSummary> {
    const totalDaysInMonth = new Date(year, month, 0).getDate();
    const startDate = new Date(year, month - 1, 1).toISOString().split('T')[0];
    const endDate = new Date(year, month, 0).toISOString().split('T')[0];

    // Fetch attendance records
    const { data: records, error } = await supabase
      .from('attendance')
      .select('*')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate);

    if (error && error.code !== 'PGRST116') throw error;

    // Fetch approved leave requests for the user in this month
    const { data: leaveRequests } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'approved')
      .gte('start_date', startDate)
      .lte('end_date', endDate);

    let paidLeaveCount = 0;
    let unpaidLeaveCount = 0;

    (leaveRequests || []).forEach(req => {
      const type = (req.leave_type || '').toLowerCase();
      const isUnpaid = type.includes('lwp') || type.includes('unpaid') || type.includes('without_pay');
      const days = req.total_days || 1;
      if (isUnpaid) {
        unpaidLeaveCount += days;
      } else {
        paidLeaveCount += days;
      }
    });

    const summary: AttendanceMonthSummary = {
      total_days_in_month: totalDaysInMonth,
      present_days: 0,
      absent_days: 0,
      half_days: 0,
      paid_leaves: paidLeaveCount,
      unpaid_leaves: unpaidLeaveCount,
      total_work_hours: 0,
      overtime_hours: 0,
      late_penalty_hours: 0,
      late_days: 0
    };

    (records || []).forEach(record => {
      if (record.status === 'present') summary.present_days++;
      else if (record.status === 'absent') summary.absent_days++;
      else if (record.status === 'half_day') summary.half_days += 0.5;
      else if (record.status === 'on_leave') {
        // If not already counted in leaveRequests, treat on_leave as paid leave by default
        if (paidLeaveCount === 0 && unpaidLeaveCount === 0) {
          summary.paid_leaves++;
        }
      }

      summary.total_work_hours += record.total_work_hours || 0;
      
      if (record.remarks && record.remarks.toLowerCase().includes('late')) {
        summary.late_days++;
      }
    });

    const totalDaysCount = summary.present_days + summary.half_days;
    const expectedHours = totalDaysCount * 8; 
    summary.overtime_hours = Math.max(0, summary.total_work_hours - expectedHours);

    return summary;
  }

  /**
   * Bulk generate payroll for all employees in an organization
   */
  static async bulkGeneratePayroll(organizationId: string, month: number, year: number) {
    // Get all employees belonging to this organization or created under it
    const { data: employees, error } = await supabase
      .from('users')
      .select('id, organization_id')
      .or(`organization_id.eq.${organizationId},id.eq.${organizationId}`);

    if (error) throw error;

    const results = [];
    for (const emp of employees || []) {
      try {
        const payrollData = await this.calculateEmployeePayroll(emp.id, month, year);
        
        // Upsert into payroll table
        const { data: saved, error: saveError } = await supabase
          .from('payroll')
          .upsert(payrollData, { onConflict: 'user_id, month, year' })
          .select()
          .single();

        if (saveError) {
          console.error(`Failed to save payroll for ${emp.id}:`, saveError);
        } else {
          results.push(saved);
        }
      } catch (err) {
        console.error(`Error generating payroll for ${emp.id}:`, err);
      }
    }

    return results;
  }
}
