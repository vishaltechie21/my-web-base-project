// HRMS TypeScript types for Maxpine CRM

// Employee Profile Extensions
export interface EmployeeProfile {
  employee_id?: string | null
  date_of_joining?: string | null // date
  date_of_birth?: string | null // date
  department?: string | null
  designation?: string | null
  employment_type?: EmploymentType | null
  employment_status?: EmploymentStatus | null
  salary?: number | null
  bank_account_number?: string | null
  bank_ifsc?: string | null
  pan_number?: string | null
  aadhaar_number?: string | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relation?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  pincode?: string | null
  reporting_manager_id?: string | null
  hr_manager_id?: string | null
  biometric_id?: string | null
  last_attendance_sync?: string | null
  profile_type?: string | null
  parent_id?: string | null
}

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern'
export type EmploymentStatus = 'active' | 'on_leave' | 'terminated' | 'resigned'

// Attendance
export interface AttendanceRecord {
  id: string
  user_id: string
  date: string // date
  check_in_time: string | null
  check_out_time: string | null
  break_duration_minutes: number
  total_work_hours: number | null
  status: AttendanceStatus
  attendance_source: AttendanceSource
  biometric_device_id: string | null
  location: string | null
  remarks: string | null
  created_at: string
  updated_at: string
}

export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'on_leave' | 'short_leave'
export type AttendanceSource = 'biometric' | 'manual' | 'mobile_app'

export interface AttendanceSummary {
  total_days: number
  present_days: number
  absent_days: number
  half_days: number
  on_leave_days: number
  total_work_hours: number
  average_work_hours: number
  early_days: number
  on_time_days: number
  late_days: number
  late_penalty_hours: number
}

// Working Shifts
export type ShiftRemarkType = 'Arrived Early' | 'Arrived On Time' | 'Arrived Late'

export interface WorkingShift {
  id: string
  organization_id: string
  shift_name: string
  start_time: string // HH:MM format
  end_time: string   // HH:MM format
  grace_minutes: number
  created_by: string
  created_at: string
  updated_at: string
}

export interface CreateShiftData {
  shift_name: string
  start_time: string
  end_time: string
  grace_minutes: number
}

export interface UpdateShiftData {
  shift_name?: string
  start_time?: string
  end_time?: string
  grace_minutes?: number
}

// Working Day Plans
export type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0=Sun, 1=Mon, ..., 6=Sat

export interface WorkingDayPlan {
  id: string
  organization_id: string
  plan_name: string
  working_days: WeekDay[] // e.g. [1,2,3,4,5] for Mon-Fri
  created_by: string
  created_at: string
  updated_at: string
}

export interface CreateWorkingDayPlanData {
  plan_name: string
  working_days: WeekDay[]
}

export interface UpdateWorkingDayPlanData {
  plan_name?: string
  working_days?: WeekDay[]
}

// Leave Management
export interface LeaveType {
  id: string
  organization_id: string
  name: string
  max_days_per_year: number
  max_days_per_month?: number | null
  carry_forward_allowed: boolean
  max_carry_forward_days?: number | null
  is_encashable?: boolean
  probation_eligible?: boolean
  probation_months_required?: number
  requires_approval: boolean
  is_active: boolean
  // Short Leave fields
  is_short_leave: boolean
  max_hours_per_leave?: number | null
  max_leaves_per_month?: number | null
  created_at: string
  updated_at: string
}

export interface LeaveRequest {
  id: string
  user_id: string
  leave_type_id: string
  start_date: string // date
  end_date: string // date
  total_days: number
  reason: string
  status: LeaveRequestStatus
  approved_by: string | null
  approved_at: string | null
  rejection_reason: string | null
  // Short Leave fields
  is_short_leave: boolean
  sl_date: string | null
  sl_start_time: string | null // HH:MM format
  sl_hours: number | null
  created_at: string
  updated_at: string
  // Joined data
  leave_type?: LeaveType
  user?: { id: string; name: string; email: string; profileimage: string; department?: string; designation?: string }
  approver?: { id: string; name: string; email: string; role: string; profileimage:string }
  
  
}

export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface LeaveBalance {
  id: string
  user_id: string
  leave_type_id: string
  year: number
  allocated_days: number
  used_days: number
  carried_forward_days: number
  available_days: number // Computed
  updated_at: string
  // Joined data
  leave_type?: LeaveType
}

export interface LeaveCalendarDay {
  date: string
  leave_requests: LeaveRequest[]
  is_holiday?: boolean
  holiday_name?: string
}

export interface Holiday {
  id: string
  organization_id: string
  name: string
  date: string // date
  description: string | null
  is_recurring: boolean
  created_by: string
  created_at: string
  updated_at: string
  // Joined data
  created_by_user?: { id: string; name: string; email: string }
}

