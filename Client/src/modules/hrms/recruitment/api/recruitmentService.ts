import { API_BASE_URL, getAuthHeaders, readStoredSessionRaw } from '@core/http/api'

export interface JobApplication {
  message: string | null
  form_data: boolean
  resume_url: string | null
  subject: string | null
  id: string
  organization_id: string
  candidate_name: string
  candidate_email: string
  candidate_phone: string | null
  candidate_resume_url: string | null
  position_applied: string | null
  source: string
  web_page: string | null
  assigned_hr_id: string | null
  status: JobApplicationStatus
  rejection_reason: string | null
  notes: string | null
  created_at: string
  updated_at: string
  shortlisted_at: string | null
  assigned_hr?: { id: string; name: string; email: string; phone?: string | null } | null
  recruitment?: { id: string; status: string; current_stage_id: string | null; date_of_joining: string | null }[] | null
}

export type JobApplicationStatus = 'new' | 'telephonic' | 'screening' | 'shortlisted' | 'rejected' | 'on_hold'

export interface JobApplicationDashboardStats {
  total: number
  new: number
  telephonic: number
  screening: number
  shortlisted: number
  rejected: number
  on_hold: number
}

export interface RecruitmentApplication {
  id: string
  job_application_id: string
  organization_id: string
  assigned_hr_id: string | null
  current_stage_id: string | null
  status: RecruitmentStatus
  date_of_joining: string | null
  rejection_reason: string | null
  notes: string | null
  created_at: string
  updated_at: string
  completed_at: string | null
  job_application?: {
    id: string
    candidate_name: string
    candidate_email: string
    candidate_phone: string | null
    position_applied: string | null
    source: string
    candidate_resume_url: string | null
    status: string
    created_at: string
  } | null
  assigned_hr?: { id: string; name: string; email: string } | null
  current_stage?: { id: string; stage_name: string; stage_order: number; is_mandatory: boolean } | null
  stage_progress?: StageProgress[] | null
}

export type RecruitmentStatus = 'in_progress' | 'completed' | 'offer_accepted' | 'onboarded' | 'rejected'

export interface StageProgress {
  id: string
  stage_id: string
  status: string
  notes: string | null
  completed_at: string | null
  completed_by: string | null
  stage?: { id: string; stage_name: string; stage_order: number; is_mandatory: boolean } | null
}

export interface RecruitmentDashboardStats {
  total: number
  in_progress: number
  completed: number
  offer_accepted: number
  onboarded: number
  rejected: number
}

export interface RecruitmentStageConfig {
  id: string
  organization_id: string
  stage_name: string
  stage_order: number
  is_mandatory: boolean
  is_active: boolean
  created_at: string
}

export interface CreateJobApplicationPayload {
  candidate_name: string
  candidate_email: string
  candidate_phone?: string | null
  candidate_resume_url?: string | null
  position_applied?: string | null
  source?: string
  notes?: string | null
  assigned_hr_id?: string | null
}

// ─── Job Application API ────────────────────────────────

export async function createJobApplication(payload: CreateJobApplicationPayload): Promise<JobApplication> {
  const response = await fetch(`${API_BASE_URL}/api/job-applications/create`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to create application')
  }
  const result = await response.json()
  return result.data
}

