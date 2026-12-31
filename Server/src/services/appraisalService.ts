import { supabase } from '../config/database.js';
import { countWorkingDays } from '../utils/holidayCalendar.js';

/** How much of a working day a saved status stands for. Every other status is a full day. */
const DAY_WORKED: Record<string, number> = { absent: 0, half_day: 0.5, on_leave: 0, weekly_off: 0, holiday: 0 };

export interface AppraisalMetrics {
  user_id: string;
  period: string;
  task_completion_rate: number;
  on_time_delivery_rate: number;
  kpi_score: number;
  attendance_percentage: number;
  late_logins: number;
  leave_count: number;
  peer_feedback_avg: number;
  manager_rating: number;
}

export interface AIEvaluationResult {
  overall_score: number;
  category_scores: {
    performance: number;
    attendance: number;
    culture: number;
  };
  strengths: string[];
  weaknesses: string[];
  suggested_increment_min: number;
  suggested_increment_max: number;
}

export class AppraisalService {
  static async getEmployeeAppraisalData(employeeId: string, startDate: string, endDate: string) {
    // 1. Fetch user basics
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, name, email, department, designation, salary, date_of_joining, organization_id, working_day_plan_id')
      .eq('id', employeeId)
      .single();

    if (userError || !user) throw new Error(userError?.message || 'Employee not found');

    let taskCompletionRate = 0;
    let onTimeDeliveryRate = 0;
    try {
      const { data: tasks, error: tasksError } = await supabase
        .from('hrms_tasks')
        .select('status, due_date, completed_at')
        .eq('assigned_to', employeeId)
        .gte('due_date', startDate)
        .lte('due_date', endDate);

      if (!tasksError && tasks) {
        const totalTasks = tasks.length;
        const completedTasks = tasks.filter(t => t.status === 'completed').length;
        const onTimeTasks = tasks.filter(t => t.status === 'completed' && t.completed_at && new Date(t.completed_at) <= new Date(t.due_date)).length;

        taskCompletionRate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
        onTimeDeliveryRate = completedTasks > 0 ? (onTimeTasks / completedTasks) * 100 : 0;
      }
    } catch (_e) {
      console.warn('Tasks fetch failed');
    }

    let kpiScore = 0;
    try {
      const { data: kpis, error: kpiError } = await supabase
        .from('employee_kpis')
        .select('achievement_percentage')
        .eq('user_id', employeeId)
        .gte('created_at', startDate)
        .lte('created_at', endDate);

      if (!kpiError && kpis) {
        kpiScore = kpis.length > 0 ? kpis.reduce((acc, curr) => acc + (curr.achievement_percentage || 0), 0) / kpis.length : 0;
      }
    } catch (_e) {
      console.warn('KPI fetch failed');
    }

    let attendancePercentage = 0;
    let lateLogins = 0;
    try {
      const { data: attendance, error: attError } = await supabase
        .from('attendance')
        .select('status, date, remarks')
        .eq('user_id', employeeId)
        .gte('date', startDate)
        .lte('date', endDate);

      if (!attError && attendance) {
        const today = new Date().toISOString().slice(0, 10);
        const [{ data: holidays, error: holidayError }, { data: plan, error: planError }] = await Promise.all([
          supabase.from('holidays').select('name, date, is_recurring').eq('organization_id', user.organization_id || user.id),
          user.working_day_plan_id
            ? supabase.from('working_day_plans').select('working_days').eq('id', user.working_day_plan_id).maybeSingle()
            : { data: null, error: null },
        ]);
        if (holidayError || planError) throw holidayError || planError;

        const workingDays = countWorkingDays(holidays || [], {
          start: startDate.slice(0, 10),
          end: endDate.slice(0, 10) < today ? endDate.slice(0, 10) : today,
          workingDays: plan?.working_days,
          joined: user.date_of_joining,
        });
        const daysWorked = attendance.reduce((sum, a) => sum + (DAY_WORKED[String(a.status)] ?? 1), 0);
        attendancePercentage = workingDays > 0 ? Math.min(100, (daysWorked / workingDays) * 100) : 0;
        lateLogins = attendance.filter(a => (a as { remarks?: string }).remarks === 'Late came' || a.status === 'Late came').length;
      }
    } catch (_e) {
      console.warn('Attendance fetch failed');
    }

    let leaveCount = 0;
    try {
      const { data: leaves, error: leaveError } = await supabase
        .from('leave_requests')
        .select('total_days')
        .eq('user_id', employeeId)
        .eq('status', 'approved')
        .gte('start_date', startDate)
        .lte('start_date', endDate);

      if (!leaveError && leaves) {
        leaveCount = leaves.reduce((acc, curr) => acc + (curr.total_days || 0), 0);
      }
    } catch (_e) {
      console.warn('Leaves fetch failed');
    }

    let peerFeedbackAvg = 0;
    try {
      const { data: peerRatings, error: peerError } = await supabase
        .from('peer_ratings')
        .select('rating')
        .eq('user_id', employeeId);

      if (!peerError && peerRatings) {
        peerFeedbackAvg = peerRatings.length > 0 ? peerRatings.reduce((acc, curr) => acc + curr.rating, 0) / peerRatings.length : 0;
      }
    } catch (_e) {
      console.warn('Peer Ratings fetch failed');
    }

    return {
      user,
      metrics: {
        task_completion_rate: Number(taskCompletionRate.toFixed(2)),
        on_time_delivery_rate: Number(onTimeDeliveryRate.toFixed(2)),
        kpi_score: Number(kpiScore.toFixed(2)),
        attendance_percentage: Number(attendancePercentage.toFixed(2)),
        late_logins: lateLogins,
        leave_count: leaveCount,
        peer_feedback_avg: Number(peerFeedbackAvg.toFixed(2)),
      }
    };
  }