export interface CreateHolidayData {
  name: string
  date: string
  description?: string
  is_recurring?: boolean
}

// Performance Management
export interface KPITemplate {
  id: string
  organization_id: string
  name: string
  description: string | null
  category: string | null
  target_value: number | null
  unit: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface EmployeeKPI {
  id: string
  user_id: string
  kpi_template_id: string
  period: string
  target_value: number
  actual_value: number | null
  achievement_percentage: number // Computed
  status: KPIStatus
  notes: string | null
  evaluated_by: string
  evaluated_at: string
  created_at: string
  updated_at: string
  // Joined data
  kpi_template?: KPITemplate
  evaluator?: { id: string; name: string }
}

export type KPIStatus = 'on_track' | 'at_risk' | 'below_target'

// HRMS Task Management
export type HrmsTaskStatus = 'pending' | 'in_progress' | 'completed' | 'overdue' | 'cancelled'
export type HrmsTaskPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface HrmsTask {
  id: string
  organization_id: string
  title: string
  description: string | null
  assigned_to: string
  assigned_by: string
  status: HrmsTaskStatus
  priority: HrmsTaskPriority
  due_date: string
  completed_at: string | null
  completed_by: string | null
  last_updated_at: string | null
  last_updated_by: string | null
  update_reminder_hours: number
  performance_impacted: boolean
  notes: string | null
  status_update_note: string | null
  attachments?: { file_url: string; file_name: string; file_type: string }[]
  created_at: string
  updated_at: string
  // Joined data
  assigned_to_user?: { id: string; name: string; email: string; role: string; department?: string | null; designation?: string | null }
  assigned_by_user?: { id: string; name: string; email: string; role: string; department?: string | null; designation?: string | null }
  completed_by_user?: { id: string; name: string; email: string; role: string; department?: string | null; designation?: string | null } | null
  last_updated_by_user?: { id: string; name: string; email: string; role: string; department?: string | null; designation?: string | null } | null
}

export interface CreateHrmsTaskData {
  title: string
  description?: string
  assigned_to: string
  organization_id?: string
  priority?: HrmsTaskPriority
  due_date: string
  update_reminder_hours?: number
  notes?: string
  attachments?: { file_url: string; file_name: string; file_type: string }[]
}

export interface UpdateHrmsTaskData {
  title?: string
  description?: string
  status?: HrmsTaskStatus
  priority?: HrmsTaskPriority
  due_date?: string
  notes?: string
  status_update_note?: string | null
}

export interface Appraisal {
  id: string
  user_id: string
  appraisal_period: string
  start_date: string // date
  end_date: string // date
  status: AppraisalStatus
  overall_rating: number | null
  reviewer_id: string
  reviewed_at: string | null
  employee_comments: string | null
  manager_comments: string | null
  created_at: string
  updated_at: string
  
  // SNAPSHOT METRICS
  performance_score?: number
  attendance_score?: number
  culture_score?: number
  
  // AI EVALUATION
  ai_overall_score?: number
  ai_suggested_increment_min?: number
  ai_suggested_increment_max?: number
  ai_strengths?: string[]
  ai_weaknesses?: string[]
  
  // HR DECISIONS
  hr_rating?: number | null
  hr_increment_percentage?: number
  hr_bonus_amount?: number
  hr_promotion_toggle?: boolean
  hr_remarks?: string | null
  
  // SALARY CHANGE
  salary_before?: number
  salary_after?: number
  
  // APPROVAL
  is_final_approved?: boolean
  approved_by?: string | null
  approved_at?: string | null

