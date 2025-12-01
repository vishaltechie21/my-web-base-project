import { useEffect, useState } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { OffboardingService } from '../../../services/offboardingService'
import type { EmployeeOffboarding, ChecklistItem } from '../../../types/hrms'

const STATUS_BADGE: Record<string, string> = {
  pending: 'bg-warning/10 text-warning',
  in_progress: 'bg-info/10 text-info',
  completed: 'bg-success/10 text-success',
  rejected: 'bg-error/10 text-error'
}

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
      <div className="mx-auto w-full max-w-4xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">Only agents can view their offboarding status.</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading your offboarding status...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl p-6">
      <div className="mb-8">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-shield text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Offboarding Status</h1>
            <p className="text-neutral-600 text-lg">Track exit tasks assigned to you</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-error">
          <i className="fas fa-exclamation-circle mr-2"></i>
          {error}
        </div>
      )}

      {!offboarding ? (
        <div className="rounded-lg border border-neutral-200 bg-background-secondary p-8 text-center text-neutral-600">
          <p className="text-lg font-semibold text-neutral-800 mb-2">No active offboarding</p>
          <p>
            You do not have an offboarding in progress. If you believe this is an error, please contact your HR
            manager.
          </p>
        </div>
      ) : (
        <>
          <div className="bg-background-secondary border rounded-lg shadow-lg p-6 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-neutral-500 text-sm mb-1">Exit Date</p>
                <p className="text-2xl font-semibold text-neutral-900">
                  {new Date(offboarding.exit_date).toLocaleDateString()}
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold ${
                  STATUS_BADGE[offboarding.status] || 'bg-neutral-200 text-neutral-600'
                }`}
              >
                {offboarding.status.replace('_', ' ')}
              </span>
            </div>
            <p className="text-neutral-500 text-sm mt-3">{offboarding.exit_reason}</p>
            {offboarding.assigned_hr && (
              <p className="text-neutral-600 text-sm mt-4">
                Assigned HR: <span className="font-medium text-neutral-900">{offboarding.assigned_hr.name}</span> (
                {offboarding.assigned_hr.email})
              </p>
            )}
          </div>

          <div className="bg-background-secondary border rounded-lg shadow-lg p-6">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4">Checklist</h2>
            {offboarding.checklist_template?.items?.length ? (
              <div className="space-y-4">
                {offboarding.checklist_template.items.map((item: ChecklistItem) => {
                  const progress = offboarding.progress?.[item.id]
                  return (
                    <div key={item.id} className="rounded-lg border border-neutral-200 p-4 flex items-start gap-3">
                      <div
                        className={`w-6 h-6 rounded-full border flex items-center justify-center ${
                          progress?.completed ? 'bg-success border-success text-white' : 'border-neutral-300 text-primary'
                        }`}
                      >
                        <i className={`fas ${progress?.completed ? 'fa-check' : 'fa-circle'} text-xs`}></i>
                      </div>
                      <div>
                        <p className="text-neutral-900 font-medium">
                          {item.title}
                          {item.required && <span className="ml-2 text-xs text-error">Required</span>}
                        </p>
                        <p className="text-sm text-neutral-600">{item.description}</p>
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
              <p className="text-neutral-600">No checklist items assigned to this offboarding.</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}


