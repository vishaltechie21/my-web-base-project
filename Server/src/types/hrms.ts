
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern';
export type EmploymentStatus = 'active' | 'on_leave' | 'terminated' | 'resigned';

export interface EmployeeProfile {
  employee_id: string | null;
  date_of_joining: string | null;
  date_of_birth: string | null;
  department: string | null;
  designation: string | null;
  employment_type: EmploymentType | null;
  employment_status: EmploymentStatus | null;
  salary: number | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  pan_number: string | null;
  aadhaar_number: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relation: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  reporting_manager_id: string | null;
  hr_manager_id: string | null;
  biometric_id: string | null;
  last_attendance_sync: string | null;
  profile_type: string | null;
  parent_id: string | null;
}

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
  // Advanced HR fields
  probation_eligible?: boolean;
  probation_months_required?: number;
  is_short_leave?: boolean;
  max_days_per_month?: number;
  max_hours_per_leave?: number;
  max_leaves_per_month?: number;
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
  // Short Leave fields
  is_short_leave?: boolean;
  sl_date?: string;
  sl_start_time?: string;
  sl_hours?: number;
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

export type KPIStatus = 'on_track' | 'at_risk' | 'below_target';
export type AppraisalStatus = 'draft' | 'pending_review' | 'completed' | 'cancelled';

export interface KPITemplate {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  category: string | null;
  target_value: number;
  unit: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmployeeKPI {
  id: string;
  user_id: string;
  kpi_template_id: string;
  period: string;
  target_value: number;
  actual_value: number | null;
  status: KPIStatus;
  notes: string | null;
  evaluated_by: string | null;
  evaluated_at: string | null;
  created_at: string;
  updated_at: string;
  kpi_template?: KPITemplate;
  evaluator?: { id: string; name: string };
}

export interface Appraisal {
  id: string;
  user_id: string;
  appraisal_period: string;
  start_date: string;
  end_date: string;
  status: AppraisalStatus;
  overall_rating: number | null;
  employee_comments: string | null;
  manager_comments: string | null;
  reviewer_id: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  user?: { id: string; name: string; email: string };
  reviewer?: { id: string; name: string; email: string };
  feedbacks?: AppraisalFeedback[];
}

export interface AppraisalFeedback {
  id: string;
  appraisal_id: string;
  feedback_type: 'strength' | 'improvement_area' | 'goal';
  title: string;
  description: string;
  added_by: string;
  created_at: string;
}

export interface KPIAssignmentData {
  kpi_template_id: string;
  period: string;
  target_value: number;
}

export interface AppraisalFormData {
  appraisal_period: string;
  start_date: string;
  end_date: string;
  reviewer_id: string;
}

// --- Payroll Types ---

export type PayrollSyncType = 'salary' | 'incentive' | 'attendance' | 'full';

export interface PayrollConfig {
  id: string;
  organization_id: string;
  payroll_provider: string;
  api_endpoint: string;
  api_key: string;
  api_secret: string;
  sync_frequency: string;
  sync_enabled: boolean;
  last_sync_at: string | null;
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface PayrollConfigFormData {
  payroll_provider: string;
  api_endpoint: string;
  api_key: string;
  api_secret: string;
  sync_frequency: string;
  sync_enabled: boolean;
  metadata?: Record<string, any>;
}

export interface PayrollSyncLog {
  id: string;
  organization_id: string;
  sync_type: PayrollSyncType;
  status: 'success' | 'failed' | 'partial';
  records_processed: number;
  records_synced: number;
  error_message: string | null;
  sync_started_at: string;
  sync_completed_at: string | null;
}
