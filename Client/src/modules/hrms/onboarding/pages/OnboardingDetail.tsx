import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { OnboardingManagementService } from '@hrms/onboarding/api/onboardingManagementService'
import { DocumentService } from '@shared/api/documentService'
import Swal from 'sweetalert2'
import type { OnboardingListItem, ChecklistItem, OnboardingStatus } from '@hrms/types'
import type { HRMSDocument } from '@hrms/types'
import { formatDate } from '@shared/utils/dateFormat'
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '@shared/utils/inputSanitizers'
import Loader from '@shared/components/Loader'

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

    const employeeEmail = onboarding.employee_email || onboarding.user?.email || 'the employee'

    const { value: formValues } = await Swal.fire({
      title: 'Approve Onboarding',
      html: `
        <div class="text-left">
          <p class="mb-4 text-sm text-neutral-600">Set a password for ${employeeEmail} to activate their account.</p>
          <div class="mb-4">
            <label class="block text-sm font-medium text-neutral-700 mb-2">Password</label>
            <input
              id="swal-password"
              type="password"
              class="swal2-input w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Enter password (${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters)"
              minlength="${MIN_PASSWORD_LENGTH}"
              maxlength="${MAX_PASSWORD_LENGTH}"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-neutral-700 mb-2">Confirm Password</label>
            <input
              id="swal-confirm-password"
              type="password"
              class="swal2-input w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Confirm password"
              minlength="${MIN_PASSWORD_LENGTH}"
              maxlength="${MAX_PASSWORD_LENGTH}"
            />
          </div>
          <p class="text-xs text-neutral-500 mt-3">Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.</p>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Approve & Activate',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#10b981',
      width: '500px',
      preConfirm: () => {
        const password = (document.getElementById('swal-password') as HTMLInputElement)?.value
        const confirmPassword = (document.getElementById('swal-confirm-password') as HTMLInputElement)?.value

        if (!password || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
          Swal.showValidationMessage(`Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`)
          return false
        }

        if (password !== confirmPassword) {
          Swal.showValidationMessage('Passwords do not match')
          return false
        }

        return password
      }
    })

    if (!formValues) {
      return
    }

    setUpdating(true)
    setError(null)
    try {
      const service = new OnboardingManagementService(profile)
      await service.approveOnboarding(onboarding.id, formValues)
      
      // Reload data
      const updated = await service.getOnboardingById(id!)
      setOnboarding(updated)
      
      await Swal.fire({
        title: 'Onboarding Approved!',
        text: `Employee has been activated. They can now login with the password you set.`,
        icon: 'success',
        confirmButtonText: 'OK',
        confirmButtonColor: '#10b981'
      })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to approve onboarding')
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to approve onboarding',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setUpdating(false)
    }
  }

  const handleReject = async () => {
    if (!onboarding || !profile) return

    const { value: reason, isConfirmed } = await Swal.fire({
      title: 'Reject Onboarding',
      text: 'Please provide a reason for rejection:',
      input: 'textarea',
      inputPlaceholder: 'Enter rejection reason...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Reject Onboarding',
      cancelButtonText: 'Cancel',
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return 'You need to write a reason to reject the onboarding!'
        }
        return null
      }
    })

    if (!isConfirmed || !reason) return

    setUpdating(true)
    setError(null)
    try {
      const service = new OnboardingManagementService(profile)
      await service.rejectOnboarding(onboarding.id, reason)
      // Reload data
      const updated = await service.getOnboardingById(id!)
      setOnboarding(updated)
      setSuccessMessage('Onboarding rejected')
      
      await Swal.fire(
        'Rejected!',
        'The onboarding has been successfully rejected.',
        'success'
      )
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to reject onboarding')
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to reject onboarding',
        icon: 'error'
      })
    } finally {
      setUpdating(false)
    }
  }

  const handleResetPassword = async () => {
    if (!onboarding || !profile) return

    const employeeEmail = onboarding.employee_email || onboarding.user?.email || 'the employee'

    const { value: formValues } = await Swal.fire({
      title: 'Set/Reset Password',
      html: `
        <div class="text-left">
          <p class="mb-4 text-sm text-neutral-600">Set a new password for ${employeeEmail}</p>
          <div class="mb-4">
            <label class="block text-sm font-medium text-neutral-700 mb-2">New Password</label>
            <input
              id="swal-password"
              type="password"
              class="swal2-input w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Enter new password (${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters)"
              minlength="${MIN_PASSWORD_LENGTH}"
              maxlength="${MAX_PASSWORD_LENGTH}"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-neutral-700 mb-2">Confirm Password</label>
            <input
              id="swal-confirm-password"
              type="password"
              class="swal2-input w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Confirm new password"
              minlength="${MIN_PASSWORD_LENGTH}"
              maxlength="${MAX_PASSWORD_LENGTH}"
            />
          </div>
          <p class="text-xs text-neutral-500 mt-3">Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.</p>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Set Password',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#f59e0b',
      width: '500px',
      preConfirm: () => {
        const password = (document.getElementById('swal-password') as HTMLInputElement)?.value
        const confirmPassword = (document.getElementById('swal-confirm-password') as HTMLInputElement)?.value

        if (!password || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
          Swal.showValidationMessage(`Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`)
          return false
        }

        if (password !== confirmPassword) {
          Swal.showValidationMessage('Passwords do not match')
          return false
        }

        return password
      }
    })

    if (!formValues) {
      return
    }

    setUpdating(true)
    setError(null)

    const showLoading = () =>
      Swal.fire({
        title: 'Setting Password...',
        text: 'Please wait while we update the employee password.',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

    try {
      showLoading()
      const service = new OnboardingManagementService(profile)
      await service.resetEmployeePassword(onboarding.user_id, formValues)
      Swal.close()

      setSuccessMessage(`Password updated for ${employeeEmail}`)
      await Swal.fire({
        title: 'Password Set Successfully!',
        text: `Password has been set for ${employeeEmail}. The employee can now login with this password.`,
        icon: 'success',
        confirmButtonText: 'OK',
        confirmButtonColor: '#10b981'
      })
    } catch (error) {
      Swal.close()
      setError(error instanceof Error ? error.message : 'Failed to set password')
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to set password',
        icon: 'error',
        confirmButtonText: 'OK'
      })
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
    return <Loader />
  }

  if (!onboarding) {
    return (
      <div className="mx-auto w-full max-w-7xl py-10 px-2 sm:p-6">
        <div className="text-center py-8 sm:py-12">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-exclamation-triangle text-error text-xl sm:text-2xl"></i>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">Onboarding Not Found</h2>
          <p className="text-sm sm:text-base text-neutral-600 mb-4">The onboarding you're looking for doesn't exist.</p>
          <button
            onClick={() => navigate('/hrms/onboarding')}
            className="w-full sm:w-auto px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors text-sm font-medium cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    )
  }

  const checklistItems = onboarding.checklist_template?.items || []
  const completedItems = checklistItems.filter((item: ChecklistItem) => onboarding.progress[item.id]?.completed).length
  const totalItems = checklistItems.length
  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

  const canManage = profile && (['administrator', 'organization'].includes(profile.role) || (profile.role === 'hr' && onboarding.assigned_hr_id === profile.id))

  return (
    <div className="mx-auto w-full max-w-7xl pb-6 pt-2 sm:pt-4">
      
      <div className="mb-5 sm:mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/hrms/onboarding')}
            aria-label="Back to onboarding dashboard"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
          >
            <i className="fas fa-arrow-left text-lg"></i>
          </button>
          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary rounded-xl flex items-center justify-center shrink-0 shadow-lg">
            <i className="fas fa-user-check text-white text-lg sm:text-xl"></i>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-3xl lg:text-4xl font-bold text-neutral-800 truncate">
              {onboarding.employee_name || onboarding.user?.name || 'Onboarding Details'}
            </h1>
            <p className="text-xs sm:text-base text-neutral-600 mt-0.5">Onboarding process tracking</p>
          </div>
        </div>
        <div className={`self-start sm:self-auto shrink-0 inline-flex items-center px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg border text-xs sm:text-sm font-semibold ${getStatusColor(onboarding.status)}`}>
          <i className={`fas ${getStatusIcon(onboarding.status)} mr-1.5 sm:mr-2`}></i>
          {onboarding.status.replace('_', ' ').toUpperCase()}
        </div>
      </div>

      {successMessage && (
        <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-success/10 border border-success/20 rounded-lg text-sm text-success">
          <i className="fas fa-check-circle mr-2"></i>
          {successMessage}
        </div>
      )}

      {error && (
        <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-error/10 border border-error/20 rounded-lg text-sm text-error">
          <i className="fas fa-exclamation-circle mr-2"></i>
          {error}
        </div>
      )}

      
      <div className="bg-background-secondary p-4 sm:p-6 rounded-xl shadow-sm border border-neutral-200 mb-4 sm:mb-6">
        <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-3 sm:mb-4 flex items-center">
          <i className="fas fa-user w-5 h-5 mr-2 text-neutral-600"></i>
          Employee Information
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-neutral-500">Name</p>
            <p className="font-medium text-sm sm:text-base text-neutral-900 break-words">{onboarding.employee_name || onboarding.user?.name || 'N/A'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-neutral-500">Email</p>
            <p className="font-medium text-sm sm:text-base text-neutral-900 break-all">{onboarding.employee_email || onboarding.user?.email || 'N/A'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-neutral-500">Phone</p>
            <p className="font-medium text-sm sm:text-base text-neutral-900 break-words">{onboarding.employee_phone || onboarding.user?.phone || 'N/A'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-neutral-500">Department</p>
            <p className="font-medium text-sm sm:text-base text-neutral-900 capitalize break-words">{onboarding.department || onboarding.user?.department || 'N/A'}</p>
          </div>
          {onboarding.user?.role === 'other' && onboarding.user?.profile_type && (
            <div className="min-w-0">
              <p className="text-xs sm:text-sm text-neutral-500">Designation</p>
              <p className="font-medium text-sm sm:text-base text-neutral-900 break-words">{onboarding.user.profile_type}</p>
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-neutral-500">Date of Joining</p>
            <p className="font-medium text-sm sm:text-base text-neutral-900">
              {onboarding.date_of_joining ? formatDate(onboarding.date_of_joining) : 
               onboarding.user?.date_of_joining ? formatDate(onboarding.user.date_of_joining) : 'N/A'}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-neutral-500">Assigned HR</p>
            <p className="font-medium text-sm sm:text-base text-neutral-900 break-words">
              {onboarding.assigned_hr?.name || 'N/A'}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-neutral-500">Source</p>
            <p className="font-medium text-sm sm:text-base text-neutral-900 capitalize">
              {onboarding.user?.source || 'N/A'}
            </p>
          </div>
        </div>
      </div>

      
      <div className="bg-background-secondary p-4 sm:p-6 rounded-xl shadow-sm border border-neutral-200 mb-4 sm:mb-6">
        <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-3 sm:mb-4 flex items-center">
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

        
        <div className="space-y-3">
          {checklistItems.map((item: ChecklistItem) => {
            const progress = onboarding.progress[item.id]
            const isCompleted = progress?.completed || false

            return (
              <div
                key={item.id}
                className={`p-3 sm:p-4 border rounded-lg ${
                  isCompleted ? 'bg-success/5 border-success/20' : 'bg-neutral-50 border-neutral-200'
                }`}
              >
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCompleted}
                    onChange={(e) => handleChecklistToggle(item.id, e.target.checked)}
                    disabled={!canManage || updating}
                    className="w-5 h-5 mt-0.5 shrink-0 text-primary rounded focus:ring-primary cursor-pointer disabled:cursor-not-allowed"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className={`text-sm sm:text-base font-medium break-words ${isCompleted ? 'text-success line-through' : 'text-neutral-900'}`}>
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="text-xs sm:text-sm text-neutral-600 mt-1 break-words">{item.description}</p>
                    )}
                    {isCompleted && progress?.completed_at && (
                      <p className="text-[11px] sm:text-xs text-neutral-500 mt-1">
                        Completed on {`${formatDate(progress.completed_at)} ${new Date(progress.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                      </p>
                    )}
                  </div>
                </label>
              </div>
            )
          })}
        </div>
      </div>

      
      {onboarding.user?.resume_path && (
        <div className="bg-background-secondary p-4 sm:p-6 rounded-xl shadow-sm border border-neutral-200 mb-4 sm:mb-6">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-3 sm:mb-4 flex items-center">
            <i className="fas fa-file-pdf w-5 h-5 mr-2 text-neutral-600"></i>
            Resume
          </h2>
          <div className="p-3 sm:p-4 bg-neutral-50 rounded-lg">
            <p className="text-xs sm:text-sm text-neutral-600 mb-3">Resume uploaded</p>
            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
              <button
                onClick={async () => {
                  if (!profile || !onboarding.user?.resume_path) return
                  try {
                    setUpdating(true)
                    setError(null)
                    const documentService = new DocumentService(profile)
                    
                    const resumeUrl = await documentService.getDocumentDataUrl(onboarding.user.resume_path)
                    const allDocs = await documentService.getDocuments(onboarding.user_id)
                    const resumeDoc = allDocs.find((doc: HRMSDocument) => doc.id === onboarding.user?.resume_path)
                    
                    const { previewDocument } = await import('@hrms/documents/utils/documentPreview')
                    await previewDocument(
                      resumeUrl, 
                      resumeDoc?.mime_type || 'application/pdf', 
                      resumeDoc?.title || resumeDoc?.file_name || 'Resume Preview'
                    )
                  } catch (error) {
                    console.error('Error viewing resume:', error)
                    setError(error instanceof Error ? error.message : 'Failed to view resume')
                  } finally {
                    setUpdating(false)
                  }
                }}
                disabled={updating}
                className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2.5 sm:py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-eye mr-2"></i>
                View Resume
              </button>
              <button
                onClick={async () => {
                  if (!profile || !onboarding.user?.resume_path) return
                  try {
                    setUpdating(true)
                    setError(null)
                    const documentService = new DocumentService(profile)
                    
                    // Get document metadata for filename first
                    const documents = await documentService.getDocuments(onboarding.user_id)
                    const resumeDoc = documents.find((doc: HRMSDocument) => doc.id === onboarding.user?.resume_path)
                    const fileName = resumeDoc?.file_name || `resume_${onboarding.employee_name || 'employee'}.pdf`
                    
                    // Download document
                    if (!onboarding.user?.resume_path) {
                      throw new Error('Resume path not found')
                    }
                    const blob = await documentService.downloadDocument(onboarding.user.resume_path)
                    
                    // Create download link
                    const url = window.URL.createObjectURL(blob)
                    const link = document.createElement('a')
                    link.href = url
                    link.download = fileName
                    document.body.appendChild(link)
                    link.click()
                    document.body.removeChild(link)
                    window.URL.revokeObjectURL(url)
                    
                    setSuccessMessage('Resume downloaded successfully')
                  } catch (error) {
                    console.error('Error downloading resume:', error)
                    setError(error instanceof Error ? error.message : 'Failed to download resume')
                  } finally {
                    setUpdating(false)
                  }
                }}
                disabled={updating}
                className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2.5 sm:py-2 bg-success text-white text-sm font-medium rounded-lg hover:bg-success-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-download mr-2"></i>
                Download Resume
              </button>
            </div>
          </div>
        </div>
      )}

      
      <div className="bg-background-secondary p-4 sm:p-6 rounded-xl shadow-sm border border-neutral-200 mb-4 sm:mb-6">
        <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-3 sm:mb-4 flex items-center">
          <i className="fas fa-folder w-5 h-5 mr-2 text-neutral-600"></i>
          Uploaded Documents
        </h2>
        {documents.length === 0 ? (
          <p className="text-sm text-neutral-600">No documents uploaded yet</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {documents.map((doc) => (
              <div key={doc.id} className="p-3 sm:p-4 border border-neutral-200 rounded-lg min-w-0">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-sm sm:text-base text-neutral-900 truncate">{doc.title}</h3>
                    <p className="text-xs sm:text-sm text-neutral-600 truncate">{doc.document_type}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <i className="fas fa-file text-primary text-lg sm:text-xl"></i>
                    <button
                      onClick={async () => {
                        if (!profile) return
                        try {
                          const docService = new DocumentService(profile)
                          const dataUrl = await docService.getDocumentDataUrl(doc.id)
                          const { previewDocument } = await import('@hrms/documents/utils/documentPreview')
                          await previewDocument(dataUrl, doc.mime_type, doc.title || doc.file_name || 'Document Preview')
                        } catch (error) {
                          console.error('Error previewing:', error)
                          Swal.fire({
                            title: 'Preview Failed',
                            text: 'Could not load document preview.',
                            icon: 'error'
                          })
                        }
                      }}
                      className="text-xs px-2.5 py-1 bg-primary/10 text-primary rounded hover:bg-primary hover:text-white transition-colors cursor-pointer"
                    >
                      <i className="fas fa-eye mr-1"></i>
                      View
                    </button>
                  </div>
                </div>
                <p className="text-xs text-neutral-500">
                  Uploaded on {formatDate(doc.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      
      {canManage && (
        <div className="bg-background-secondary p-4 sm:p-6 rounded-xl shadow-sm border border-neutral-200">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-3 sm:mb-4 flex items-center">
            <i className="fas fa-cog w-5 h-5 mr-2 text-neutral-600"></i>
            Actions
          </h2>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
            {onboarding.status === 'pending' && (
              <button
                onClick={handleStartOnboarding}
                disabled={updating}
                className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 sm:py-3 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-play mr-2"></i>
                Start Onboarding
              </button>
            )}
            {onboarding.status === 'in_progress' && progressPercent === 100 && (
              <button
                onClick={handleApprove}
                disabled={updating}
                className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 sm:py-3 bg-success text-white text-sm font-medium rounded-lg hover:bg-success-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-check mr-2"></i>
                Approve Onboarding
              </button>
            )}
            {['pending', 'in_progress'].includes(onboarding.status) && (
              <button
                onClick={handleReject}
                disabled={updating}
                className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 sm:py-3 bg-error text-white text-sm font-medium rounded-lg hover:bg-error-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-times mr-2"></i>
                Reject Onboarding
              </button>
            )}
            <button
              onClick={handleResetPassword}
              disabled={updating}
              className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 sm:py-3 bg-warning text-white text-sm font-medium rounded-lg hover:bg-warning-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <i className="fas fa-key mr-2"></i>
              Set/Reset Password
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

