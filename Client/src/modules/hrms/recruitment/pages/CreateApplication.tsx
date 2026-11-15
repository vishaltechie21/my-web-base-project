import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import {
  createJobApplication,
  uploadResumeFile,
  type CreateJobApplicationPayload,
} from '@hrms/recruitment/api/recruitmentService'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { HrManagementService, type HrUser } from '@shared/api/hrManagementService'
import Loader from '@shared/components/Loader'
import { PageHeader } from '@shared/components/ui/PageHeader'
import Swal from 'sweetalert2'

const ACCEPTED_EXTENSIONS = '.pdf,.doc,.docx'
const ACCEPTED_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

const SOURCE_OPTIONS = [
  'Manual Entry',
  'Career Page',
  'LinkedIn',
  'Indeed',
  'Naukri',
  'Referral',
  'Walk-in',
  'Job Fair',
  'Other',
]

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function CreateApplication() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const bulkInputRef = useRef<HTMLInputElement>(null)

  const [mode, setMode] = useState<'manual' | 'bulk'>('manual')

  const [form, setForm] = useState({
    candidate_name: '',
    candidate_email: '',
    candidate_phone: '',
    position_applied: '',
    source: 'Manual Entry',
    notes: '',
    assigned_hr_id: '',
  })

  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [bulkFiles, setBulkFiles] = useState<File[]>([])
  const [bulkPosition, setBulkPosition] = useState('')
  interface BulkUploadResult {
    created?: { id: string; name: string; email: string }[];
    skipped?: { name: string; email: string; reason: string }[];
    failed?: { filename: string; error: string }[];
  }
  const [bulkResult, setBulkResult] = useState<BulkUploadResult | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [hrUsers, setHrUsers] = useState<HrUser[]>([])

  useEffect(() => {
    if (profile && (profile.role === 'organization' || profile.role === 'administrator')) {
      HrManagementService.getHrUsers()
        .then(setHrUsers)
        .catch(() => {})
    }
  }, [profile])

  const updateField = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!ACCEPTED_TYPES.includes(file.type)) {
      Swal.fire('Invalid File', 'Only PDF, DOC, and DOCX files are accepted.', 'warning')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      Swal.fire('File Too Large', 'Maximum file size is 10MB.', 'warning')
      return
    }
    setResumeFile(file)
  }

  const handleBulkFilesChange = (files: FileList | null) => {
    if (!files) return
    const newFiles = Array.from(files)
    const invalid = newFiles.find(f => !ACCEPTED_TYPES.includes(f.type) || f.size > 10 * 1024 * 1024)
    if (invalid) {
      Swal.fire('Invalid Files', 'All files must be PDF/DOC/DOCX and ≤10 MB.', 'warning')
      return
    }
    setBulkFiles(prev => {
      const existing = new Set(prev.map(f => f.name + f.size))
      const unique = newFiles.filter(f => !existing.has(f.name + f.size))
      const merged = [...prev, ...unique]
      if (merged.length > 10) {
        Swal.fire('Limit Exceeded', 'Maximum 10 files per batch.', 'warning')
        return prev
      }
      return merged
    })
  }

  const removeBulkFile = (index: number) => {
    setBulkFiles(prev => prev.filter((_, i) => i !== index))
  }

  const handleBulkUpload = async () => {
    if (bulkFiles.length === 0) {
      Swal.fire('No Files', 'Select at least one resume to upload.', 'info')
      return
    }
    setUploading(true)
    setBulkResult(null)
    try {
      // Append position_applied to form data inside the service
      const formData = new FormData()
      bulkFiles.forEach(file => formData.append('resumes', file))
      if (bulkPosition.trim()) formData.append('position_applied', bulkPosition.trim())

      const authHeaders = getAuthHeaders()
      delete (authHeaders as Record<string, string>)['Content-Type']

      const response = await fetch(`${API_BASE_URL}/api/job-applications/upload-resumes`, {
        method: 'POST',
        headers: authHeaders,
        body: formData,
      })
      if (!response.ok) {
        const errData = await response.json()
        throw new Error(errData.error || 'Failed to upload resumes')
      }
      const result = await response.json()
      setBulkResult(result)
      await Swal.fire({
        icon: 'success',
        title: 'Bulk Upload Completed',
        text: `Created: ${result.created?.length || 0}, Skipped: ${result.skipped?.length || 0}, Failed: ${result.failed?.length || 0}`,
        timer: 2500,
        showConfirmButton: false,
      })
    } catch (err: unknown) {
      const e = err as Error
      Swal.fire('Error', e.message || 'Bulk upload failed', 'error')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.candidate_name.trim() || !form.candidate_email.trim()) {
      Swal.fire('Validation Error', 'Candidate name and email are required.', 'warning')
      return
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(form.candidate_email.trim())) {
      Swal.fire('Validation Error', 'Please enter a valid email address.', 'warning')
      return
    }
    setSubmitting(true)
    try {
      let resumeUrl: string | null = null
      if (resumeFile) {
        setUploading(true)
        try {
          resumeUrl = await uploadResumeFile(resumeFile)
        } catch (err: unknown) {
          console.error('Resume upload failed:', (err as Error).message)
        } finally {
          setUploading(false)
        }
      }
      const payload: CreateJobApplicationPayload = {
        candidate_name: form.candidate_name.trim(),
        candidate_email: form.candidate_email.trim(),
        candidate_phone: form.candidate_phone.trim() || null,
        candidate_resume_url: resumeUrl,
        position_applied: form.position_applied.trim() || null,
        source: form.source || 'Manual Entry',
        notes: form.notes.trim() || null,
        assigned_hr_id: form.assigned_hr_id || null,
      }
      const created = await createJobApplication(payload)
      await Swal.fire({
        icon: 'success',
        title: 'Application Created!',
        text: `Recruitment for "${created.candidate_name}" has been created successfully.`,
        timer: 2500,
        showConfirmButton: false,
      })
      navigate(`/hrms/job-applications/${created.id}`)
    } catch (err: unknown) {
      Swal.fire('Error', (err as Error).message || 'Failed to create application', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  if (!profile) return <Loader />

  if (!['organization', 'hr', 'administrator'].includes(profile.role)) {
    return (
      <div className="w-full max-w-7xl mx-auto p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You don't have permission to create applications.</p>
        </div>
      </div>
    )
  }

  const isFormValid = form.candidate_name.trim() && form.candidate_email.trim()
  const canAssignHr = profile.role === 'organization' || profile.role === 'administrator'

  return (
    <div className="w-full max-w-7xl mx-auto pb-6 pt-2">
      {/* Header */}
      <PageHeader
        title="Create Application"
        subtitle="Add a new candidate to recruitment"
        icon="fa-solid fa-user-plus"
        breadcrumbs={[
          { label: 'Recruitment', href: '/hrms/recruitment' },
          { label: 'Applications', href: '/hrms/job-applications' },
          { label: 'Create' }
        ]}
        actions={
          <button
            onClick={() => navigate('/hrms/job-applications')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 bg-white hover:bg-neutral-50 border border-neutral-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <i className="fas fa-arrow-left text-xs"></i>
            <span>Back to Applications</span>
          </button>
        }
      />

      {/* Tab Switcher */}
      <div className="flex space-x-4 mb-6">
        <button
          onClick={() => setMode('manual')}
          className={`px-4 py-2 rounded-t-lg font-medium ${mode === 'manual' ? 'bg-white text-primary shadow-inner' : 'bg-neutral-100 text-neutral-600'}`}
        >
          Manual Entry
        </button>
        <button
          onClick={() => setMode('bulk')}
          className={`px-4 py-2 rounded-t-lg font-medium ${mode === 'bulk' ? 'bg-white text-primary shadow-inner' : 'bg-neutral-100 text-neutral-600'}`}
        >
          Bulk Resume Upload
        </button>
      </div>

      {mode === 'manual' ? (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Candidate Information */}
          <div className="bg-background-secondary rounded-xl shadow-lg border p-6">
            <h2 className="text-lg font-bold text-neutral-800 mb-5 flex items-center gap-2">
              <i className="fas fa-user text-primary"></i>
              Candidate Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <i className="fas fa-user absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                  <input
                    type="text"
                    value={form.candidate_name}
                    onChange={(e) => updateField('candidate_name', e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    required
                    className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <i className="fas fa-envelope absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                  <input
                    type="email"
                    value={form.candidate_email}
                    onChange={(e) => updateField('candidate_email', e.target.value)}
                    placeholder="e.g. rahul@example.com"
                    required
                    className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <i className="fas fa-phone absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                  <input
                    type="tel"
                    value={form.candidate_phone}
                    onChange={(e) => updateField('candidate_phone', e.target.value)}
                    placeholder="e.g. +91 9876543210"
                    className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                  Position Applied
                </label>
                <div className="relative">
                  <i className="fas fa-briefcase absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                  <input
                    type="text"
                    value={form.position_applied}
                    onChange={(e) => updateField('position_applied', e.target.value)}
                    placeholder="e.g. Frontend Developer"
                    className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Resume Upload */}
          <div className="bg-background-secondary rounded-xl shadow-lg border p-6">
            <h2 className="text-lg font-bold text-neutral-800 mb-5 flex items-center gap-2">
              <i className="fas fa-file-pdf text-primary"></i>
              Resume / CV
            </h2>
            {resumeFile ? (
              <div className="flex items-center justify-between bg-white border border-neutral-200 rounded-lg px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center flex-shrink-0">
                    <i className={`fas ${resumeFile.name.endsWith('.pdf') ? 'fa-file-pdf text-red-500' : 'fa-file-word text-blue-500'} text-lg`}></i>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-800 truncate">{resumeFile.name}</p>
                    <p className="text-xs text-neutral-400">{formatFileSize(resumeFile.size)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-primary hover:text-primary-dark font-medium cursor-pointer"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => setResumeFile(null)}
                    className="text-neutral-400 hover:text-red-500 transition-colors p-1 cursor-pointer"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-neutral-300 rounded-xl p-8 text-center cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-all duration-200"
              >
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-3">
                  <i className="fas fa-cloud-arrow-up text-xl text-primary"></i>
                </div>
                <p className="text-sm font-semibold text-neutral-700 mb-1">Click to upload resume</p>
                <p className="text-xs text-neutral-400">PDF, DOC, DOCX · Max 10MB</p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS}
              onChange={(e) => { handleFileChange(e.target.files); e.target.value = '' }}
              className="hidden"
            />
          </div>

          {/* Application Details */}
          <div className="bg-background-secondary rounded-xl shadow-lg border p-6">
            <h2 className="text-lg font-bold text-neutral-800 mb-5 flex items-center gap-2">
              <i className="fas fa-clipboard-list text-primary"></i>
              Application Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                  Source
                </label>
                <div className="relative">
                  <i className="fas fa-globe absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                  <select
                    value={form.source}
                    onChange={(e) => updateField('source', e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors appearance-none bg-white cursor-pointer"
                  >
                    {SOURCE_OPTIONS.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <i className="fas fa-chevron-down absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs pointer-events-none"></i>
                </div>
              </div>
              {canAssignHr && (
                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                    Assign to HR
                  </label>
                  <div className="relative">
                    <i className="fas fa-user-tie absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                    <select
                      value={form.assigned_hr_id}
                      onChange={(e) => updateField('assigned_hr_id', e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors appearance-none bg-white cursor-pointer"
                    >
                      <option value="">Auto-assign (round robin)</option>
                      {hrUsers.map(hr => (
                        <option key={hr.id} value={hr.id}>{hr.name}</option>
                      ))}
                    </select>
                    <i className="fas fa-chevron-down absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs pointer-events-none"></i>
                  </div>
                </div>
              )}
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                  Notes
                </label>
                <textarea
                  value={form.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  rows={3}
                  placeholder="Any additional notes about the candidate..."
                  className="w-full px-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-y"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/hrms/job-applications')}
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg text-sm font-medium text-neutral-600 bg-white border border-neutral-200 hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              <i className="fas fa-times"></i>
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isFormValid || submitting}
              className="px-6 py-2.5 rounded-lg text-sm font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  {uploading ? 'Uploading Resume...' : 'Creating...'}
                </>
              ) : (
                <>
                  <i className="fas fa-plus"></i>
                  Create Application
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          {/* Position Applied */}
          <div className="bg-background-secondary rounded-xl shadow-lg border p-6">
            <h2 className="text-lg font-bold text-neutral-800 mb-5 flex items-center gap-2">
              <i className="fas fa-briefcase text-primary"></i>
              Position Details
            </h2>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1.5">
                Position Applied For
              </label>
              <div className="relative">
                <i className="fas fa-briefcase absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                <input
                  type="text"
                  value={bulkPosition}
                  onChange={(e) => setBulkPosition(e.target.value)}
                  placeholder="e.g. Frontend Developer (optional, applies to all)"
                  className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Drop Zone */}
          <div className="bg-background-secondary rounded-xl shadow-lg border p-6">
            <h2 className="text-lg font-bold text-neutral-800 mb-5 flex items-center gap-2">
              <i className="fas fa-file-upload text-primary"></i>
              Upload Resumes
            </h2>
            <div
              onClick={() => bulkInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-primary', 'bg-primary/5') }}
              onDragLeave={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-primary', 'bg-primary/5') }}
              onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-primary', 'bg-primary/5'); handleBulkFilesChange(e.dataTransfer.files) }}
              className="border-2 border-dashed border-neutral-300 rounded-xl p-10 text-center cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-all duration-200"
            >
              <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <i className="fas fa-cloud-arrow-up text-2xl text-primary"></i>
              </div>
              <p className="text-base font-semibold text-neutral-700 mb-1">Drag & drop resumes here</p>
              <p className="text-sm text-neutral-500 mb-3">or click to browse files</p>
              <p className="text-xs text-neutral-400">PDF, DOC, DOCX · Max 10 files · Each ≤10 MB</p>
            </div>
            <input
              ref={bulkInputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS}
              multiple
              onChange={(e) => { handleBulkFilesChange(e.target.files); e.target.value = '' }}
              className="hidden"
            />

            {/* File List */}
            {bulkFiles.length > 0 && (
              <div className="mt-5 space-y-2">
                <p className="text-sm font-semibold text-neutral-700 mb-2">
                  Selected Files ({bulkFiles.length}/10)
                </p>
                {bulkFiles.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="flex items-center justify-between bg-white border border-neutral-200 rounded-lg px-4 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 bg-red-50 rounded-lg flex items-center justify-center flex-shrink-0">
                        <i className={`fas ${f.name.toLowerCase().endsWith('.pdf') ? 'fa-file-pdf text-red-500' : 'fa-file-word text-blue-500'} text-sm`}></i>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-neutral-800 truncate">{f.name}</p>
                        <p className="text-xs text-neutral-400">{formatFileSize(f.size)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeBulkFile(i)}
                      className="text-neutral-400 hover:text-red-500 transition-colors p-1 cursor-pointer"
                    >
                      <i className="fas fa-times"></i>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Actions */}
            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => { setBulkFiles([]); setBulkResult(null) }}
                disabled={uploading || bulkFiles.length === 0}
                className="px-4 py-2 rounded-lg text-sm font-medium text-neutral-600 bg-white border border-neutral-200 hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-40 flex items-center gap-2"
              >
                <i className="fas fa-trash-can"></i>
                Clear All
              </button>
              <button
                type="button"
                onClick={handleBulkUpload}
                disabled={uploading || bulkFiles.length === 0}
                className="px-6 py-2.5 rounded-lg text-sm font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {uploading ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    Processing Resumes...
                  </>
                ) : (
                  <>
                    <i className="fas fa-upload"></i>
                    Upload & Create Applications
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Results */}
          {bulkResult && (
            <div className="space-y-4">
              {/* Summary Stats */}
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
                  <p className="text-2xl font-bold text-green-600">{bulkResult.created?.length || 0}</p>
                  <p className="text-sm text-green-700 font-medium">Created</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center">
                  <p className="text-2xl font-bold text-amber-600">{bulkResult.skipped?.length || 0}</p>
                  <p className="text-sm text-amber-700 font-medium">Skipped</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center">
                  <p className="text-2xl font-bold text-red-600">{bulkResult.failed?.length || 0}</p>
                  <p className="text-sm text-red-700 font-medium">Failed</p>
                </div>
              </div>

              {/* Created Cards */}
              {(bulkResult.created?.length || 0) > 0 && (
                <div className="bg-background-secondary rounded-xl shadow-lg border p-5">
                  <h3 className="text-base font-bold text-green-700 mb-3 flex items-center gap-2">
                    <i className="fas fa-check-circle"></i>
                    Successfully Created
                  </h3>
                  <div className="space-y-2">
                    {bulkResult.created?.map((c: { id: string; name: string; email: string }, i: number) => (
                      <div key={i} className="flex items-center justify-between bg-green-50/50 border border-green-100 rounded-lg px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                            <i className="fas fa-user-check text-green-600 text-xs"></i>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-neutral-800">{c.name}</p>
                            <p className="text-xs text-neutral-500">{c.email}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => navigate(`/hrms/job-applications/${c.id}`)}
                          className="text-xs text-primary hover:underline font-medium cursor-pointer"
                        >
                          View →
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Skipped Cards */}
              {(bulkResult.skipped?.length || 0) > 0 && (
                <div className="bg-background-secondary rounded-xl shadow-lg border p-5">
                  <h3 className="text-base font-bold text-amber-700 mb-3 flex items-center gap-2">
                    <i className="fas fa-forward"></i>
                    Skipped (Duplicates)
                  </h3>
                  <div className="space-y-2">
                    {bulkResult.skipped?.map((s: { name: string; email: string; reason: string }, i: number) => (
                      <div key={i} className="flex items-center gap-3 bg-amber-50/50 border border-amber-100 rounded-lg px-4 py-2.5">
                        <div className="w-8 h-8 bg-amber-100 rounded-full flex items-center justify-center">
                          <i className="fas fa-user-minus text-amber-600 text-xs"></i>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-neutral-800">{s.name}</p>
                          <p className="text-xs text-neutral-500">{s.email} — {s.reason}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Failed Cards */}
              {(bulkResult.failed?.length || 0) > 0 && (
                <div className="bg-background-secondary rounded-xl shadow-lg border p-5">
                  <h3 className="text-base font-bold text-red-700 mb-3 flex items-center gap-2">
                    <i className="fas fa-exclamation-triangle"></i>
                    Failed
                  </h3>
                  <div className="space-y-2">
                    {bulkResult.failed?.map((f: { filename: string; error: string }, i: number) => (
                      <div key={i} className="flex items-center gap-3 bg-red-50/50 border border-red-100 rounded-lg px-4 py-2.5">
                        <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                          <i className="fas fa-file-circle-xmark text-red-600 text-xs"></i>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-neutral-800">{f.filename}</p>
                          <p className="text-xs text-red-500">{f.error}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}


