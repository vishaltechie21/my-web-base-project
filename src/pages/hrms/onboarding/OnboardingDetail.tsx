import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import { DocumentService } from '../../../services/documentService'
import { supabase } from '../../../../supabase/lib/supabase'
import type { OnboardingListItem, ChecklistItem, OnboardingStatus } from '../../../types/hrms'
import type { HRMSDocument } from '../../../types/hrms'

export default function OnboardingDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [onboarding, setOnboarding] = useState<OnboardingListItem | null>(null)
  const [documents, setDocuments] = useState<HRMSDocument[]>([])
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    if (location.state?.message) {
      setSuccessMessage(location.state.message)
      setTimeout(() => setSuccessMessage(null), 5000)
    }
  }, [location.state])

  useEffect(() => {
    if (!profile || !id) return

    const loadData = async () => {
      setLoading(true)
      try {
        const service = new OnboardingManagementService(profile)
        const onboardingData = await service.getOnboardingById(id)
        setOnboarding(onboardingData)

        if (onboardingData) {
          // Load documents
          const documentService = new DocumentService(profile)
          const docs = await documentService.getDocuments(onboardingData.user_id)
          setDocuments(docs)
        }
      } catch (error) {
        console.error('Error loading onboarding details:', error)
        setError(error instanceof Error ? error.message : 'Failed to load onboarding details')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, id])

  const handleStartOnboarding = async () => {
    if (!onboarding || !profile) return

    setUpdating(true)
    setError(null)
    try {
      const service = new OnboardingManagementService(profile)
      await service.startOnboarding(onboarding.id)
      // Reload data
      const updated = await service.getOnboardingById(id!)
      setOnboarding(updated)
      setSuccessMessage('Onboarding started successfully')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to start onboarding')
    } finally {
      setUpdating(false)
    }
  }

  const handleApprove = async () => {
    if (!onboarding || !profile) return

    if (!confirm('Are you sure you want to approve this onboarding? The employee will be activated.')) {
      return
    }

    setUpdating(true)
    setError(null)
    try {
      const service = new OnboardingManagementService(profile)
      await service.approveOnboarding(onboarding.id)
      // Reload data
      const updated = await service.getOnboardingById(id!)
      setOnboarding(updated)
      setSuccessMessage('Onboarding approved successfully')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to approve onboarding')
    } finally {
      setUpdating(false)
    }
  }

  const handleReject = async () => {
    if (!onboarding || !profile) return

    const reason = prompt('Please provide a reason for rejection:')
    if (!reason) return

    setUpdating(true)
    setError(null)
    try {
      const service = new OnboardingManagementService(profile)
      await service.rejectOnboarding(onboarding.id, reason)
      // Reload data
      const updated = await service.getOnboardingById(id!)
      setOnboarding(updated)
      setSuccessMessage('Onboarding rejected')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to reject onboarding')
    } finally {
      setUpdating(false)
    }
  }

  const handleChecklistToggle = async (itemId: string, completed: boolean) => {
    if (!onboarding || !profile) return

    setUpdating(true)
    setError(null)
    try {
      const service = new OnboardingManagementService(profile)
      await service.completeChecklistItem(onboarding.id, itemId, completed)
      // Reload full onboarding with joined employee + template data
      const refreshed = await service.getOnboardingById(id!)
      setOnboarding(refreshed)
      setSuccessMessage('Checklist item updated')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to update checklist item')
    } finally {
      setUpdating(false)
    }
  }

  const getStatusColor = (status: OnboardingStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-success/10 text-success border-success/20'
      case 'in_progress':
        return 'bg-warning/10 text-warning border-warning/20'
      case 'rejected':
        return 'bg-error/10 text-error border-error/20'
      case 'pending':
      default:
        return 'bg-neutral-200 text-neutral-600 border-neutral-300'
    }
  }

  const getStatusIcon = (status: OnboardingStatus) => {
    switch (status) {
      case 'completed':
        return 'fa-check-circle'
      case 'in_progress':
        return 'fa-spinner'
      case 'rejected':
        return 'fa-times-circle'
      case 'pending':
      default:
        return 'fa-clock'
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading onboarding details...</p>
        </div>
      </div>
    )
  }

  if (!onboarding) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-exclamation-triangle text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Onboarding Not Found</h2>
          <p className="text-neutral-600 mb-4">The onboarding you're looking for doesn't exist.</p>
          <button
            onClick={() => navigate('/hrms/onboarding')}
            className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    )
  }

  const checklistItems = (onboarding.checklist_template as any)?.items || []
  const completedItems = checklistItems.filter((item: ChecklistItem) => onboarding.progress[item.id]?.completed).length
  const totalItems = checklistItems.length
  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

  const canManage = profile && (profile.role === 'organization' || (profile.role === 'hr' && onboarding.assigned_hr_id === profile.id))

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <button
            onClick={() => navigate('/hrms/onboarding')}
            className="mr-4 text-neutral-600 hover:text-neutral-900"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-check text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">
              {onboarding.employee_name || 'Onboarding Details'}
            </h1>
            <p className="text-neutral-600 text-lg">Onboarding process tracking</p>
          </div>
        </div>
        <div className={`px-4 py-2 rounded-lg border ${getStatusColor(onboarding.status)}`}>
          <i className={`fas ${getStatusIcon(onboarding.status)} mr-2`}></i>
          {onboarding.status.replace('_', ' ').toUpperCase()}
        </div>
      </div>

      {successMessage && (
        <div className="mb-6 p-4 bg-success/10 border border-success/20 rounded-lg text-success">
          <i className="fas fa-check-circle mr-2"></i>
          {successMessage}
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-error/10 border border-error/20 rounded-lg text-error">
          <i className="fas fa-exclamation-circle mr-2"></i>
          {error}
        </div>
      )}

      {/* Employee Information */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <i className="fas fa-user w-5 h-5 mr-2 text-neutral-600"></i>
          Employee Information
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-neutral-600">Name</p>
            <p className="font-medium text-neutral-900">{onboarding.employee_name || 'N/A'}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Email</p>
            <p className="font-medium text-neutral-900">{onboarding.employee_email || 'N/A'}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Phone</p>
            <p className="font-medium text-neutral-900">{onboarding.employee_phone || 'N/A'}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Department</p>
            <p className="font-medium text-neutral-900">{onboarding.department || 'N/A'}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Designation</p>
            <p className="font-medium text-neutral-900">{onboarding.designation || 'N/A'}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Date of Joining</p>
            <p className="font-medium text-neutral-900">
              {onboarding.date_of_joining
                ? new Date(onboarding.date_of_joining).toLocaleDateString()
                : 'N/A'}
            </p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Assigned HR</p>
            <p className="font-medium text-neutral-900">
              {(onboarding.assigned_hr as any)?.name || 'N/A'}
            </p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Source</p>
            <p className="font-medium text-neutral-900">
              {(onboarding.user as any)?.source || 'N/A'}
            </p>
          </div>
        </div>
      </div>

      {/* Progress Tracker */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <i className="fas fa-tasks w-5 h-5 mr-2 text-neutral-600"></i>
          Onboarding Progress
        </h2>
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-neutral-700">
              {completedItems} of {totalItems} items completed
            </span>
            <span className="text-sm font-medium text-primary">{progressPercent}%</span>
          </div>
          <div className="w-full bg-neutral-200 rounded-full h-3">
            <div
              className="bg-primary h-3 rounded-full transition-all"
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>
        </div>

        {/* Checklist Items */}
        <div className="space-y-3">
          {checklistItems.map((item: ChecklistItem) => {
            const progress = onboarding.progress[item.id]
            const isCompleted = progress?.completed || false

            return (
              <div
                key={item.id}
                className={`p-4 border rounded-lg ${
                  isCompleted ? 'bg-success/5 border-success/20' : 'bg-neutral-50 border-neutral-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isCompleted}
                        onChange={(e) => handleChecklistToggle(item.id, e.target.checked)}
                        disabled={!canManage || updating}
                        className="w-5 h-5 text-primary rounded focus:ring-primary"
                      />
                      <div className="flex-1">
                        <h3 className={`font-medium ${isCompleted ? 'text-success line-through' : 'text-neutral-900'}`}>
                          {item.title}
                        </h3>
                        {item.description && (
                          <p className="text-sm text-neutral-600 mt-1">{item.description}</p>
                        )}
                        {isCompleted && progress?.completed_at && (
                          <p className="text-xs text-neutral-500 mt-1">
                            Completed on {new Date(progress.completed_at).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Resume Preview */}
      {(onboarding.user as any)?.resume_path && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <i className="fas fa-file-pdf w-5 h-5 mr-2 text-neutral-600"></i>
            Resume
          </h2>
          <div className="p-4 bg-neutral-50 rounded-lg">
            <p className="text-sm text-neutral-600 mb-2">Resume uploaded</p>
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault()
                // TODO: Implement resume download/view
                alert('Resume preview/download functionality to be implemented')
              }}
              className="text-primary hover:text-primary-dark font-medium"
            >
              <i className="fas fa-download mr-2"></i>
              View/Download Resume
            </a>
          </div>
        </div>
      )}

      {/* Documents */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <i className="fas fa-folder w-5 h-5 mr-2 text-neutral-600"></i>
          Uploaded Documents
        </h2>
        {documents.length === 0 ? (
          <p className="text-neutral-600">No documents uploaded yet</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {documents.map((doc) => (
              <div key={doc.id} className="p-4 border border-neutral-200 rounded-lg">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h3 className="font-medium text-neutral-900">{doc.title}</h3>
                    <p className="text-sm text-neutral-600">{doc.document_type}</p>
                  </div>
                  <i className="fas fa-file text-primary text-xl"></i>
                </div>
                <p className="text-xs text-neutral-500">
                  Uploaded on {new Date(doc.created_at).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      {canManage && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <i className="fas fa-cog w-5 h-5 mr-2 text-neutral-600"></i>
            Actions
          </h2>
          <div className="flex flex-wrap gap-4">
            {onboarding.status === 'pending' && (
              <button
                onClick={handleStartOnboarding}
                disabled={updating}
                className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className="fas fa-play mr-2"></i>
                Start Onboarding
              </button>
            )}
            {onboarding.status === 'in_progress' && progressPercent === 100 && (
              <button
                onClick={handleApprove}
                disabled={updating}
                className="px-6 py-3 bg-success text-white rounded-lg hover:bg-success-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className="fas fa-check mr-2"></i>
                Approve Onboarding
              </button>
            )}
            {['pending', 'in_progress'].includes(onboarding.status) && (
              <button
                onClick={handleReject}
                disabled={updating}
                className="px-6 py-3 bg-error text-white rounded-lg hover:bg-error-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className="fas fa-times mr-2"></i>
                Reject Onboarding
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

