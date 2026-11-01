import { useEffect, useMemo, useState } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { unitReleaseRequestService } from '../../../services/unitReleaseRequestService'
import type { UnitReleaseRequestWithRelations } from '../../../types/unitRelease'
import { formatDate } from '../../../utils/dateFormat'

export default function AgentUnitReleaseRequests() {
  const { data: profile } = useProfile()
  const [requests, setRequests] = useState<UnitReleaseRequestWithRelations[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadData = async () => {
      if (!profile?.id) {
        return
      }
      setLoading(true)
      setError(null)

      try {
        const data = await unitReleaseRequestService.getAgentReleaseRequests(profile.id)
        setRequests(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load release requests')
      } finally {
        setLoading(false)
      }
    }

    void loadData()
  }, [profile?.id])

  const { pendingRequests, historyRequests } = useMemo(() => {
    const pending = requests.filter(request => request.status === 'requested')
    const history = requests.filter(request => request.status !== 'requested')
    return { pendingRequests: pending, historyRequests: history }
  }, [requests])

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-unlock text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Unit Release Requests</h1>
            <p className="text-neutral-600 text-lg">
              Track the units you&apos;ve requested to release and follow their status.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-error-light bg-error-light/30 p-4 text-error">
          {error}
        </div>
      )}

      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-hourglass-half text-primary mr-2"></i>
            Pending Requests
          </h2>
          {loading && (
            <span className="text-sm text-neutral-500 flex items-center">
              <i className="fas fa-spinner fa-spin mr-2"></i>
              Loading
            </span>
          )}
        </div>
        {pendingRequests.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-8 text-center text-neutral-500">
            {loading ? 'Loading your requests…' : 'No pending release requests right now.'}
          </div>
        ) : (
          <div className="space-y-4">
            {pendingRequests.map(request => {
              const projectName = request.plot?.projects?.name ?? null
              const blockName = request.plot?.blocks?.name ?? null
              return (
                <div
                  key={request.id}
                  className="bg-white border border-neutral-200 rounded-xl p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="text-lg font-semibold text-neutral-900">
                        {request.plot?.plot_number ?? request.plot_id}
                      </p>
                      <div className="flex flex-col gap-0.5 mt-1">
                        {projectName && (
                          <p className="text-sm font-medium text-neutral-700">Project: {projectName}</p>
                        )}
                        {blockName && (
                          <p className="text-sm text-neutral-600">Block/Section: {blockName}</p>
                        )}
                        <p className="text-sm text-neutral-500">
                          Lead: {request.lead?.full_name ?? request.lead_id}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm text-warning font-semibold">Pending</span>
                  </div>
                  <p className="text-neutral-700">{request.reason}</p>
                  <p className="text-xs text-neutral-500 mt-2">
                    Requested on {`${formatDate(request.requested_at)} ${new Date(request.requested_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <i className="fas fa-history text-primary mr-2"></i>
          Recent Decisions
        </h2>
        {historyRequests.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-8 text-center text-neutral-500">
            {loading ? 'Loading…' : 'No past decisions yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {historyRequests.map(request => {
              const projectName = request.plot?.projects?.name ?? null
              const blockName = request.plot?.blocks?.name ?? null
              return (
                <div
                  key={request.id}
                  className="bg-white border border-neutral-200 rounded-xl p-4 flex items-center justify-between"
                >
                  <div>
                    <p className="font-semibold text-neutral-900">
                      {request.plot?.plot_number ?? request.plot_id}
                    </p>
                    <div className="flex flex-col gap-0.5 mt-1">
                      {projectName && (
                        <p className="text-xs text-neutral-600">Project: {projectName}</p>
                      )}
                      {blockName && (
                        <p className="text-xs text-neutral-600">Block/Section: {blockName}</p>
                      )}
                      <p className="text-sm text-neutral-500">
                        {request.status === 'approved' ? 'Approved' : 'Rejected'} •{' '}
                        {request.lead?.full_name ?? request.lead_id}
                      </p>
                      {request.decision_notes && (
                        <p className="text-sm text-neutral-600 mt-1">
                          Notes: {request.decision_notes}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-xs text-neutral-500">
                    <div>
                      {(() => {
                        const baseDate = request.decided_at ?? request.requested_at
                        return `${formatDate(baseDate)} ${new Date(baseDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      })()}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

