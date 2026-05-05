import { useState, useEffect, useCallback, useMemo } from 'react'
import { type UserActivityLog } from '../../services/sessionManagementService'
import { useSocketContext } from '../../hooks/useSocketContext'
import { toast } from 'sonner'
import { formatDate } from '../../utils/dateFormat'
import { useSearchParams, NavLink } from 'react-router-dom'

export default function ActivityLogsPage() {
  const [searchParams] = useSearchParams()
  const filterSessionId = searchParams.get('session_id')
  const filterUserId = searchParams.get('user_id')

  const [logs, setLogs] = useState<UserActivityLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalLogs, setTotalLogs] = useState(0)
  const [selectedLog, setSelectedLog] = useState<UserActivityLog | null>(null)
  const itemsPerPage = 20

  const { socket, isConnected } = useSocketContext()

  const getAvatarColor = (name: string) => {
    const colors = [
      'linear-gradient(135deg, #6366f1, #4338ca)', // Indigo
      'linear-gradient(135deg, #3b82f6, #1d4ed8)', // Blue
      'linear-gradient(135deg, #10b981, #047857)', // Emerald
      'linear-gradient(135deg, #f59e0b, #b45309)', // Amber
      'linear-gradient(135deg, #ef4444, #b91c1c)', // Red
      'linear-gradient(135deg, #8b5cf6, #6d28d9)', // Violet
    ]
    let hash = 0
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash)
    }
    return colors[Math.abs(hash) % colors.length]
  }

  const fetchLogs = useCallback(async () => {
    if (!socket || !isConnected) {
      toast.error('WebSocket not connected. Please wait...')
      return
    }

    setIsLoading(true)
    try {
      const params = {
        user_id: filterUserId || undefined,
        session_id: filterSessionId || undefined,
        limit: itemsPerPage,
        offset: (currentPage - 1) * itemsPerPage
      }

      // Use Socket.IO acknowledgement callback to get the response
      socket.emit('get-activity-logs', params, (response: any) => {
        if (response?.success) {
          setLogs(response.data || [])
          setTotalLogs(response.total || 0)
        } else {
          toast.error(response?.error || 'Failed to fetch activity logs')
        }
        setIsLoading(false)
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'An error occurred while fetching logs')
      setIsLoading(false)
    }
  }, [currentPage, filterUserId, filterSessionId, socket, isConnected])

  useEffect(() => {
    if (socket && isConnected) {
      fetchLogs()
    }
  }, [fetchLogs, socket, isConnected])

  const filteredLogs = useMemo(() => {
    if (!searchTerm) return logs
    const term = searchTerm.toLowerCase()
    return logs.filter(log =>
      log.profiles?.name?.toLowerCase().includes(term) ||
      log.activity_name?.toLowerCase().includes(term) ||
      log.activity_type?.toLowerCase().includes(term) ||
      log.ip_address?.toLowerCase().includes(term)
    )
  }, [logs, searchTerm])

  const totalPages = Math.ceil(totalLogs / itemsPerPage)

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'page_view': return 'fa-eye text-blue-500'
      case 'action': return 'fa-mouse-pointer text-emerald-500'
      case 'login': return 'fa-sign-in-alt text-teal-500'
      case 'logout': return 'fa-sign-out-alt text-rose-500'
      case 'error': return 'fa-exclamation-triangle text-amber-500'
      default: return 'fa-info-circle text-slate-400'
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4">
      {/* HEADER MATCHING ACTIVE SESSIONS */}
      <div className="flex justify-between items-start sm:items-center">
        <div className="mb-6 sm:mb-8">
          <div className="flex items-center gap-4 mb-2">
            <div className="flex h-12 w-12 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-primary shadow-lg">
              <i className="fas fa-list-ul text-lg sm:text-2xl text-white" aria-hidden></i>
            </div>
            <h1 className="text-3xl font-bold text-[var(--color-text)]">Activity Logs</h1>
          </div>
          <p className="text-[var(--color-text-secondary)] text-sm lg:text-base">
            Audit trail for user actions and system events.
            {filterSessionId && <span className="ml-2 px-2 py-0.5 bg-[var(--color-primary)]/10 text-[var(--color-primary)] rounded text-xs font-bold uppercase">Session: {filterSessionId.slice(0, 8)}</span>}
          </p>
        </div>
        <NavLink
          to="/active-sessions"
          className="flex items-center gap-3 px-5 py-2.5 rounded-xl border border-[var(--color-primary)]/20 bg-[var(--color-primary)]/5 text-sm font-bold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:border-[var(--color-primary)] hover:shadow-lg hover:shadow-[var(--color-primary)]/20 transition-all duration-300 group shadow-sm active:scale-95"
        >
          <i className="fas fa-arrow-left text-xs group-hover:-translate-x-1 group-hover:!text-white transition-all duration-300"></i>
          <span className="group-hover:!text-white transition-colors duration-300">Back to Sessions</span>
        </NavLink>
      </div>

      <div className="bg-[var(--color-surface)] rounded-xl border border-[var(--color-border)] shadow-sm overflow-hidden">
        <div className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--color-border)]">
          <h2 className="text-xl font-semibold text-[var(--color-text)] flex items-center">
            <i className="fas fa-history text-[var(--color-text-secondary)] mr-2"></i>
            User Activity
            <span className="ml-3 text-xs px-2.5 py-1 bg-neutral-100 rounded-full text-neutral-500 font-bold uppercase tracking-wider">{totalLogs} Records</span>
          </h2>
          <div className="flex items-center gap-4">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" aria-hidden></i>
              <input
                type="text"
                placeholder="Search logs..."
                className="pl-10 pr-4 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg text-sm w-full md:w-64 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <button
              onClick={() => { setCurrentPage(1); fetchLogs(); }}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-[var(--color-border)] rounded-lg text-sm font-bold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white transition-all duration-300 shadow-sm hover:shadow-md active:scale-95 cursor-pointer group"
            >
              <i className={`fas fa-sync-alt ${isLoading ? 'animate-spin' : 'group-hover:rotate-180'} transition-transform duration-500`}></i>
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* TABLE MATCHING ACTIVE SESSIONS THEME */}
        <div className="w-full overflow-x-auto shadow-sm rounded-xl border border-[var(--color-border)]">
          <table className="min-w-[1200px] w-full border-collapse">
            <thead>
              <tr className="bg-[var(--color-background)] border-b border-[var(--color-border)]">
                <th className="px-8 py-5 text-xs sm:text-sm font-bold text-[var(--color-text)] uppercase tracking-wider text-center">User</th>
                <th className="px-8 py-5 text-xs sm:text-sm font-bold text-[var(--color-text)] uppercase tracking-wider text-center">Activity</th>
                <th className="px-8 py-5 text-xs sm:text-sm font-bold text-[var(--color-text)] uppercase tracking-wider text-center">Type</th>
                <th className="px-8 py-5 text-xs sm:text-sm font-bold text-[var(--color-text)] uppercase tracking-wider text-center">IP / Network</th>
                <th className="px-8 py-5 text-xs sm:text-sm font-bold text-[var(--color-text)] uppercase tracking-wider text-center">Time</th>
                <th className="px-8 py-5 text-xs sm:text-sm font-bold text-[var(--color-text)] uppercase tracking-wider text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)] bg-white">
              {isLoading && logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-8 py-20 text-center">
                    <div className="flex justify-center items-center">
                      <i className="fas fa-spinner fa-spin text-[var(--color-primary)] text-3xl"></i>
                    </div>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-8 py-20 text-center text-[var(--color-text-secondary)]">
                    <div className="flex flex-col items-center gap-2">
                      <i className="fas fa-list text-neutral-300 text-4xl"></i>
                      <p>No activity records found</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-neutral-50/80 transition-all duration-200">
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center text-center">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center mb-2 text-white text-xs font-bold shadow-md"
                          style={{ background: getAvatarColor(log.profiles?.name || 'U') }}
                        >
                          {(() => {
                            const names = (log.profiles?.name || 'U').split(' ');
                            if (names.length >= 2) return (names[0][0] + names[names.length - 1][0]).toUpperCase();
                            return names[0].substring(0, 2).toUpperCase();
                          })()}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[var(--color-text)] leading-none mb-1">{log.profiles?.name || 'Unknown'}</div>
                          <div className="text-[10px] text-[var(--color-text-secondary)] font-bold uppercase">{log.profiles?.role}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex items-center justify-center gap-3">
                        <div className="w-10 h-10 bg-neutral-50 rounded-xl flex items-center justify-center border border-gray-100 group-hover:bg-white transition-all shadow-sm flex-shrink-0">
                          <i className={`fas ${getActivityIcon(log.activity_type).split(' ')[0]} ${getActivityIcon(log.activity_type).split(' ')[1]} text-sm`}></i>
                        </div>
                        <div className="text-sm font-bold text-[var(--color-text)] text-left leading-tight max-w-[220px] truncate-2-lines">
                          {log.activity_name?.replace(/_/g, ' ')}
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${log.activity_type === 'page_view' ? 'bg-blue-50 text-blue-600 border-blue-100' :
                          log.activity_type === 'action' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                            'bg-neutral-50 text-neutral-500 border-neutral-200'
                          }`}>
                          {log.activity_type.toUpperCase().replace('_', ' ')}
                        </span>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        <span className="text-[11px] font-mono font-bold text-[var(--color-text-secondary)] bg-neutral-100 px-2 py-0.5 rounded">
                          {log.ip_address || 'N/A'}
                        </span>
                        <span className="text-[10px] text-neutral-400 truncate max-w-[120px] mt-1 italic" title={log.user_agent || ''}>{log.user_agent}</span>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        <div className="text-sm font-bold text-[var(--color-text)] leading-none mb-1.5">{formatDate(log.created_at)}</div>
                        <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-[10px] font-bold border border-[var(--color-primary)]/20 shadow-sm">
                          {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        {log.details && Object.keys(log.details).length > 0 ? (
                          <button
                            onClick={() => setSelectedLog(log)}
                            className="w-9 h-9 flex items-center justify-center text-[var(--color-primary)] bg-white hover:bg-[var(--color-primary)] hover:text-white transition-all rounded-full border border-[var(--color-primary)]/20 shadow-sm cursor-pointer active:scale-95"
                            title="View Information"
                          >
                            <i className="fas fa-info-circle text-sm"></i>
                          </button>
                        ) : (
                          <span className="text-neutral-200">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION MATCHING THEME */}
        {totalPages > 1 && (
          <div className="px-8 py-5 flex items-center justify-between border-t border-[var(--color-border)] bg-gray-50/30">
            <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="px-4 py-2 border border-neutral-300 rounded-xl text-xs font-bold hover:bg-white disabled:opacity-30 cursor-pointer shadow-sm transition-all active:scale-95"
              >
                Previous
              </button>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className="px-4 py-2 border border-neutral-300 rounded-xl text-xs font-bold hover:bg-white disabled:opacity-30 cursor-pointer shadow-sm transition-all active:scale-95"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* PREMIUM INFORMATION MODAL */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/40 backdrop-blur-md transition-all duration-300">
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-lg border border-neutral-100 overflow-hidden animate-in slide-in-from-bottom-8 duration-500 ease-out"
            role="dialog"
            aria-modal="true"
          >
            {/* Header with Gradient Icon */}
            <div className="px-8 py-6 border-b border-neutral-50 flex items-center justify-between bg-neutral-50/30">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[var(--color-primary)] to-[#4338ca] flex items-center justify-center shadow-lg shadow-[var(--color-primary)]/20">
                  <i className="fas fa-fingerprint text-xl text-white"></i>
                </div>
                <div>
                  <h3 className="font-bold text-neutral-900 text-lg">Event Insights</h3>
                  <p className="text-xs text-neutral-400 font-medium uppercase tracking-widest">Metadata Breakdown</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 transition-all cursor-pointer group"
              >
                <i className="fas fa-times group-hover:rotate-90 transition-transform duration-300"></i>
              </button>
            </div>

            <div className="p-8 max-h-[50vh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 gap-4">
                {selectedLog.details && typeof selectedLog.details === 'object' && Object.keys(selectedLog.details).length > 0 ? (
                  Object.entries(selectedLog.details).map(([key, value]) => (
                    <div key={key} className="relative bg-neutral-50 rounded-2xl p-5 border border-neutral-100 hover:border-[var(--color-primary)]/20 hover:bg-white transition-all duration-300 group">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-2 h-2 rounded-full bg-[var(--color-primary)] opacity-40 group-hover:opacity-100 transition-opacity"></div>
                        <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">
                          {key.replace(/_/g, ' ')}
                        </div>
                      </div>
                      <div className="text-sm text-neutral-800 break-all font-bold pl-4">
                        {typeof value === 'object' ? (
                          <div className="bg-neutral-900 rounded-xl p-4 mt-2 shadow-inner">
                            <pre className="text-[11px] text-emerald-400 font-mono overflow-x-auto">
                              {JSON.stringify(value, null, 2)}
                            </pre>
                          </div>
                        ) : (
                          <span className="text-base text-neutral-900">{String(value)}</span>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center flex flex-col items-center gap-4">
                    <div className="w-20 h-20 rounded-full bg-neutral-50 flex items-center justify-center">
                      <i className="fas fa-box-open text-3xl text-neutral-200"></i>
                    </div>
                    <div className="space-y-1">
                      <p className="text-neutral-900 font-bold">No Deep Data Available</p>
                      <p className="text-sm text-neutral-400">This event didn't capture additional metadata.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Action */}
            <div className="p-8 bg-neutral-50/50 border-t border-neutral-100">
              <button
                onClick={() => setSelectedLog(null)}
                className="w-full py-4 bg-gradient-to-r from-[var(--color-primary)] to-[#4338ca] text-white rounded-2xl font-bold hover:shadow-xl hover:shadow-[var(--color-primary)]/30 transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-3 text-base"
              >
                <i className="fas fa-check-circle text-lg"></i>
                Acknowledge Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
