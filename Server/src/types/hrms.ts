
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern';
export type EmploymentStatus = 'active' | 'on_leave' | 'terminated' | 'resigned';

export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'on_leave';
export type AttendanceSource = 'biometric' | 'manual' | 'mobile_app';

export interface AttendanceRecord {
  id: string;
  user_id: string;
  date: string;
  check_in_time: string;
  check_out_time: string | null;
  break_duration_minutes: number;
  total_work_hours: number | null;
  status: AttendanceStatus;
  attendance_source: AttendanceSource;
  biometric_device_id: string | null;
  location: string | null;
  remarks: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaveType {
  id: string;
  organization_id: string;
  name: string;
  max_days_per_year: number;
  carry_forward_allowed: boolean;
  requires_approval: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveRequest {
  id: string;
  user_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: LeaveRequestStatus;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  leave_type?: LeaveType;
  user?: { id: string; name: string; email: string };
  approver?: { id: string; name: string; email: string };
}

export interface LeaveBalance {
  id: string;
  user_id: string;
  leave_type_id: string;
  year: number;
  allocated_days: number;
  used_days: number;
  carried_forward_days: number;
  available_days: number;
  updated_at: string;
  leave_type?: LeaveType;
}

export interface Holiday {
  id: string;
  organization_id: string;
  name: string;
  date: string;
  description: string | null;
  is_recurring: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  created_by_user?: { id: string; name: string; email: string };
}

export interface CreateHolidayData {
  name: string;
  date: string;
  description?: string;
  is_recurring?: boolean;
}

export interface LeaveCalendarDay {
  date: string;
  leave_requests: LeaveRequest[];
  is_holiday?: boolean;
  holiday_name?: string;
}
