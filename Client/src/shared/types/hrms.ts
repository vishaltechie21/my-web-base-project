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

// Employee Profile Extensions
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern'
export type EmploymentStatus = 'active' | 'on_leave' | 'terminated' | 'resigned'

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

// Document Management
export type DocumentType =
  | 'offer_letter'
  | 'id_proof'
  | 'address_proof'
  | 'experience_certificate'
  | 'salary_slip'
  | 'policy'
  | 'other'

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
