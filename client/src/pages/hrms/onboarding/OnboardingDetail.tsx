import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import { DocumentService } from '../../../services/documentService'
import Swal from 'sweetalert2'
import type { OnboardingListItem, ChecklistItem, OnboardingStatus } from '../../../types/hrms'
import type { HRMSDocument } from '../../../types/hrms'
import { formatDate } from '../../../utils/dateFormat'
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../../utils/inputSanitizers'
import Loader from '../../../components/Loader'
import {
  AlertTriangle,
  ArrowLeft,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  User,
  ClipboardList,
  FileText,
  Eye,
  Download,
  Folder,
  File,
  Settings,
  Play,
  Check,
  X,
  Key,
  Clock,
  Loader2,
  XCircle
} from 'lucide-react'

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

  const renderStatusIcon = (status: OnboardingStatus, className: string = 'w-4 h-4') => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className={`${className} text-success`} />
      case 'in_progress':
        return <Loader2 className={`${className} text-warning animate-spin`} />
      case 'rejected':
        return <XCircle className={`${className} text-error`} />
      case 'pending':
      default:
        return <Clock className={`${className} text-neutral-400`} />
    }
  }

  if (loading) {
    return <Loader />
  }

  if (!onboarding) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-8 h-8 text-error" />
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

  const checklistItems = onboarding.checklist_template?.items || []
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
            className="mr-4 text-neutral-600 hover:text-neutral-900 flex items-center"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <UserCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">
              {onboarding.employee_name || 'Onboarding Details'}
            </h1>
            <p className="text-neutral-600 text-lg">Onboarding process tracking</p>
          </div>
        </div>
        <div className={`px-4 py-2 rounded-lg border flex items-center ${getStatusColor(onboarding.status)}`}>
          <span className="mr-2">
            {renderStatusIcon(onboarding.status)}
          </span>
          {onboarding.status.replace('_', ' ').toUpperCase()}
        </div>
      </div>

      {successMessage && (
        <div className="mb-6 p-4 bg-success/10 border border-success/20 rounded-lg text-success flex items-center font-bold">
          <CheckCircle2 className="w-5 h-5 mr-2" />
          {successMessage}
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-error/10 border border-error/20 rounded-lg text-error flex items-center font-bold">
          <AlertCircle className="w-5 h-5 mr-2" />
          {error}
        </div>
      )}

      {/* Employee Information */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <User className="w-5 h-5 mr-2 text-neutral-600" />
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
          {onboarding.user?.role === 'other' && onboarding.user?.profile_type && (
            <div>
              <p className="text-sm text-neutral-600">Profile Type</p>
              <p className="font-medium text-neutral-900">{onboarding.user.profile_type}</p>
            </div>
          )}
          <div>
            <p className="text-sm text-neutral-600">Date of Joining</p>
            <p className="font-medium text-neutral-900">
              {onboarding.date_of_joining ? formatDate(onboarding.date_of_joining) : 'N/A'}
            </p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Assigned HR</p>
            <p className="font-medium text-neutral-900">
              {onboarding.assigned_hr?.name || 'N/A'}
            </p>
          </div>
          <div>
            <p className="text-sm text-neutral-600">Source</p>
            <p className="font-medium text-neutral-900">
              {onboarding.user?.source || 'N/A'}
            </p>
          </div>
        </div>
      </div>

      {/* Progress Tracker */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <ClipboardList className="w-5 h-5 mr-2 text-neutral-600" />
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
                            Completed on {`${formatDate(progress.completed_at)} ${new Date(progress.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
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
      {onboarding.user?.resume_path && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <FileText className="w-5 h-5 mr-2 text-neutral-600" />
            Resume
          </h2>
          <div className="p-4 bg-neutral-50 rounded-lg">
            <p className="text-sm text-neutral-600 mb-3">Resume uploaded</p>
            <div className="flex gap-3">
              <button
                onClick={async () => {
                  if (!profile || !onboarding.user?.resume_path) return
                  try {
                    setUpdating(true)
                    setError(null)
                    const documentService = new DocumentService(profile)
                    
                    // Get document data URL for preview
                    const dataUrl = await documentService.getDocumentDataUrl(onboarding.user.resume_path)
                    
                    // Open in new tab for viewing (PDF viewer)
                    const newWindow = window.open('', '_blank')
                    if (newWindow) {
                      newWindow.document.write(`
                        <html>
                          <head>
                            <title>Resume Preview</title>
                            <style>
                              body { margin: 0; padding: 0; }
                              iframe { width: 100%; height: 100vh; border: none; }
                            </style>
                          </head>
                          <body>
                            <iframe src="${dataUrl}" type="application/pdf"></iframe>
                          </body>
                        </html>
                      `)
                      newWindow.document.close()
                    }
                  } catch (error) {
                    console.error('Error viewing resume:', error)
                    setError(error instanceof Error ? error.message : 'Failed to view resume')
                  } finally {
                    setUpdating(false)
                  }
                }}
                disabled={updating}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <Eye className="w-4 h-4 mr-2" />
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
                className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <Download className="w-4 h-4 mr-2" />
                Download Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Documents */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <Folder className="w-5 h-5 mr-2 text-neutral-600" />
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
                  <File className="w-6 h-6 text-primary" />
                </div>
                <p className="text-xs text-neutral-500">
                  Uploaded on {formatDate(doc.created_at)}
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
            <Settings className="w-5 h-5 mr-2 text-neutral-600" />
            Actions
          </h2>
          <div className="flex flex-wrap gap-4">
            {onboarding.status === 'pending' && (
              <button
                onClick={handleStartOnboarding}
                disabled={updating}
                className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <Play className="w-4 h-4 mr-2" />
                Start Onboarding
              </button>
            )}
            {onboarding.status === 'in_progress' && progressPercent === 100 && (
              <button
                onClick={handleApprove}
                disabled={updating}
                className="px-6 py-3 bg-success text-white rounded-lg hover:bg-success-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <Check className="w-4 h-4 mr-2" />
                Approve Onboarding
              </button>
            )}
            {['pending', 'in_progress'].includes(onboarding.status) && (
              <button
                onClick={handleReject}
                disabled={updating}
                className="px-6 py-3 bg-error text-white rounded-lg hover:bg-error-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <X className="w-4 h-4 mr-2" />
                Reject Onboarding
              </button>
            )}
            <button
              onClick={handleResetPassword}
              disabled={updating}
              className="px-6 py-3 bg-warning text-white rounded-lg hover:bg-warning-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center font-bold"
            >
              <Key className="w-4 h-4 mr-2" />
              Set/Reset Password
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

