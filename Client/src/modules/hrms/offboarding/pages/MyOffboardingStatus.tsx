import { useEffect, useState } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { OffboardingService } from '@hrms/offboarding/api/offboardingService'
import type { EmployeeOffboarding, ChecklistItem } from '@hrms/types'
import Loader from '@shared/components/Loader'
import { PageBanner } from '@shared/components/ui/PageBanner'
import StatusBadge from '@shared/components/ui/StatusBadge'

export default function MyOffboardingStatus() {
  const { data: profile } = useProfile()
  const [offboarding, setOffboarding] = useState<EmployeeOffboarding | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadStatus = async () => {
      setLoading(true)
      setError(null)
      try {
        const record = await OffboardingService.getMyOffboarding()
        setOffboarding(record)
      } catch (err) {
        console.error('Error loading offboarding status:', err)
        setError(err instanceof Error ? err.message : 'Failed to load offboarding status')
      } finally {
        setLoading(false)
      }
    }

    loadStatus()
  }, [])

  if (!profile || profile.role !== 'agent') {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-ban text-error text-2xl" aria-hidden="true"></i>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
        <p className="text-sm sm:text-base text-neutral-600">Only agents can view their offboarding status.</p>
      </div>
    )
  }

  if (loading) {
    return <Loader />
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="My Offboarding Status"
        titleSize="lg"
        subtitle="Track exit tasks assigned to you"
        icon={<i className="fas fa-user-shield" aria-hidden="true" />}
      />

      {error && (
        <div className="mb-4 sm:mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-sm text-error">
          <i className="fas fa-exclamation-circle mr-2" aria-hidden="true"></i>
          {error}
        </div>
      )}

      {!offboarding ? (
        <div className="rounded-xl border border-neutral-200 bg-background-secondary p-6 sm:p-8 text-center text-neutral-600 shadow-sm">
          <p className="text-base sm:text-lg font-semibold text-neutral-800 mb-2">No active offboarding</p>
          <p className="text-sm sm:text-base">
            You do not have an offboarding in progress. If you believe this is an error, please contact your HR
            manager.
          </p>
        </div>
      ) : (
        <>
          <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-sm p-4 sm:p-6 mb-4 sm:mb-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-neutral-500 text-xs sm:text-sm mb-1">Exit Date</p>
                <p className="text-lg sm:text-2xl font-semibold text-neutral-900">
                  {new Date(offboarding.exit_date).toLocaleDateString()}
                </p>
              </div>
              <StatusBadge status={offboarding.status} size="md" />
            </div>
            {offboarding.exit_reason && (
              <p className="text-neutral-500 text-xs sm:text-sm mt-3 break-words">{offboarding.exit_reason}</p>
            )}
            {offboarding.assigned_hr && (
              <p className="text-neutral-600 text-xs sm:text-sm mt-3 sm:mt-4 break-words">
                Assigned HR:{' '}
                <span className="font-medium text-neutral-900">{offboarding.assigned_hr.name}</span>{' '}
                <span className="break-all">({offboarding.assigned_hr.email})</span>
              </p>
            )}
          </div>

          <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-sm p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-4">Checklist</h2>
            {offboarding.checklist_template?.items?.length ? (
              <div className="space-y-3">
                {offboarding.checklist_template.items.map((item: ChecklistItem) => {
                  const progress = offboarding.progress?.[item.id]
                  const isCompleted = Boolean(progress?.completed)
                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-3 sm:p-4 flex items-start gap-3 ${
                        isCompleted ? 'bg-success/5 border-success/20' : 'bg-white border-neutral-200'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 mt-0.5 shrink-0 rounded-full border flex items-center justify-center ${
                          isCompleted ? 'bg-success border-success text-white' : 'border-neutral-300 text-primary'
                        }`}
                      >
                        <i className={`fas ${isCompleted ? 'fa-check' : 'fa-circle'} text-xs`}></i>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-base text-neutral-900 font-medium break-words">
                          {item.title}
                          {item.required && <span className="ml-2 text-xs text-error font-normal">Required</span>}
                        </p>
                        {item.description && (
                          <p className="text-xs sm:text-sm text-neutral-600 mt-0.5 break-words">{item.description}</p>
                        )}
                        {progress?.completed_at && (
                          <p className="text-xs text-neutral-500 mt-1">
                            Completed on {new Date(progress.completed_at).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-neutral-600">No checklist items assigned to this offboarding.</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