  // Joined data
  user?: { 
    id: string; 
    name: string; 
    email: string;
    department?: string;
    designation?: string;
    salary?: number;
    profile_image?: string | null;
  }
  reviewer?: { id: string; name: string; email: string }
  feedbacks?: AppraisalFeedback[]
}

export interface AppraisalMetrics {
  employee_id: string;
  task_completion_rate: number;
  on_time_delivery_rate: number;
  kpi_score: number;
  attendance_percentage: number;
  late_logins: number;
  leave_count: number;
  peer_feedback_avg: number;
}

export interface PeerRating {
  id: string
  user_id: string
  rater_id: string
  rating: number
  comments: string | null
  period: string
  created_at: string
  updated_at: string
  // Joined data
  rater?: { id: string; name: string }
}


export type AppraisalStatus = 'draft' | 'in_progress' | 'completed' | 'cancelled'

export interface AppraisalFeedback {
  id: string
  appraisal_id: string
  feedback_type: AppraisalFeedbackType
  title: string
  description: string
  added_by: string
  created_at: string
  // Joined data
  added_by_user?: { id: string; name: string }
}

export type AppraisalFeedbackType = 'strength' | 'improvement_area' | 'goal'

// Document Management
export interface HRMSDocument {
  id: string
  user_id: string
  document_type: DocumentType
  title: string
  file_path: string | null // Optional if file_data is used
  file_name: string
  file_size: number
  mime_type: string
  file_data: string | null // Base64 encoded file data
  uploaded_by: string
  is_confidential: boolean
  expiry_date: string | null // date
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  // Joined data
  uploaded_by_user?: { id: string; name: string }
  user?: { id: string; name: string; email?: string } | null
}

export type DocumentType =
  | 'offer_letter'
  | 'id_proof'
  | 'address_proof'
  | 'experience_certificate'
  | 'salary_slip'
  | 'policy'
  | 'other'

// Onboarding/Offboarding
export interface ChecklistItem {
  id: string
  title: string
  description: string
  required: boolean
  assignee_role?: string
}

export interface OnboardingChecklist {
  id: string
  organization_id: string
  name: string
  is_default: boolean
  items: ChecklistItem[]
  created_at: string
  updated_at: string
}

export interface OnboardingUserInfo {
  id: string
  employee_id?: string | null
  name: string
  email: string
  phone?: string | null
  department?: string | null
  designation?: string | null
  role?: string | null
  profile_type?: ProfileType | null
  date_of_joining?: string | null
  resume_path?: string | null
  source?: OnboardingSource | null
}

export interface OnboardingAssignedHr {
  id: string
  name: string
  email: string
}

export interface EmployeeOnboarding {
  id: string
  user_id: string
  checklist_template_id: string
  status: OnboardingStatus
  started_at: string
  completed_at: string | null
  assigned_hr_id: string
  progress: Record<string, { completed: boolean; completed_at?: string | null; completed_by?: string | null }>
  created_at: string
  updated_at: string
  // Joined data
  checklist_template?: OnboardingChecklist
  user?: OnboardingUserInfo
  assigned_hr?: OnboardingAssignedHr
}

export interface OffboardingChecklist {
  id: string
  organization_id: string
  name: string
  is_default: boolean
  items: ChecklistItem[]
  created_at: string
  updated_at: string
}

export interface EmployeeOffboarding {
  id: string
  user_id: string
  checklist_template_id: string
  exit_date: string // date
  exit_reason: string
  status: OnboardingStatus
  started_at: string
  completed_at: string | null
  assigned_hr_id: string
  progress: Record<string, { completed: boolean; completed_at?: string | null; completed_by?: string | null }>
  created_at: string
  updated_at: string
  // Joined data
  checklist_template?: OffboardingChecklist
  user?: { id: string; name: string; email: string }
  assigned_hr?: { id: string; name: string; email: string } | null
}

export type OnboardingStatus = 'pending' | 'in_progress' | 'completed' | 'rejected'

export type OnboardingSource = 'walk-in' | 'referral' | 'portal'

export type ProfileType = string

export interface CreateOnboardingData {
  employee_id?: string
  name: string
  email: string
  phone?: string
  resume?: File
  department: string
  employment_type: EmploymentType
  salary?: number
  hr_manager_id: string
  reporting_manager_id?: string
  date_of_joining: string
  date_of_birth?: string
  address?: string
  aadhaar?: string
  pan?: string
  bank_account?: string
  bank_ifsc?: string
  emergency_contact_name?: string
  emergency_contact_phone?: string
  emergency_contact_relation?: string
  source?: OnboardingSource
  role?: 'agent' | 'manager' | 'other'
  profile_type?: ProfileType
  is_probation?: boolean
}

export interface OnboardingDashboardStats {
  total: number
  pending: number
  in_progress: number
  completed: number
  rejected: number
}

export interface OnboardingListItem extends EmployeeOnboarding {
  employee_id?: string
  employee_name?: string
  employee_email?: string
  employee_phone?: string
  department?: string
  designation?: string
  date_of_joining?: string
}

export interface OffboardingListItem extends EmployeeOffboarding {
  user?: {
    id: string
    name: string
    email: string
    department?: string | null
    designation?: string | null
    organization_id?: string | null
  }
  assigned_hr?: {
    id: string
    name: string
    email: string
  } | null
}

// Payroll Integration
export interface PayrollConfig {
  id: string
  organization_id: string
  payroll_provider: string
  api_endpoint: string
  api_key: string
  api_secret: string
  sync_enabled: boolean
  last_sync_at: string | null
  sync_frequency: PayrollSyncFrequency
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type PayrollSyncFrequency = 'daily' | 'weekly' | 'monthly'
export type PayrollSyncType = 'salary' | 'incentive' | 'attendance' | 'full'
export type PayrollSyncStatus = 'success' | 'failed' | 'partial'

export interface PayrollSyncLog {
  id: string
  organization_id: string
  sync_type: PayrollSyncType
  status: PayrollSyncStatus
  records_processed: number
  records_synced: number
  error_message: string | null
  sync_started_at: string
  sync_completed_at: string | null
  created_at: string
}

export interface EmployeePayroll {
  id: string
  user_id: string
  month: number
  year: number
  