export async function uploadResumeFile(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('resume', file)

  const authHeaders = getAuthHeaders()
  // Remove Content-Type so browser sets multipart boundary automatically
  delete (authHeaders as Record<string, string>)['Content-Type']

  const response = await fetch(`${API_BASE_URL}/api/job-applications/upload-resume-file`, {
    method: 'POST',
    headers: authHeaders,
    body: formData,
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to upload resume')
  }
  const result = await response.json()
  return result.url
}

export interface BulkUploadResult {
  created?: { id: string; name: string; email: string }[];
  skipped?: { name: string; email: string; reason: string }[];
  failed?: { filename: string; error: string }[];
}

export async function uploadBulkResumes(files: File[]): Promise<BulkUploadResult> {
  const formData = new FormData()
  files.forEach((file) => formData.append('resumes', file))

  // Get auth headers and delete content-type for multipart boundary
  const authHeaders = getAuthHeaders()
  delete (authHeaders as Record<string, string>)['Content-Type']

  const response = await fetch(`${API_BASE_URL}/api/job-applications/upload-resumes`, {
    method: 'POST',
    headers: authHeaders,
    body: formData,
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to upload resumes')
  }

  return await response.json()
}

export async function fetchJobApplications(filters?: { status?: string; assigned_hr_id?: string }): Promise<JobApplication[]> {
  const params = new URLSearchParams()
  if (filters?.status) params.append('status', filters.status)
  if (filters?.assigned_hr_id) params.append('assigned_hr_id', filters.assigned_hr_id)

  const response = await fetch(`${API_BASE_URL}/api/job-applications/list?${params.toString()}`, {
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to fetch job applications')
  const result = await response.json()
  return result.data || []
}

export async function fetchJobApplicationById(id: string): Promise<JobApplication> {
  const response = await fetch(`${API_BASE_URL}/api/job-applications/${id}`, {
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to fetch job application')
  const result = await response.json()
  return result.data
}

export async function fetchJobApplicationStats(): Promise<JobApplicationDashboardStats> {
  const response = await fetch(`${API_BASE_URL}/api/job-applications/dashboard-stats`, {
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to fetch stats')
  const result = await response.json()
  return result.data
}

export async function updateJobApplicationStatus(id: string, status: JobApplicationStatus, reason?: string): Promise<JobApplication> {
  const response = await fetch(`${API_BASE_URL}/api/job-applications/${id}/status`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status, reason }),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to update status')
  }
  const result = await response.json()
  return result.data
}

export async function reassignJobApplication(id: string, hrId: string): Promise<JobApplication> {
  const response = await fetch(`${API_BASE_URL}/api/job-applications/${id}/reassign`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ hr_id: hrId }),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to reassign')
  }
  const result = await response.json()
  return result.data
}

export interface JobApplicationUpdatePayload {
  candidate_name?: string
  candidate_email?: string
  candidate_phone?: string | null
  position_applied?: string | null
  source?: string
  notes?: string | null
}

export async function updateJobApplication(id: string, updates: JobApplicationUpdatePayload): Promise<JobApplication> {
  const response = await fetch(`${API_BASE_URL}/api/job-applications/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(updates),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to update application')
  }
  const result = await response.json()
  return result.data
}

export async function seedDefaultStages(): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/job-applications/seed-stages`, {
    method: 'POST',
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to seed stages')
}

export interface ResumeUploadResult {
  success: boolean
  summary: { total: number; created: number; skipped: number; failed: number }
  created: Array<{ id: string; name: string; email: string; phone: string | null; assigned_hr: string | null }>
  skipped: Array<{ name: string; email: string; reason: string }>
  failed: Array<{ filename: string; error: string }>
}

export async function uploadResumesForApplications(
  files: File[],
  positionApplied?: string
): Promise<ResumeUploadResult> {
  const formData = new FormData()
  files.forEach(file => formData.append('resumes', file))
  if (positionApplied) formData.append('position_applied', positionApplied)

  // Build auth headers without Content-Type (browser sets it automatically for FormData)
  const savedSession = readStoredSessionRaw()
  const headers: Record<string, string> = {}
  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession)
      if (parsed.token) headers['Authorization'] = `Bearer ${parsed.token}`
      if (parsed.user_id || parsed.id) headers['X-User-Id'] = parsed.user_id || parsed.id
      if (parsed.role) headers['X-User-Role'] = parsed.role
      if (parsed.organization_id) headers['X-Organization-Id'] = parsed.organization_id
    } catch { /* ignore */ }
  }

  const response = await fetch(`${API_BASE_URL}/api/job-applications/upload-resumes`, {
    method: 'POST',
    headers,
    body: formData,
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to process resumes')
  }

  return response.json()
}

// ─── Recruitment API ────────────────────────────────

export async function fetchRecruitmentApplications(filters?: { status?: string; assigned_hr_id?: string }): Promise<RecruitmentApplication[]> {
  const params = new URLSearchParams()
  if (filters?.status) params.append('status', filters.status)
  if (filters?.assigned_hr_id) params.append('assigned_hr_id', filters.assigned_hr_id)

  const response = await fetch(`${API_BASE_URL}/api/recruitment/list?${params.toString()}`, {
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to fetch recruitment applications')
  const result = await response.json()
  return result.data || []
}

export async function fetchRecruitmentById(id: string): Promise<RecruitmentApplication> {
  const response = await fetch(`${API_BASE_URL}/api/recruitment/${id}`, {
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to fetch recruitment application')
  const result = await response.json()
  return result.data
}

export async function fetchRecruitmentStats(): Promise<RecruitmentDashboardStats> {
  const response = await fetch(`${API_BASE_URL}/api/recruitment/dashboard-stats`, {
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to fetch stats')
  const result = await response.json()
  return result.data
}

export async function updateRecruitmentStage(
  recruitmentId: string,
  stageId: string,
  status: 'completed' | 'skipped',
  notes?: string,
  dateOfJoining?: string,
  feedback?: Record<string, unknown>
): Promise<RecruitmentApplication> {
  const response = await fetch(`${API_BASE_URL}/api/recruitment/${recruitmentId}/stage`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ stage_id: stageId, status, notes, date_of_joining: dateOfJoining, feedback }),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to update stage')
  }
  const result = await response.json()
  return result.data
}

export async function rejectRecruitment(id: string, reason?: string): Promise<RecruitmentApplication> {
  const response = await fetch(`${API_BASE_URL}/api/recruitment/${id}/reject`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ reason }),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to reject')
  }
  const result = await response.json()
  return result.data
}

export async function reassignRecruitment(id: string, hrId: string): Promise<RecruitmentApplication> {
  const response = await fetch(`${API_BASE_URL}/api/recruitment/${id}/reassign`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ hr_id: hrId }),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || 'Failed to reassign')
  }
  const result = await response.json()
  return result.data
}

export async function fetchStageConfigs(organizationId: string): Promise<RecruitmentStageConfig[]> {
  const response = await fetch(`${API_BASE_URL}/api/recruitment/stages/${organizationId}`, {
    headers: getAuthHeaders(),
  })
  if (!response.ok) throw new Error('Failed to fetch stage configs')
  const result = await response.json()
  return result.data || []
}
