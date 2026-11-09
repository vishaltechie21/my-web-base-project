import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import Swal from 'sweetalert2'
import Loader from '@shared/components/Loader'
import TimelineView from '@shared/components/TimelineView'
import {
  fetchJobApplicationById,
  updateJobApplicationStatus,
  updateJobApplication,
  type JobApplication,
  type JobApplicationStatus,
} from '@hrms/recruitment/api/recruitmentService'
import React from 'react'
import JobAppStatusModal from './JobAppStatusModal'

const STATUS_OPTIONS: { value: JobApplicationStatus; label: string; color: string; bg: string; border: string; order: number }[] = [
  { value: 'new', label: 'New', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-300', order: 0 },
  { value: 'telephonic', label: 'Telephonic', color: 'text-indigo-700', bg: 'bg-indigo-50', border: 'border-indigo-300', order: 1 },
  { value: 'screening', label: 'Screening', color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-300', order: 2 },
  { value: 'on_hold', label: 'On Hold', color: 'text-neutral-700', bg: 'bg-neutral-100', border: 'border-neutral-300', order: 3 },
  { value: 'shortlisted', label: 'Shortlisted', color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-300', order: 4 },
  { value: 'rejected', label: 'Rejected', color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-300', order: 5 },
]

function InfoField({ icon, label, value }: { icon: string; label: string; value: string | null | undefined }) {
  return (
    <div className="bg-white rounded-lg border border-neutral-200 p-3 min-w-0">
      <div className="flex items-center gap-1.5 text-primary mb-1.5">
        <i className={`${icon} text-xs`}></i>
        <span className="text-xs font-medium text-neutral-500">{label}</span>
      </div>
      <p className="text-sm font-semibold text-neutral-800 truncate">{value || '—'}</p>
    </div>
  )
}

function EditField({ icon, label, value, onChange, type = 'text', placeholder }: { icon: string; label: string; value: string; onChange: (val: string) => void; type?: string; placeholder?: string }) {
  return (
    <div className="bg-white rounded-lg border border-primary/20 p-3 min-w-0 ring-1 ring-primary/10">
      <div className="flex items-center gap-1.5 text-primary mb-1.5">
        <i className={`${icon} text-xs`}></i>
        <span className="text-xs font-medium text-neutral-500">{label}</span>
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || label}
        className="w-full text-sm font-semibold text-neutral-800 bg-transparent border-b border-neutral-300 focus:border-primary focus:outline-none pb-0.5 transition-colors placeholder:text-neutral-300 placeholder:font-normal"
      />
    </div>
  )
}

function SidebarCard({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-neutral-200 p-4">
      <h2 className="text-base font-bold text-neutral-800 mb-3 flex items-center gap-2">
        <i className={`${icon} text-primary`}></i>
        {title}
      </h2>
      {children}
    </div>
  )
}

export default function JobApplicationDetail() {
  const { id } = useParams<{ id: string }>()
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [application, setApplication] = useState<JobApplication | null>(null)
  const [activeTab, setActiveTab] = useState<'overview' | 'timeline'>('overview')
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [isRecruiterExpanded, setIsRecruiterExpanded] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [editForm, setEditForm] = useState({
    candidate_name: '',
    candidate_email: '',
    candidate_phone: '',
    position_applied: '',
    source: '',
  })
  const [saving, setSaving] = useState(false)

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const data = await fetchJobApplicationById(id)
      setApplication(data)
    } catch (err) {
      console.error('Error loading application:', err)
      Swal.fire('Error', 'Failed to load application details', 'error')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (profile && id) loadData()
  }, [profile, id, loadData])

  // Status modal state
  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [pendingNewStatus, setPendingNewStatus] = useState<JobApplicationStatus | null>(null)

  const handleStatusChangeCustom = (newStatus: JobApplicationStatus) => {
    if (!id || !application) return
    if (newStatus === application.status) return

    // Authorization check
    const isAssignedHR = application.assigned_hr_id === profile?.id
    const isOrgOrAdmin = profile?.role === 'organization' || profile?.role === 'administrator'
    if (!isAssignedHR && !isOrgOrAdmin) {
      Swal.fire('Access Denied', 'Only the assigned recruiter can update the status.', 'error')
      return
    }

    // Open the status change modal
    setPendingNewStatus(newStatus)
    setStatusModalOpen(true)
  }

  const handleStatusModalSave = async (newStatus: JobApplicationStatus, description: string) => {
    if (!id) return
    setActionLoading(true)
    try {
      await updateJobApplicationStatus(id, newStatus, description)
      setStatusModalOpen(false)
      setPendingNewStatus(null)
      await loadData()
      Swal.fire({ title: 'Updated!', text: 'Status updated successfully.', icon: 'success', timer: 2000, showConfirmButton: false })
    } catch (err: unknown) {
      const error = err as Error
      Swal.fire('Error', error.message || 'Failed to update status', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReassign = () => {
    Swal.fire({
      title: 'Reassign Application',
      text: 'Reassignment functionality will be available soon.',
      icon: 'info',
      confirmButtonColor: '#6366f1',
    })
  }

  const handleWhatsAppClick = () => {
    if (!application?.candidate_phone) {
      Swal.fire('No Phone', 'No phone number available for this candidate.', 'warning')
      return
    }
    const digits = application.candidate_phone.replace(/\D/g, '')
    window.open(`https://wa.me/${digits}`, '_blank')
  }

  const handleEmailClick = () => {
    if (!application?.candidate_email) return
    window.open(`mailto:${application.candidate_email}`, '_blank')
  }

  if (loading) return <Loader />
  if (!application) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-neutral-500">
      <i className="fas fa-search text-4xl mb-4 opacity-20" />
      <p>Application not found.</p>
      <button onClick={() => navigate('/hrms/job-applications')} className="mt-4 text-primary hover:underline">
        Back to Dashboard
      </button>
    </div>
  )

  const currentStatus = STATUS_OPTIONS.find(s => s.value === application.status) || STATUS_OPTIONS[0]
  const recruiterInitials = application.assigned_hr
    ? application.assigned_hr.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
    : 'UR'

  const canEditStatus = application.assigned_hr_id === profile?.id || profile?.role === 'organization' || profile?.role === 'administrator'

  const canReassign = profile?.role === 'organization' || profile?.role === 'administrator'

  return (
    <>
    <div className="max-w-7xl mx-auto">
      {/* ─── HEADER ─── */}
      <div className="mb-8">
        <div className="flex items-start justify-between">
          {/* Left: back + icon + name */}
          <div className="flex items-start">
            <button
              onClick={() => navigate('/hrms/job-applications')}
              className="mr-4 mt-1 p-2 rounded-lg text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div>
              <div className="flex items-center mb-2">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                  <i className="fas fa-file-lines text-white text-xl"></i>
                </div>
                <h1 className="text-4xl font-bold text-neutral-800">
                  {application.candidate_name}
                </h1>
              </div>
              <p className="text-neutral-600 text-lg">Recruitment Details &amp; Information</p>
            </div>
          </div>

          {/* Right: action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleWhatsAppClick}
              className="w-10 h-10 rounded-full bg-success text-white flex items-center justify-center hover:bg-success-dark transition-all shadow-lg hover:shadow-xl hover:scale-105 cursor-pointer"
              title="WhatsApp"
            >
              <i className="fab fa-whatsapp text-lg"></i>
            </button>

            <button
              onClick={handleEmailClick}
              className="w-10 h-10 rounded-full bg-info text-white flex items-center justify-center hover:bg-info-dark transition-all shadow-lg hover:shadow-xl hover:scale-105 cursor-pointer"
              title="Send Email"
            >
              <i className="fas fa-envelope text-lg"></i>
            </button>

            {/* Custom Status dropdown */}
            <div className="relative inline-block text-left" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => {
                  if (canEditStatus && !actionLoading) {
                    setIsDropdownOpen(!isDropdownOpen)
                  }
                }}
                disabled={!canEditStatus || actionLoading}
                className={`inline-flex justify-between items-center w-40 px-4 py-2.5 rounded-lg text-sm font-semibold border-2 focus:outline-none focus:ring-2 focus:ring-primary hover:shadow-md transition-all duration-200 ${currentStatus.bg} ${currentStatus.color} ${currentStatus.border} ${(!canEditStatus || actionLoading) ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                {currentStatus.label}
                <i className={`fas fa-chevron-down ml-2 text-xs transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`}></i>
              </button>

              {isDropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl shadow-xl bg-white ring-1 ring-black ring-opacity-5 z-50 overflow-hidden border border-neutral-200 py-1 origin-top-right animate-in fade-in zoom-in-95 duration-100">
                  {STATUS_OPTIONS.map((opt) => {
                    const isCurrent = opt.value === currentStatus.value;
                    const isTerminal = currentStatus.value === 'shortlisted' || currentStatus.value === 'rejected';
                    const isDisabled = isCurrent || isTerminal;
                    
                    return (
                      <React.Fragment key={opt.value}>
                        {opt.value === 'shortlisted' && (
                          <div className="border-t border-neutral-200 my-1 mx-2" />
                        )}
                        <button
                          onClick={() => {
                            if (!isDisabled) {
                              handleStatusChangeCustom(opt.value);
                              setIsDropdownOpen(false);
                            }
                          }}
                          disabled={isDisabled}
                          className={`w-full text-left px-4 py-2.5 text-sm font-medium transition-colors ${
                            isDisabled 
                              ? 'cursor-not-allowed text-neutral-400 bg-neutral-50' 
                              : opt.value === 'shortlisted' 
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : opt.value === 'rejected'
                                  ? 'text-red-700 bg-red-50 hover:bg-red-100'
                                  : 'text-neutral-700 hover:bg-primary/5 hover:text-primary'
                          } ${opt.value === currentStatus.value ? 'bg-primary/10 text-primary font-bold' : ''}`}
                        >
                          <div className="flex items-center justify-between">
                            <span>{opt.label}</span>
                            {opt.value === currentStatus.value && (
                              <i className="fas fa-check text-xs"></i>
                            )}
                          </div>
                        </button>
                      </React.Fragment>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── RECRUITER CARD (full-width, like LeadOwnerCard) ─── */}
      <div className="relative overflow-hidden rounded-2xl border border-neutral-200 shadow-lg mb-6 hover:shadow-xl transition-all duration-300">
        {/* Gradient header button */}
        <button
          onClick={() => setIsRecruiterExpanded(!isRecruiterExpanded)}
          className="w-full px-6 py-5 text-left cursor-pointer hover:opacity-95 transition-opacity duration-200"
          style={{ background: 'linear-gradient(135deg, var(--color-primary-700, #1e40af) 0%, var(--color-primary-600, #2563eb) 50%, var(--color-primary, #3b82f6) 100%)' }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4 flex-1 min-w-0">
              <div className="relative">
                <div className="w-14 h-14 bg-primary-100 rounded-full flex items-center justify-center border-2 border-primary-300 shadow-lg">
                  <span className="text-primary font-bold text-lg">{recruiterInitials}</span>
                </div>
                {application.assigned_hr && (
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-success rounded-full border-2 border-primary-300 flex items-center justify-center shadow-md">
                    <i className="fas fa-check text-white text-xs"></i>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-xl font-bold text-white truncate drop-shadow-sm">
                  {application.assigned_hr ? application.assigned_hr.name : 'Unassigned'}
                  <span className="text-base font-medium ml-2 opacity-90">(Assigned Recruiter)</span>
                </h3>
              </div>
            </div>
            <div className="flex-shrink-0 ml-4">
              <i className={`fas fa-chevron-${isRecruiterExpanded ? 'up' : 'down'} text-white text-lg transition-transform duration-200`}></i>
            </div>
          </div>
        </button>

        {/* Expanded content */}
        {isRecruiterExpanded && (
          <div className="px-6 py-5 bg-white border-t border-neutral-200">
            {application.assigned_hr ? (
              <div className="flex flex-wrap items-center gap-3">
                {/* Email pill */}
                {application.assigned_hr.email && (
                  <a
                    href={`mailto:${application.assigned_hr.email}`}
                    className="group inline-flex items-center space-x-2 px-4 py-2.5 bg-info-light/50 hover:bg-info-light border border-info/20 rounded-xl text-sm font-semibold text-info-dark transition-all duration-200 hover:shadow-md"
                    title={application.assigned_hr.email}
                  >
                    <div className="w-7 h-7 bg-info/10 rounded-lg flex items-center justify-center group-hover:bg-info/20 transition-colors">
                      <i className="fas fa-envelope text-info text-xs"></i>
                    </div>
                    <span className="truncate max-w-[200px]">{application.assigned_hr.email}</span>
                  </a>
                )}

                {/* Phone pill */}
                {application.assigned_hr.phone && (
                  <div className="inline-flex items-center space-x-2 px-4 py-2.5 bg-success-light/50 border border-success/20 rounded-xl text-sm font-semibold text-success-dark">
                    <div className="w-7 h-7 bg-success/10 rounded-lg flex items-center justify-center">
                      <i className="fas fa-phone text-success text-xs"></i>
                    </div>
                    <span className="truncate max-w-[150px]">{application.assigned_hr.phone}</span>
                  </div>
                )}

                {/* Reassign button – right side */}
                {canReassign && (
                  <button
                    onClick={handleReassign}
                    className="ml-auto px-4 py-2.5 text-sm font-medium text-primary bg-primary/10 border border-primary/20 rounded-xl hover:bg-primary/20 transition-colors duration-200 flex items-center gap-2 cursor-pointer"
                  >
                    <i className="fas fa-user-edit"></i>
                    Reassign
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-neutral-100 rounded-full flex items-center justify-center border-2 border-dashed border-neutral-300">
                    <i className="fas fa-user-slash text-neutral-300 text-sm"></i>
                  </div>
                  <p className="text-neutral-500 font-medium">No recruiter assigned yet</p>
                </div>
                {canReassign && (
                  <button
                    onClick={handleReassign}
                    className="px-4 py-2.5 bg-primary text-white rounded-xl font-semibold shadow-md hover:shadow-lg hover:bg-primary-dark transition-all cursor-pointer"
                  >
                    <i className="fas fa-user-plus mr-2"></i>
                    Assign Recruiter
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── TABS + EDIT BUTTON (single row) ─── */}
      <div className="border-b border-neutral-200 mb-6">
        <div className="flex items-end justify-between">
          <nav className="flex space-x-1">
            <button
              onClick={() => setActiveTab('overview')}
              className={`flex items-center gap-2 px-4 py-3 rounded-t-lg text-sm font-semibold border-b-2 transition-all cursor-pointer ${activeTab === 'overview'
                ? 'border-primary text-primary bg-primary/5'
                : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                }`}
            >
              <i className="fas fa-user"></i>
              Overview
            </button>
            <button
              onClick={() => setActiveTab('timeline')}
              className={`flex items-center gap-2 px-4 py-3 rounded-t-lg text-sm font-semibold border-b-2 transition-all cursor-pointer ${activeTab === 'timeline'
                ? 'border-primary text-primary bg-primary/5'
                : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                }`}
            >
              <i className="fas fa-history"></i>
              Timeline
            </button>
          </nav>

          {/* Edit button – always visible, disabled on Timeline */}
          <div className="pb-1">
            {isEditing ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditing(false)}
                  className="whitespace-nowrap px-4 py-2 rounded-lg text-sm font-medium text-neutral-600 border border-neutral-200 hover:bg-neutral-100 transition-colors cursor-pointer flex items-center gap-2"
                >
                  <i className="fas fa-times"></i>
                  Cancel
                </button>
              </div>
            ) : (
              <button
                disabled={activeTab === 'timeline'}
                aria-disabled={activeTab === 'timeline'}
                onClick={() => {
                  if (activeTab === 'overview' && application) {
                    setEditForm({
                      candidate_name: application.candidate_name || '',
                      candidate_email: application.candidate_email || '',
                      candidate_phone: application.candidate_phone || '',
                      position_applied: application.position_applied || '',
                      source: application.source || '',
                    })
                    setIsEditing(true)
                  }
                }}
                className={`whitespace-nowrap px-4 py-2 rounded-lg text-sm transition-colors duration-200 flex items-center gap-2 border ${activeTab === 'overview'
                  ? 'bg-neutral-100 text-neutral-700 border-neutral-200 hover:bg-neutral-200 cursor-pointer'
                  : 'bg-neutral-50 text-neutral-400 border-neutral-200 cursor-not-allowed opacity-60'
                  }`}
              >
                <i className="fas fa-edit"></i>
                Edit
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ─── TAB CONTENT ─── */}
      {activeTab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ─── LEFT COLUMN ─── */}
          <div className="lg:col-span-2 space-y-4">

            {/* Personal Information */}
            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-neutral-800 flex items-center">
                  <i className="fas fa-user mr-3 text-primary"></i>
                  Personal Information
                </h2>
                {isEditing && (
                  <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded-full border border-primary/20">
                    <i className="fas fa-pen text-[10px] mr-1"></i> Editing
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {isEditing ? (
                  <>
                    <EditField icon="fas fa-user" label="Full Name" value={editForm.candidate_name} onChange={(v) => setEditForm(prev => ({ ...prev, candidate_name: v }))} placeholder="Enter full name" />
                    <EditField icon="fas fa-envelope" label="Email" value={editForm.candidate_email} onChange={(v) => setEditForm(prev => ({ ...prev, candidate_email: v }))} type="email" placeholder="Enter email" />
                    <EditField icon="fas fa-phone" label="Phone" value={editForm.candidate_phone} onChange={(v) => setEditForm(prev => ({ ...prev, candidate_phone: v }))} type="tel" placeholder="Enter phone" />
                  </>
                ) : (
                  <>
                    <InfoField icon="fas fa-user" label="Full Name" value={application.candidate_name} />
                    <InfoField icon="fas fa-envelope" label="Email" value={application.candidate_email} />
                    <InfoField icon="fas fa-phone" label="Phone" value={application.candidate_phone} />
                  </>
                )}
              </div>
            </div>

            {/* Application Info */}
            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-neutral-800 flex items-center">
                  <i className="fas fa-briefcase mr-3 text-primary"></i>
                  Application Details
                </h2>
                {isEditing && (
                  <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded-full border border-primary/20">
                    <i className="fas fa-pen text-[10px] mr-1"></i> Editing
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {isEditing ? (
                  <>
                    <EditField icon="fas fa-suitcase" label="Position Applied" value={editForm.position_applied} onChange={(v) => setEditForm(prev => ({ ...prev, position_applied: v }))} placeholder="Enter position" />
                    <EditField icon="fas fa-globe" label="Source" value={editForm.source} onChange={(v) => setEditForm(prev => ({ ...prev, source: v }))} placeholder="Enter source" />
                    <InfoField icon="fas fa-calendar" label="Applied On" value={new Date(application.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })} />
                    {application.web_page && (
                      <InfoField icon="fas fa-link" label="Web Page" value={application.web_page} />
                    )}
                  </>
                ) : (
                  <>
                    <InfoField icon="fas fa-suitcase" label="Position Applied" value={application.position_applied} />
                    <InfoField icon="fas fa-globe" label="Source" value={application.source} />
                    <InfoField icon="fas fa-calendar" label="Applied On" value={new Date(application.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })} />
                    {application.web_page && (
                      <InfoField icon="fas fa-link" label="Web Page" value={application.web_page} />
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Cover Letter / Message — read-only */}
            {application.message && (
              <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                  <i className="fas fa-message mr-3 text-primary"></i>
                  Cover Letter / Message
                </h2>
                <div className="bg-white rounded-lg p-4 border border-neutral-200 text-neutral-700 whitespace-pre-wrap leading-relaxed text-sm">
                  {application.message}
                </div>
              </div>
            )}

            {/* Additional Form Data — always read-only */}
            {application.form_data && typeof application.form_data === 'object' && Object.keys(application.form_data as object).length > 0 && (
              <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                  <i className="fas fa-file-lines mr-3 text-primary"></i>
                  Additional Form Data
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {Object.entries(application.form_data as Record<string, unknown>).map(([key, value]) => (
                    <InfoField key={key} icon="fas fa-tag" label={key.replace(/_/g, ' ')} value={String(value)} />
                  ))}
                </div>
              </div>
            )}

            {/* Save / Cancel buttons (edit mode) */}
            {isEditing && (
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setIsEditing(false)}
                  disabled={saving}
                  className="px-5 py-2.5 rounded-lg text-sm font-medium text-neutral-600 bg-white border border-neutral-200 hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  <i className="fas fa-times"></i>
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    if (!id || !editForm.candidate_name.trim() || !editForm.candidate_email.trim()) {
                      Swal.fire('Validation Error', 'Name and Email are required.', 'warning')
                      return
                    }
                    setSaving(true)
                    try {
                      await updateJobApplication(id, {
                        candidate_name: editForm.candidate_name,
                        candidate_email: editForm.candidate_email,
                        candidate_phone: editForm.candidate_phone || null,
                        position_applied: editForm.position_applied || null,
                        source: editForm.source || undefined,
                      })
                      await loadData()
                      setIsEditing(false)
                      Swal.fire({ title: 'Saved!', text: 'Application details updated successfully.', icon: 'success', timer: 1500, showConfirmButton: false })
                    } catch (err: unknown) {
                      const error = err as Error
                      Swal.fire('Error', error.message || 'Failed to save changes', 'error')
                    } finally {
                      setSaving(false)
                    }
                  }}
                  disabled={saving}
                  className="px-6 py-2.5 rounded-lg text-sm font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  {saving ? (
                    <><i className="fas fa-spinner fa-spin"></i> Saving...</>
                  ) : (
                    <><i className="fas fa-check"></i> Save Changes</>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* ─── RIGHT SIDEBAR ─── */}
          <div className="space-y-4">

            {/* Resume / CV */}
            <div className='bg-background-secondary rounded-lg shadow-lg border'>
              {application.candidate_resume_url ? (() => {
                // Detect file extension and MIME type from URL
                const resumeUrl = application.candidate_resume_url
                const urlPath = resumeUrl.split('?')[0] // strip query params
                const lastSegment = urlPath.split('/').pop() || ''
                const extMatch = lastSegment.match(/\.([a-zA-Z0-9]+)$/)
                const ext = extMatch ? extMatch[1].toLowerCase() : ''
                // For Cloudinary raw uploads without extension, assume PDF (most common resume format)
                const isCloudinaryRaw = resumeUrl.includes('/raw/upload/')
                const resolvedExt = ext || (isCloudinaryRaw ? 'pdf' : '')
                const mimeType = resolvedExt === 'pdf' ? 'application/pdf'
                  : resolvedExt === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                  : resolvedExt === 'doc' ? 'application/msword'
                  : isCloudinaryRaw ? 'application/pdf' // default assumption for raw resume uploads
                  : 'application/octet-stream'
                const isPdf = mimeType === 'application/pdf'
                const fileLabel = resolvedExt ? `${resolvedExt.toUpperCase()} Document` : 'Document'
                const downloadName = `${application.candidate_name.replace(/\s+/g, '_')}_Resume${resolvedExt ? `.${resolvedExt}` : ''}`

                return (
                  <SidebarCard icon="fas fa-file-pdf" title="Resume / CV">
                    <div
                      className="flex items-center justify-between p-3 rounded-xl bg-white border border-neutral-200 shadow-sm hover:border-primary/30 hover:shadow-md hover:bg-primary/5 transition-all group cursor-pointer"
                      onClick={async () => {
                        if (isPdf || mimeType.includes('officedocument') || mimeType.includes('msword')) {
                          const { previewDocument } = await import('@hrms/documents/utils/documentPreview')
                          await previewDocument(resumeUrl, mimeType, `${application.candidate_name} — Resume`)
                        } else {
                          window.open(resumeUrl, '_blank')
                        }
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                        <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center flex-shrink-0 shadow-sm group-hover:bg-red-100 transition-colors">
                          <i className="fas fa-file-pdf text-red-500"></i>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-neutral-800 truncate">Candidate Resume</p>
                          <p className="text-xs text-neutral-500 uppercase truncate mt-0.5">{fileLabel}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={async (e) => {
                            e.stopPropagation()
                            try {
                              const response = await fetch(resumeUrl)
                              const blob = await response.blob()
                              const blobUrl = window.URL.createObjectURL(blob)
                              const a = document.createElement('a')
                              a.href = blobUrl
                              a.download = downloadName
                              document.body.appendChild(a)
                              a.click()
                              document.body.removeChild(a)
                              window.URL.revokeObjectURL(blobUrl)
                            } catch {
                              window.open(resumeUrl, '_blank')
                            }
                          }}
                          className="p-2 text-neutral-400 hover:text-success opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          title="Download"
                        >
                          <i className="fas fa-download"></i>
                        </button>
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                          <i className="fas fa-eye"></i>
                        </div>
                      </div>
                    </div>
                  </SidebarCard>
                )
              })() : (
                <SidebarCard icon="fas fa-file-pdf" title="Resume / CV">
                  <p className="text-sm text-neutral-400 italic text-center py-2">No resume uploaded.</p>
                </SidebarCard>
              )}
            </div>


            {/* Application Status Details */}
            <div className='bg-background-secondary rounded-lg shadow-lg border'>
              <SidebarCard icon="fas fa-circle-info " title="Application Status">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-neutral-500 font-medium">Current Status</span>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${currentStatus.bg} ${currentStatus.color} ${currentStatus.border}`}>
                      {currentStatus.label}
                    </span>
                  </div>
                  {application.rejection_reason && (
                    <div>
                      <span className="text-xs text-neutral-500 font-medium block mb-1">Rejection Reason</span>
                      <p className="text-sm text-red-600 bg-red-50 rounded-lg p-2 border border-red-100">{application.rejection_reason}</p>
                    </div>
                  )}
                  {application.shortlisted_at && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-neutral-500 font-medium">Shortlisted At</span>
                      <span className="text-xs font-semibold text-emerald-700">
                        {new Date(application.shortlisted_at).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>
              </SidebarCard>
            </div>

            {/* Recruiter Details (compact sidebar summary) */}
            <div className='bg-background-secondary rounded-lg shadow-lg border'>
              <SidebarCard icon="fas fa-user-gear" title="Recruiter Details">
                {application.assigned_hr ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 justify-between">
                      <span className="text-xs text-neutral-500">Name</span>
                      <span className="text-sm font-semibold text-neutral-800">{application.assigned_hr.name}</span>
                    </div>
                    {application.assigned_hr.email && (
                      <div className="flex items-center gap-2 justify-between">
                        <span className="text-xs text-neutral-500">Email</span>
                        <a href={`mailto:${application.assigned_hr.email}`} className="text-xs text-info hover:underline truncate max-w-[150px]">{application.assigned_hr.email}</a>
                      </div>
                    )}
                    {application.assigned_hr.phone && (
                      <div className="flex items-center gap-2 justify-between">
                        <span className="text-xs text-neutral-500">Phone</span>
                        <span className="text-sm font-semibold text-neutral-700">{application.assigned_hr.phone}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-neutral-400 italic text-center py-2">No recruiter assigned.</p>
                )}
              </SidebarCard>
            </div>
          </div>
        </div>
      ) : (
        /* ─── TIMELINE TAB ─── */
        <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
          <TimelineView leadId={application.id} entityType="job_application" />
        </div>
      )}
    </div>

      {/* Status Change Modal */}
      {application && pendingNewStatus && (
        <JobAppStatusModal
          isOpen={statusModalOpen}
          onClose={() => { setStatusModalOpen(false); setPendingNewStatus(null) }}
          onSave={handleStatusModalSave}
          oldStatus={application.status as JobApplicationStatus}
          newStatus={pendingNewStatus}
          candidateName={application.candidate_name}
        />
      )}
    </>
  )
}