  // Attendance Summary
  present_days: number
  absent_days: number
  half_days: number
  paid_leaves: number
  total_work_hours: number
  overtime_hours: number
  late_penalty_hours: number
  late_days: number
  
  // Calculation Breakdown
  base_pay: number
  overtime_pay: number
  allowances_total: number
  allowances_breakdown: SalaryComponent[]
  gross_salary: number
  
  late_penalty_deduction: number
  absent_deduction: number
  statutory_deductions_total: number
  other_deductions_total: number
  deductions_breakdown: SalaryComponent[]
  
  net_salary: number
  
  status: PayrollStatus
  
  generated_at: string
  admin_approved_at: string | null
  admin_approved_by: string | null
  org_approved_at: string | null
  org_approved_by: string | null
  paid_at: string | null
  payment_reference: string | null
  
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  
  // Joined data
  user?: {
    id: string
    name: string
    email: string
    employee_id?: string | null
    department?: string | null
    designation?: string | null
    bank_account_number?: string | null
    bank_ifsc?: string | null
  }
}

export type PayrollStatus = 'draft' | 'generated' | 'admin_approved' | 'org_approved' | 'paid'

export type SalaryComponentType = 'fixed' | 'percentage'

export interface SalaryComponent {
  name: string
  amount: number
  type: SalaryComponentType
}

export interface EmployeeSalaryStructure {
  user_id: string
  base_salary: number
  per_day_salary: number
  per_hour_salary: number
  overtime_rate: number
  deduction_per_late: number
  late_count?: number
  allowances: SalaryComponent[]
  deductions: SalaryComponent[]
  pf_enabled: boolean
  pf_amount: number
  esi_enabled: boolean
  esi_amount: number
  created_at: string
  updated_at: string
}

// Biometric Integration
export interface BiometricDevice {
  id: string
  organization_id: string
  device_name: string
  device_id: string
  device_type: string
  api_endpoint: string | null
  api_key: string | null
  username?: string | null
  password?: string | null
  location: string
  is_active: boolean
  last_sync_at: string | null
  sync_frequency: BiometricSyncFrequency
  created_at: string
  updated_at: string
}

export type BiometricSyncFrequency = 'realtime' | 'hourly' | 'daily'
export type BiometricSyncType = 'attendance' | 'users' | 'full'
export type BiometricSyncStatus = 'success' | 'failed' | 'partial'

export interface BiometricSyncLog {
  id: string
  device_id: string
  sync_type: BiometricSyncType
  status: BiometricSyncStatus
  records_processed: number
  error_message: string | null
  sync_started_at: string
  sync_completed_at: string | null
  created_at: string
}

// Form Data Types
export interface EmployeeFormData extends Partial<EmployeeProfile> {
  name: string
  email: string
  phone?: string
  documents?: File[]
}

export interface LeaveRequestFormData {
  leave_type_id: string
  start_date: string
  end_date: string
  reason: string
  // Short Leave fields (optional, only used when is_short_leave)
  sl_date?: string
  sl_start_time?: string // HH:MM format
}

export interface KPIAssignmentData {
  kpi_template_id: string
  period: string
  target_value: number
}

export interface AppraisalFormData {
  appraisal_period: string
  start_date: string
  end_date: string
  reviewer_id: string
}

export interface PayrollConfigFormData {
  payroll_provider: string
  api_endpoint: string
  api_key: string
  api_secret: string
  sync_frequency: PayrollSyncFrequency
  sync_enabled: boolean
  metadata?: Record<string, unknown>
}

export interface BiometricDeviceFormData {
  device_name: string
  device_id: string
  device_type: string
  api_endpoint?: string
  api_key?: string
  username?: string
  password?: string
  location?: string
  sync_frequency: BiometricSyncFrequency
  is_active: boolean
}

// Notices & Announcements
export type NoticePriority = 'low' | 'medium' | 'high'
export type NoticeType = 'notice' | 'birthday'

export interface Notice {
  id: string
  organization_id: string
  author_id: string
  title: string
  content: string
  priority: NoticePriority
  notice_type: NoticeType
  celebrant_name: string | null
  image_url: string | null
  is_active: boolean
  expires_at: string | null
  created_at: string
  updated_at: string
  // Joined data
  author?: { id: string; name: string; email: string; role: string }
}

export interface CreateNoticeData {
  title: string
  content: string
  priority?: NoticePriority
  notice_type?: NoticeType
  celebrant_name?: string | null
  image_url?: string | null
  expires_at?: string | null
  is_active?: boolean
}
