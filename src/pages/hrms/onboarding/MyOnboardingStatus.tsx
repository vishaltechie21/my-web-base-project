import { useState, useEffect } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import type { OnboardingListItem, ChecklistItem } from '../../../types/hrms'

export default function MyOnboardingStatus() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [onboarding, setOnboarding] = useState<OnboardingListItem | null>(null)

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const service = new OnboardingManagementService(profile)
        const status = await service.getMyOnboardingStatus()
        setOnboarding(status)
      } catch (error) {
        console.error('Error loading onboarding status:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading onboarding status...</p>
        </div>
      </div>
    )
  }

  if (!onboarding) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-info/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-info-circle text-info text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">No Onboarding Found</h2>
          <p className="text-neutral-600">You don't have an active onboarding process.</p>
        </div>
      </div>
    )
  }

  const checklistItems = (onboarding.checklist_template as any)?.items || []
  const completedItems = checklistItems.filter((item: ChecklistItem) => onboarding.progress[item.id]?.completed).length
  const totalItems = checklistItems.length
  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-success/10 text-success'
      case 'in_progress':
        return 'bg-warning/10 text-warning'
      case 'rejected':
        return 'bg-error/10 text-error'
      case 'pending':
      default:
        return 'bg-neutral-200 text-neutral-600'
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-user-check text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Onboarding Status</h1>
          <p className="text-neutral-600 text-lg">Track your onboarding progress</p>
        </div>
      </div>

      {/* Status Card */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-neutral-900">Current Status</h2>
          <span className={`px-4 py-2 rounded-lg ${getStatusColor(onboarding.status)}`}>
            {onboarding.status.replace('_', ' ').toUpperCase()}
          </span>
        </div>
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
      </div>

      {/* Checklist Items */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <i className="fas fa-tasks w-5 h-5 mr-2 text-neutral-600"></i>
          Onboarding Checklist
        </h2>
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
                <div className="flex items-start gap-3">
                  <div className={`mt-1 ${isCompleted ? 'text-success' : 'text-neutral-400'}`}>
                    <i className={`fas ${isCompleted ? 'fa-check-circle' : 'fa-circle'} text-xl`}></i>
                  </div>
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
            )
          })}
        </div>
      </div>
    </div>
  )
}

