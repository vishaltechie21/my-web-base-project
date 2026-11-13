import { useState, useEffect } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { OnboardingManagementService } from '@hrms/onboarding/api/onboardingManagementService'
import type { OnboardingListItem, ChecklistItem } from '@hrms/types'
import Loader from '@shared/components/Loader'
import { PageBanner } from '@shared/components/ui/PageBanner'
import StatusBadge from '@shared/components/ui/StatusBadge'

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
    return <Loader />
  }

  if (!onboarding) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="w-16 h-16 bg-info/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-info-circle text-info text-2xl" aria-hidden="true"></i>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">No Onboarding Found</h2>
        <p className="text-sm sm:text-base text-neutral-600">You don't have an active onboarding process.</p>
      </div>
    )
  }

  const checklistItems = onboarding.checklist_template?.items || []
  const completedItems = checklistItems.filter((item: ChecklistItem) => onboarding.progress[item.id]?.completed).length
  const totalItems = checklistItems.length
  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="My Onboarding Status"
        titleSize="lg"
        subtitle="Track your onboarding progress"
        icon={<i className="fas fa-user-check" aria-hidden="true" />}
      />

      <div className="bg-background-secondary p-4 sm:p-6 rounded-xl shadow-sm border border-neutral-200 mb-4 sm:mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-900">Current Status</h2>
          <StatusBadge status={onboarding.status} size="md" />
        </div>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs sm:text-sm font-medium text-neutral-700">
              {completedItems} of {totalItems} items completed
            </span>
            <span className="text-xs sm:text-sm font-semibold text-primary tabular-nums">{progressPercent}%</span>
          </div>
          <div className="w-full bg-neutral-200 rounded-full h-2.5 sm:h-3">
            <div
              className="bg-primary h-2.5 sm:h-3 rounded-full transition-all"
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>
        </div>
      </div>

      <div className="bg-background-secondary p-4 sm:p-6 rounded-xl shadow-sm border border-neutral-200">
        <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-4 flex items-center gap-2">
          <i className="fas fa-tasks text-neutral-600" aria-hidden="true"></i>
          <span>Onboarding Checklist</span>
        </h2>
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
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 shrink-0 ${isCompleted ? 'text-success' : 'text-neutral-400'}`}>
                    <i className={`fas ${isCompleted ? 'fa-check-circle' : 'fa-circle'} text-lg sm:text-xl`}></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className={`text-sm sm:text-base font-medium break-words ${isCompleted ? 'text-success line-through' : 'text-neutral-900'}`}>
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="text-xs sm:text-sm text-neutral-600 mt-1 break-words">{item.description}</p>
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

