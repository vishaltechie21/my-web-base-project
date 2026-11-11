import type { Json } from '@shared/types/db/json'
import type {
  CrmRole,
  CrmUserStatus,
  EmploymentStatus,
  EmploymentType,
  OnboardingStatus,
} from '@shared/types/db/enums'

export type UserRow = {
  aadhaar_number: string | null
  address: string | null
  agent_type: string | null
  auth_provider: string | null
  bank_account_number: string | null
  bank_ifsc: string | null
  biometric_id: string | null
  callerdesk_extension: string | null
  callerdesk_member_id: number | null
  callerdesk_token: string | null
  city: string | null
  created_at: string
  current_call_id: string | null
  date_of_birth: string | null
  date_of_joining: string | null
  deduction_per_late: number | null
  department: string | null
  designation: string | null
  device_type: string | null
  email: string
  email_verified: boolean | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  emergency_contact_relation: string | null
  employee_id: string | null
  employment_status: EmploymentStatus | null
  employment_type: EmploymentType | null
  esi_amount: number | null
  esi_enabled: boolean | null
  expo_push_token: string | null
  expo_token_active: boolean | null
  expo_token_updated_at: string | null
  fcm_token: string | null
  features: string[] | null
  form_type: string | null
  google_id: string | null
  hr_manager_id: string | null
  id: string
  is_approved: boolean | null
  is_available_for_calls: boolean | null
  last_attendance_sync: string | null
  last_login: string | null
  last_logout: string | null
  last_seen: string | null
  last_token_refresh: string | null
  lead_statuses: string[] | null
  name: string
  onboarding_status: OnboardingStatus | null
  organization_id: string | null
  organization_token: string | null
  overtime_rate: number | null
  pan_number: string | null
  parent_id: string | null
  password_hash: string | null
  per_day_salary: number | null
  per_hour_salary: number | null
  permissions: string[] | null
  pf_amount: number | null
  pf_enabled: boolean | null
  phone: string | null
  picture: string | null
  pincode: string | null
  preferences: Json | null
  profile_image: string | null
  profile_type: string | null
  reporting_manager_id: string | null
  resume_path: string | null
  role: CrmRole
  salary: number | null
  salary_allowances: Json | null
  salary_deductions: Json | null
  shift_id: string | null
  source: string | null
  state: string | null
  status: CrmUserStatus
  tata_extension: string | null
  temp_password: string | null
  token_active: boolean | null
  updated_at: string
  user_agent: string | null
  working_day_plan_id: string | null
}

export type UserInsert = {
  aadhaar_number?: string | null
  address?: string | null
  agent_type?: string | null
  auth_provider?: string | null
  bank_account_number?: string | null
  bank_ifsc?: string | null
  biometric_id?: string | null
  callerdesk_extension?: string | null
  callerdesk_member_id?: number | null
  callerdesk_token?: string | null
  city?: string | null
  created_at?: string
  current_call_id?: string | null
  date_of_birth?: string | null
  date_of_joining?: string | null
  deduction_per_late?: number | null
  department?: string | null
  designation?: string | null
  device_type?: string | null
  email: string
  email_verified?: boolean | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relation?: string | null
  employee_id?: string | null
  employment_status?: EmploymentStatus | null
  employment_type?: EmploymentType | null
  esi_amount?: number | null
  esi_enabled?: boolean | null
  expo_push_token?: string | null
  expo_token_active?: boolean | null
  expo_token_updated_at?: string | null
  fcm_token?: string | null
  features?: string[] | null
  form_type?: string | null
  google_id?: string | null
  hr_manager_id?: string | null
  id?: string
  is_approved?: boolean | null
  is_available_for_calls?: boolean | null
  last_attendance_sync?: string | null
  last_login?: string | null
  last_logout?: string | null
  last_seen?: string | null
  last_token_refresh?: string | null
  lead_statuses?: string[] | null
  name: string
  onboarding_status?: OnboardingStatus | null
  organization_id?: string | null
  organization_token?: string | null
  overtime_rate?: number | null
  pan_number?: string | null
  parent_id?: string | null
  password_hash?: string | null
  per_day_salary?: number | null
  per_hour_salary?: number | null
  permissions?: string[] | null
  pf_amount?: number | null
  pf_enabled?: boolean | null
  phone?: string | null
  picture?: string | null
  pincode?: string | null
  preferences?: Json | null
  profile_image?: string | null
  profile_type?: string | null
  reporting_manager_id?: string | null
  resume_path?: string | null
  role?: CrmRole
  salary?: number | null
  salary_allowances?: Json | null
  salary_deductions?: Json | null
  shift_id?: string | null
  source?: string | null
  state?: string | null
  status?: CrmUserStatus
  tata_extension?: string | null
  temp_password?: string | null
  token_active?: boolean | null
  updated_at?: string
  user_agent?: string | null
  working_day_plan_id?: string | null
}

export type UserUpdate = {
  aadhaar_number?: string | null
  address?: string | null
  agent_type?: string | null
  auth_provider?: string | null
  bank_account_number?: string | null
  bank_ifsc?: string | null
  biometric_id?: string | null
  callerdesk_extension?: string | null
  callerdesk_member_id?: number | null
  callerdesk_token?: string | null
  city?: string | null
  created_at?: string
  current_call_id?: string | null
  date_of_birth?: string | null
  date_of_joining?: string | null
  deduction_per_late?: number | null
  department?: string | null
  designation?: string | null
  device_type?: string | null
  email?: string
  email_verified?: boolean | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relation?: string | null
  employee_id?: string | null
  employment_status?: EmploymentStatus | null
  employment_type?: EmploymentType | null
  esi_amount?: number | null
  esi_enabled?: boolean | null
  expo_push_token?: string | null
  expo_token_active?: boolean | null
  expo_token_updated_at?: string | null
  fcm_token?: string | null
  features?: string[] | null
  form_type?: string | null
  google_id?: string | null
  hr_manager_id?: string | null
  id?: string
  is_approved?: boolean | null
  is_available_for_calls?: boolean | null
  last_attendance_sync?: string | null
  last_login?: string | null
  last_logout?: string | null
  last_seen?: string | null
  last_token_refresh?: string | null
  lead_statuses?: string[] | null
  name?: string
  onboarding_status?: OnboardingStatus | null
  organization_id?: string | null
  organization_token?: string | null
  overtime_rate?: number | null
  pan_number?: string | null
  parent_id?: string | null
  password_hash?: string | null
  per_day_salary?: number | null
  per_hour_salary?: number | null
  permissions?: string[] | null
  pf_amount?: number | null
  pf_enabled?: boolean | null
  phone?: string | null
  picture?: string | null
  pincode?: string | null
  preferences?: Json | null
  profile_image?: string | null
  profile_type?: string | null
  reporting_manager_id?: string | null
  resume_path?: string | null
  role?: CrmRole
  salary?: number | null
  salary_allowances?: Json | null
  salary_deductions?: Json | null
  shift_id?: string | null
  source?: string | null
  state?: string | null
  status?: CrmUserStatus
  tata_extension?: string | null
  temp_password?: string | null
  token_active?: boolean | null
  updated_at?: string
  user_agent?: string | null
  working_day_plan_id?: string | null
}
