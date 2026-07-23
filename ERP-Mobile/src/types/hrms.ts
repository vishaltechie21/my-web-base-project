export type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'on_leave';
export type AttendanceSource = 'manual' | 'biometric' | 'mobile_app' | 'auto_checkout';

export interface AttendanceRecord {
  id: string;
  user_id: string;
  user_name?: string;
  date: string;
  check_in_time?: string | null;
  check_out_time?: string | null;
  status: AttendanceStatus;
  source?: AttendanceSource;
  location?: string | null;
  remarks?: string | null;
  total_work_hours?: number | null;
  created_at?: string;
}

export interface AttendanceSummary {
  total_days: number;
  present_days: number;
  absent_days: number;
  late_days: number;
  half_days: number;
  leave_days: number;
  attendance_percentage: number;
  avg_hours_per_day: number;
}

export type LeaveType = 'casual' | 'sick' | 'earned' | 'maternity' | 'paternity' | 'unpaid';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveBalance {
  casual: { total: number; used: number; remaining: number };
  sick: { total: number; used: number; remaining: number };
  earned: { total: number; used: number; remaining: number };
  unpaid: { total: number; used: number; remaining: number };
}

export interface LeaveRequest {
  id: string;
  user_id: string;
  user_name?: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  is_half_day?: boolean;
  half_day_session?: 'first_half' | 'second_half';
  reason: string;
  status: LeaveStatus;
  applied_on: string;
  reviewed_by?: string | null;
  reviewer_remarks?: string | null;
}

export interface PerformanceStats {
  rating: number; // e.g. 4.5 out of 5
  kpis: {
    title: string;
    target: number;
    achieved: number;
    unit: string;
  }[];
  review_period: string;
  manager_feedback?: string;
}

export interface HrmsTask {
  id: string;
  title: string;
  description: string;
  assigned_to: string;
  due_date: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed';
  created_at: string;
}

export interface HrmsDocument {
  id: string;
  user_id: string;
  title: string;
  category: 'identity' | 'contract' | 'payslip' | 'certificate' | 'other';
  file_url: string;
  file_name: string;
  uploaded_at: string;
}

export interface Payslip {
  id: string;
  month: string;
  year: number;
  basic_salary: number;
  allowances: number;
  deductions: number;
  net_salary: number;
  status: 'paid' | 'pending';
  download_url?: string;
}