  static evaluatePerformance(metrics: AppraisalMetrics): AIEvaluationResult {
    const perfComp = (metrics.task_completion_rate + metrics.on_time_delivery_rate + metrics.kpi_score) / 3;
    const attComp = Math.min(metrics.attendance_percentage, 100);
    const cultComp = (metrics.peer_feedback_avg / 5) * 100;
    const overallScore = (perfComp * 0.5) + (attComp * 0.2) + (cultComp * 0.3);

    const strengths: string[] = [];
    const weaknesses: string[] = [];
    
    if (metrics.task_completion_rate >= 90) strengths.push('Excellent task completion');
    if (metrics.attendance_percentage >= 95) strengths.push('Outstanding punctuality');
    if (metrics.peer_feedback_avg >= 4) strengths.push('Great team player (culture)');

    if (metrics.task_completion_rate < 70) weaknesses.push('Improve task completion speed');
    if (metrics.late_logins > 5) weaknesses.push('Frequent late logins');

    let incrementMin = 0;
    let incrementMax = 0;
    if (overallScore >= 90) { incrementMin = 15; incrementMax = 25; }
    else if (overallScore >= 80) { incrementMin = 10; incrementMax = 15; }
    else if (overallScore >= 70) { incrementMin = 5; incrementMax = 10; }

    return {
      overall_score: Number(overallScore.toFixed(2)),
      category_scores: {
        performance: Number(perfComp.toFixed(2)),
        attendance: Number(attComp.toFixed(2)),
        culture: Number(cultComp.toFixed(2)),
      },
      strengths,
      weaknesses,
      suggested_increment_min: incrementMin,
      suggested_increment_max: incrementMax
    };
  }

  static async submitAppraisal(appraisalData: Partial<AppraisalMetrics> & Record<string, unknown>) {
    // Clean up empty strings or undefined UUIDs to avoid DB errors
    const cleanedData = { ...appraisalData };
    if (!cleanedData.reviewer_id) delete cleanedData.reviewer_id;
    if (!cleanedData.approved_by) delete cleanedData.approved_by;

    const { data, error } = await supabase
      .from('appraisals')
      .insert({
        ...cleanedData,
        updated_at: new Date().toISOString()
      })
      .select()
      .maybeSingle();

    if (error) {
      console.error('Database Error during appraisal submission:', error);
      throw new Error(`Database Error: ${error.message}`);
    }
    return data;
  }

  static async getAppraisalHistory(employeeId: string) {
    const { data, error } = await supabase
      .from('appraisals')
      .select('*')
      .eq('user_id', employeeId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  }
}
