import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import Swal from 'sweetalert2'
import Loader from '../../../components/Loader'
import TimelineView from '../../../components/TimelineView'
import StageCompletionModal from './StageCompletionModal'
import StageFeedbackPanel from './StageFeedbackPanel'
import {
  fetchRecruitmentById,
  updateRecruitmentStage,
  rejectRecruitment,
  type RecruitmentApplication,
  type StageProgress,
} from '../../../services/recruitmentService'


const STATUS_BADGE: Record<string, { label: string; color: string; bg: string; border: string }> = {
  in_progress: { label: 'In Progress', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-300' },
  completed: { label: 'Completed', color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-300' },
  offer_accepted: { label: 'Offer Accepted', color: 'text-teal-700', bg: 'bg-teal-50', border: 'border-teal-300' },
  onboarded: { label: 'Onboarded', color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-300' },
  rejected: { label: 'Rejected', color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-300' },
}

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

export default function RecruitmentDetail() {
  const { id } = useParams<{ id: string }>()
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [recruitment, setRecruitment] = useState<RecruitmentApplication | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'overview' | 'timeline'>('overview')
  const [isRecruiterExpanded, setIsRecruiterExpanded] = useState(true)
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null)
  const [stageModalTarget, setStageModalTarget] = useState<StageProgress | null>(null)

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const data = await fetchRecruitmentById(id)
      setRecruitment(data)
    } catch (err) {
      console.error('Error loading recruitment:', err)
      Swal.fire('Error', 'Failed to load recruitment details', 'error')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (profile && id) loadData()
  }, [profile, id, loadData])

  const handleWhatsAppClick = () => {
    const phone = recruitment?.job_application?.candidate_phone
    if (!phone) { Swal.fire('No Phone', 'No phone number available.', 'warning'); return }
    window.open(`https://wa.me/${phone.replace(/\D/g, '')}`, '_blank')
  }

  const handleEmailClick = () => {
    const email = recruitment?.job_application?.candidate_email
    if (email) window.open(`mailto:${email}`, '_blank')
  }

  const handleCompleteStage = async (stage: StageProgress) => {
    setStageModalTarget(stage)
  }

  const handleModalConfirm = async (data: { notes: string; feedback: Record<string, unknown>; doj?: string }) => {
    if (!id || !stageModalTarget) return
    setActionLoading(true)
    try {
      await updateRecruitmentStage(id, stageModalTarget.stage_id, 'completed', data.notes || undefined, data.doj, data.feedback)
      setStageModalTarget(null)
      await loadData()
      Swal.fire('Done!', `Stage "${stageModalTarget.stage?.stage_name}" completed.`, 'success')
    } catch (err: unknown) {
      Swal.fire('Error', (err as Error).message || 'Failed', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSkipStage = async (stage: StageProgress) => {
    if (!id) return
    const result = await Swal.fire({
      title: 'Skip Stage?',
      text: `Are you sure you want to skip "${stage.stage?.stage_name}"?`,
      input: 'textarea',
      inputLabel: 'Reason (optional)',
      inputPlaceholder: 'Enter reason for skipping...',
      showCancelButton: true,
      confirmButtonText: 'Skip Stage',
      confirmButtonColor: '#d97706',
    })
    if (!result.isConfirmed) return
    setActionLoading(true)
    try {
      await updateRecruitmentStage(id, stage.stage_id, 'skipped', result.value || undefined)
      await loadData()
      Swal.fire('Skipped', 'Stage has been skipped.', 'success')
    } catch (err: unknown) {
      Swal.fire('Error', (err as Error).message || 'Failed', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReject = async () => {
    if (!id) return
    const result = await Swal.fire({
      title: 'Reject Candidate?',
      input: 'textarea',
      inputLabel: 'Reason for rejection',
      inputPlaceholder: 'Enter reason...',
      showCancelButton: true,
      confirmButtonText: 'Reject',
      confirmButtonColor: '#ef4444',
      inputValidator: (value) => {
        if (!value) return 'Please enter a reason'
        return null
      },
    })
    if (!result.isConfirmed || !result.value) return
    setActionLoading(true)
    try {
      await rejectRecruitment(id, result.value)
      await loadData()
      Swal.fire('Rejected', 'Candidate has been rejected.', 'success')
    } catch (err: unknown) {
      Swal.fire('Error', (err as Error).message || 'Failed', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  if (loading || !profile) return <Loader />
  if (!recruitment) return <div className="p-8 text-center">Recruitment not found</div>

  const jobApp = recruitment.job_application
  const stages = recruitment.stage_progress || []
  const currentStage = stages.find(s => s.stage_id === recruitment.current_stage_id)
  const isActive = recruitment.status === 'in_progress'
  const isRejected = recruitment.status === 'rejected'
  const recruiterInitials = recruitment.assigned_hr?.name ? recruitment.assigned_hr.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : 'UR'

  // Check if ALL stages are completed (current_stage_id becomes null when no more pending stages)
  const allStagesCompleted = stages.length > 0 && stages.every(s => s.status === 'completed' || s.status === 'skipped')
  
  // Ensure the offer letter stage is completed and a joining date is captured
  const isOfferStageCompleted = stages.some(s => s.stage?.stage_name.toLowerCase().includes('offer') && s.status === 'completed')
  const hasJoiningDate = !!recruitment.date_of_joining

  // Ready for onboarding: ALL stages complete + offer complete + DOJ captured + NOT already onboarded
  const isOnboarded = recruitment.status === 'onboarded'
  const isReadyForOnboarding = !isOnboarded && ['in_progress', 'offer_accepted', 'completed'].includes(recruitment.status) && allStagesCompleted && isOfferStageCompleted && hasJoiningDate

  const handlePromoteToOnboarding = () => {
    // Build query params with candidate data from recruitment
    const params = new URLSearchParams()
    if (jobApp?.candidate_name) params.set('name', jobApp.candidate_name)
    if (jobApp?.candidate_email) params.set('email', jobApp.candidate_email)
    if (jobApp?.candidate_phone) params.set('phone', jobApp.candidate_phone)
    if (jobApp?.position_applied) params.set('position', jobApp.position_applied)
    if (jobApp?.source) params.set('source', jobApp.source)
    if (jobApp?.candidate_resume_url) params.set('resume_url', jobApp.candidate_resume_url)
    if (recruitment.date_of_joining) params.set('date_of_joining', recruitment.date_of_joining)
    if (recruitment.assigned_hr_id) params.set('hr_manager_id', recruitment.assigned_hr_id)
    params.set('from_recruitment', recruitment.id)
    navigate(`/hrms/onboarding/create?${params.toString()}`)
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* ─── HEADER ─── */}
      <div className="mb-8">
        <div className="flex items-start justify-between">
          <div className="flex items-start">
            <button
              onClick={() => navigate('/hrms/recruitment')}
              className="mr-4 mt-1 p-2 rounded-lg text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div>
              <div className="flex items-center mb-2">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                  <i className="fas fa-user-tie text-white text-xl"></i>
                </div>
                <h1 className="text-4xl font-bold text-neutral-800">
                  {jobApp?.candidate_name || 'Unknown'}
                </h1>
              </div>
              <p className="text-neutral-600 text-lg">Recruitment &amp; Stage Progress</p>
            </div>
          </div>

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
            <span className={`px-4 py-2 rounded-lg text-sm font-semibold border-2 ${STATUS_BADGE[recruitment.status]?.bg || 'bg-blue-50'} ${STATUS_BADGE[recruitment.status]?.color || 'text-blue-700'} ${STATUS_BADGE[recruitment.status]?.border || 'border-blue-300'}`}>
              {STATUS_BADGE[recruitment.status]?.label || recruitment.status}
            </span>
          </div>
        </div>
      </div>

      {/* ─── RECRUITER CARD ─── */}
      <div className="relative overflow-hidden rounded-2xl border border-neutral-200 shadow-lg mb-6 hover:shadow-xl transition-all duration-300">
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
                {recruitment.assigned_hr && (
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-success rounded-full border-2 border-primary-300 flex items-center justify-center shadow-md">
                    <i className="fas fa-check text-white text-xs"></i>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-xl font-bold text-white truncate drop-shadow-sm">
                  {recruitment.assigned_hr ? recruitment.assigned_hr.name : 'Unassigned'}
                  <span className="text-base font-medium ml-2 opacity-90">(Assigned HR)</span>
                </h3>
              </div>
            </div>
            <div className="flex-shrink-0 ml-4">
              <i className={`fas fa-chevron-${isRecruiterExpanded ? 'up' : 'down'} text-white text-lg transition-transform duration-200`}></i>
            </div>
          </div>
        </button>

        {isRecruiterExpanded && (
          <div className="px-6 py-5 bg-white border-t border-neutral-200">
            {recruitment.assigned_hr ? (
              <div className="flex flex-wrap items-center gap-3">
                {recruitment.assigned_hr.email && (
                  <a
                    href={`mailto:${recruitment.assigned_hr.email}`}
                    className="group inline-flex items-center space-x-2 px-4 py-2.5 bg-info-light/50 hover:bg-info-light border border-info/20 rounded-xl text-sm font-semibold text-info-dark transition-all duration-200 hover:shadow-md"
                  >
                    <div className="w-7 h-7 bg-info/10 rounded-lg flex items-center justify-center group-hover:bg-info/20 transition-colors">
                      <i className="fas fa-envelope text-info text-xs"></i>
                    </div>
                    <span className="truncate max-w-[200px]">{recruitment.assigned_hr.email}</span>
                  </a>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-neutral-100 rounded-full flex items-center justify-center border-2 border-dashed border-neutral-300">
                  <i className="fas fa-user-slash text-neutral-300 text-sm"></i>
                </div>
                <p className="text-neutral-500 font-medium">No HR assigned yet</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── TABS ─── */}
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
              <i className="fas fa-layer-group"></i>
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

          {isActive && (
            <div className="pb-1">
              <button
                onClick={handleReject}
                disabled={actionLoading}
                className="whitespace-nowrap px-4 py-2 rounded-lg text-sm font-medium bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                <i className="fas fa-times-circle"></i>
                Reject Candidate
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      {activeTab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* ─── LEFT COLUMN: Stages ─── */}
          <div className="space-y-4">
            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
              <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                <i className="fas fa-layer-group mr-3 text-primary"></i>
                Recruitment Stages
              </h2>
              <div className="space-y-3">
                {stages.map((s, idx) => {
                  const isComp = s.status === 'completed'
                  const isSkipped = s.status === 'skipped'
                  const isCurr = s.stage_id === recruitment.current_stage_id
                  const isSelected = selectedStageId === s.stage_id
                  return (
                    <div key={s.id} className="relative pl-14">
                      {/* Connector line */}
                      {idx < stages.length - 1 && (
                        <div className={`absolute left-[19px] top-10 bottom-[-4px] w-0.5 ${isComp ? 'bg-primary' : 'bg-neutral-200'}`}></div>
                      )}
                      {/* Circle indicator */}
                      <div className={`absolute left-0 top-1 w-10 h-10 rounded-full border-[3px] flex items-center justify-center z-10 transition-all ${
                        isComp ? 'bg-primary border-primary text-white' 
                        : isCurr && !isRejected ? 'bg-white border-primary text-primary ring-4 ring-primary/10' 
                        : isSkipped ? 'bg-amber-100 border-amber-300 text-amber-600'
                        : isCurr && isRejected ? 'bg-red-50 border-red-300 text-red-400'
                        : 'bg-neutral-50 border-neutral-200 text-neutral-300'
                      }`}>
                        <i className={`fas ${isComp ? 'fa-check text-sm' : isSkipped ? 'fa-forward text-xs' : isCurr && !isRejected ? 'fa-spinner fa-spin text-xs' : isCurr && isRejected ? 'fa-ban text-xs' : 'fa-circle text-[6px]'}`}></i>
                      </div>
                      {/* Stage content - CLICKABLE */}
                      <div
                        onClick={() => setSelectedStageId(s.stage_id)}
                        className={`py-3 px-4 rounded-xl border transition-all mb-1 cursor-pointer hover:shadow-md ${
                          isSelected ? 'ring-2 ring-primary/30 border-primary/30 bg-primary/5 shadow-sm'
                          : isCurr ? 'bg-primary/5 border-primary/20' 
                          : isComp ? 'bg-emerald-50/30 border-emerald-100' 
                          : 'bg-neutral-50/30 border-transparent hover:bg-neutral-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className={`font-semibold text-sm ${isCurr ? 'text-primary' : 'text-neutral-800'}`}>
                            {s.stage?.stage_name}
                            {s.stage?.is_mandatory && (
                              <i className="fas fa-asterisk text-[8px] text-red-400 ml-1" title="Mandatory"></i>
                            )}
                          </h3>
                          {isCurr && !isRejected && <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-bold border border-primary/20">Current</span>}
                          {isCurr && isRejected && <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-500 text-[10px] font-bold border border-red-200">Rejected Here</span>}
                          {isSelected && !isCurr && <i className="fas fa-chevron-right text-primary/40 text-xs"></i>}
                        </div>
                        <p className="text-xs text-neutral-400 mt-0.5 font-medium">
                          {isComp ? `Completed: ${new Date(s.completed_at!).toLocaleDateString('en-IN', { month: 'short', day: '2-digit' })}` 
                          : isSkipped ? 'Skipped'
                          : 'Pending'}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* ─── ACTION BUTTONS ─── */}
            {(isActive && currentStage || isReadyForOnboarding) && (
              <div className="bg-background-secondary rounded-lg shadow-lg border p-5">
                <p className="text-sm font-bold text-neutral-800 mb-4 flex items-center">
                  <i className="fas fa-bolt mr-2 text-emerald-500"></i>
                  {isReadyForOnboarding ? 'All Stages Complete — Ready for Onboarding' : <>Actions for &ldquo;{currentStage?.stage?.stage_name}&rdquo;</>}
                </p>
                <div className="space-y-3">
                  {isReadyForOnboarding ? (
                    <button
                      onClick={handlePromoteToOnboarding}
                      className="w-full px-4 py-3 bg-primary text-white rounded-lg text-sm font-semibold flex items-center justify-center gap-2 hover:bg-primary-dark transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <i className="fas fa-user-plus"></i> Promote to Onboarding <i className="fas fa-arrow-right"></i>
                    </button>
                  ) : currentStage && (
                    <>
                      <button
                        onClick={() => handleCompleteStage(currentStage)}
                        disabled={actionLoading}
                        className="w-full px-4 py-3 bg-emerald-600 text-white rounded-lg text-sm font-semibold flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                      >
                        {actionLoading ? <i className="fas fa-spinner fa-spin" /> : <> Complete {currentStage.stage?.stage_name} <i className="fas fa-arrow-right"></i></>}
                      </button>
                      {!currentStage.stage?.is_mandatory && (
                        <button
                          onClick={() => handleSkipStage(currentStage)}
                          disabled={actionLoading}
                          className="w-full px-4 py-2.5 bg-white text-amber-600 rounded-lg text-sm font-medium flex items-center justify-center gap-2 border border-amber-200 hover:bg-amber-50 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <i className="fas fa-forward"></i> Skip Round
                        </button>
                      )}
                      <button
                        onClick={handleReject}
                        disabled={actionLoading}
                        className="w-full px-4 py-2.5 bg-white text-red-600 rounded-lg text-sm font-medium flex items-center justify-center gap-2 border border-red-200 hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <i className="fas fa-times-circle"></i> Reject Candidate
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ─── ONBOARDED BANNER ─── */}
            {isOnboarded && (
              <div className="bg-background-secondary rounded-lg shadow-lg border p-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                    <i className="fas fa-user-check text-green-600"></i>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-green-800">Candidate Onboarded Successfully</p>
                    <p className="text-xs text-green-600 mt-0.5">This candidate has been promoted to onboarding. View their onboarding profile from the Onboarding dashboard.</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ─── RIGHT COLUMN: Stage Activity + Sidebar Info ─── */}
          <div className="lg:col-span-2 space-y-4">
            {/* Current/Selected Stage Activity Card */}
            <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
              <div className="px-6 py-4 border-b border-neutral-200 bg-neutral-50/50">
                <h2 className="text-xl font-bold text-neutral-800 flex items-center">
                  <i className="fas fa-clipboard-check mr-3 text-primary"></i>
                  {(() => {
                    const viewStage = stages.find(s => s.stage_id === (selectedStageId || recruitment.current_stage_id))
                    return viewStage?.stage?.stage_name || 'Activity'
                  })()} — Activity &amp; Feedback
                </h2>
              </div>
              <div className="p-6">
                <StageFeedbackPanel
                  stage={stages.find(s => s.stage_id === (selectedStageId || recruitment.current_stage_id)) || currentStage || stages[stages.length - 1]}
                  assignedHr={recruitment.assigned_hr}
                  recruitmentId={recruitment.id}
                />
              </div>
            </div>

            {/* Candidate Info */}
            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
              <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                <i className="fas fa-user mr-3 text-primary"></i>
                Candidate Info
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <InfoField icon="fas fa-user" label="Full Name" value={jobApp?.candidate_name} />
                <InfoField icon="fas fa-envelope" label="Email" value={jobApp?.candidate_email} />
                <InfoField icon="fas fa-phone" label="Phone" value={jobApp?.candidate_phone} />
                <InfoField icon="fas fa-briefcase" label="Position" value={jobApp?.position_applied} />
                <InfoField icon="fas fa-globe" label="Source" value={jobApp?.source} />
                <InfoField icon="fas fa-calendar" label="Created" value={new Date(recruitment.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })} />
              </div>
            </div>

            {/* Recruitment Status */}
            <div className="bg-background-secondary rounded-lg shadow-lg border">
              <SidebarCard icon="fas fa-circle-info" title="Recruitment Status">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-neutral-500 font-medium">Status</span>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${STATUS_BADGE[recruitment.status]?.bg} ${STATUS_BADGE[recruitment.status]?.color} ${STATUS_BADGE[recruitment.status]?.border}`}>{STATUS_BADGE[recruitment.status]?.label}</span>
                  </div>
                  {recruitment.status === 'rejected' ? (
                    // When rejected, show the stage where rejection happened
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-neutral-500 font-medium">Stage before Rejection</span>
                      <span className="text-xs font-semibold text-red-600 bg-red-50 px-2 py-1 rounded-full border border-red-200">
                        {recruitment.current_stage?.stage_name || stages.find(s => s.stage_id === recruitment.current_stage_id)?.stage?.stage_name || 'N/A'}
                      </span>
                    </div>
                  ) : recruitment.current_stage && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-neutral-500 font-medium">Current Stage</span>
                      <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded-full border border-indigo-200">{recruitment.current_stage.stage_name}</span>
                    </div>
                  )}
                  {recruitment.date_of_joining && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-neutral-500 font-medium">Date of Joining</span>
                      <span className="text-xs font-semibold text-emerald-700">{new Date(recruitment.date_of_joining).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                    </div>
                  )}
                  {recruitment.rejection_reason && (
                    <div>
                      <span className="text-xs text-neutral-500 font-medium block mb-1">Rejection Reason</span>
                      <p className="text-sm text-red-600 bg-red-50 rounded-lg p-2 border border-red-100">{recruitment.rejection_reason}</p>
                    </div>
                  )}
                </div>
              </SidebarCard>
            </div>

            {/* Resume */}
            <div className="bg-background-secondary rounded-lg shadow-lg border">
              <SidebarCard icon="fas fa-file-pdf" title="Resume / CV">
                {jobApp?.candidate_resume_url ? (() => {
                  const resumeUrl = jobApp.candidate_resume_url
                  const urlPath = resumeUrl.split('?')[0]
                  const lastSegment = urlPath.split('/').pop() || ''
                  const extMatch = lastSegment.match(/\.([a-zA-Z0-9]+)$/)
                  const ext = extMatch ? extMatch[1].toLowerCase() : ''
                  const isCloudinaryRaw = resumeUrl.includes('/raw/upload/')
                  const resolvedExt = ext || (isCloudinaryRaw ? 'pdf' : '')
                  const mimeType = resolvedExt === 'pdf' ? 'application/pdf'
                    : resolvedExt === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                    : resolvedExt === 'doc' ? 'application/msword'
                    : isCloudinaryRaw ? 'application/pdf'
                    : 'application/octet-stream'
                  const isPdf = mimeType === 'application/pdf'
                  const fileLabel = resolvedExt ? `${resolvedExt.toUpperCase()} Document` : 'Document'
                  const downloadName = `${(jobApp.candidate_name || 'Candidate').replace(/\s+/g, '_')}_Resume${resolvedExt ? `.${resolvedExt}` : ''}`

                  return (
                    <div
                      className="flex items-center justify-between p-3 rounded-xl bg-white border border-neutral-200 shadow-sm hover:border-primary/30 hover:shadow-md hover:bg-primary/5 transition-all group cursor-pointer"
                      onClick={async () => {
                        if (isPdf || mimeType.includes('officedocument') || mimeType.includes('msword')) {
                          const { previewDocument } = await import('../../../utils/documentPreview')
                          await previewDocument(resumeUrl, mimeType, `${jobApp.candidate_name || 'Candidate'} — Resume`)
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
                  )
                })() : (
                  <p className="text-sm text-neutral-400 italic text-center py-2">No resume uploaded.</p>
                )}
              </SidebarCard>
            </div>
          </div>
        </div>
      ) : (
        /* ─── TIMELINE TAB ─── */
        <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
          <TimelineView leadId={recruitment.id} entityType="recruitment" />
        </div>
      )}

      {/* ─── STAGE COMPLETION MODAL ─── */}
      {stageModalTarget && (
        <StageCompletionModal
          stage={stageModalTarget}
          onConfirm={handleModalConfirm}
          onCancel={() => setStageModalTarget(null)}
          loading={actionLoading}
          assignedHrName={recruitment.assigned_hr?.name}
        />
      )}
    </div>
  )
}
