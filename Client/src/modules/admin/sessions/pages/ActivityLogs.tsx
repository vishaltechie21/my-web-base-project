import { useState, useEffect, useCallback, useMemo } from 'react'
import { type UserActivityLog } from '@admin/sessions/api/sessionManagementService'
import { useSocketContext } from '@shared/hooks/useSocketContext'
import { toast } from 'sonner'
import { formatDate } from '@shared/utils/dateFormat'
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
  const [itemsPerPage, setItemsPerPage] = useState<number>(10)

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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
  }, [currentPage, itemsPerPage, filterUserId, filterSessionId, socket, isConnected])

  useEffect(() => {
    if (socket && isConnected) {
      fetchLogs()
    }
  }, [fetchLogs, socket, isConnected])

  useEffect(() => {
    setCurrentPage(1)
  }, [itemsPerPage, searchTerm])

  const filteredLogs = useMemo(() => {
    if (!searchTerm) return logs
    const term = searchTerm.toLowerCase()
    return logs.filter(log =>
      log.profiles?.name?.toLowerCase().includes(term) ||
      log.activity_name?.toLowerCase().includes(term) ||
      log.activity_type?.toLowerCase().includes(term)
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
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-gradient-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-list-ul text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Activity Logs</h1>
              <p className="text-neutral-600 text-lg">
                Audit trail for user actions and system events across the organization.
                {filterSessionId && <span className="ml-3 px-3 py-1 bg-primary/10 text-primary-700 rounded-lg text-xs font-bold uppercase tracking-wider border border-primary/20 shadow-sm">Session: {filterSessionId.slice(0, 8)}</span>}
              </p>
            </div>
          </div>
          <NavLink
            to="/active-sessions"
            className="flex items-center gap-3 px-6 py-2.5 rounded-xl border border-primary/20 bg-primary/5 text-sm font-bold text-primary hover:bg-primary hover:text-white hover:shadow-lg hover:shadow-primary/20 transition-all duration-300 group shadow-sm active:scale-95"
          >
            <i className="fas fa-user-clock text-xs transition-all duration-300"></i>
            <span>Active Sessions</span>
          </NavLink>
        </div>
      </div>

      <div className="bg-background-secondary rounded-xl border border-neutral-200 shadow-lg overflow-hidden">
        <div className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-100 bg-neutral-50/30">
          <h2 className="text-xl font-bold text-neutral-800 flex items-center">
            <i className="fas fa-history text-neutral-500 mr-3"></i>
            User Activity
            <span className="ml-4 text-[10px] px-3 py-1 bg-neutral-200 rounded-full text-neutral-600 font-black uppercase tracking-[0.2em] shadow-sm">{totalLogs} Records</span>
          </h2>
          <div className="flex items-center gap-4">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400"></i>
              <input
                type="text"
                placeholder="Search logs..."
                className="pl-10 pr-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm w-full md:w-64 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            {/* Rows per page */}
            <select
              id="rows-per-page"
              value={itemsPerPage}
              onChange={(e) => setItemsPerPage(Number(e.target.value))}
              className="pl-3 pr-8 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold text-neutral-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer shadow-sm appearance-none"
              style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%236b7280' d='M6 8L1 3h10z'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px center' }}
              title="Rows per page"
            >
              {[10, 20, 50, 100].map(n => (
                <option key={n} value={n}>{n} Rows</option>
              ))}
            </select>

            <button
              onClick={() => { setCurrentPage(1); fetchLogs(); }}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold text-primary hover:bg-neutral-50 transition-all shadow-sm active:scale-95 cursor-pointer group"
            >
              <i className={`fas fa-sync-alt ${isLoading ? 'animate-spin' : 'group-hover:rotate-180'} transition-all duration-500`}></i>
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* TABLE MATCHING ACTIVE SESSIONS THEME */}
        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="min-w-[1200px] w-full border-collapse">
            <thead>
              <tr className="bg-neutral-50/50 border-b border-neutral-100">
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">User</th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">Activity</th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">Type</th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 bg-white">
              {isLoading && logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-8 py-20 text-center">
                    <div className="flex justify-center items-center">
                      <i className="fas fa-spinner fa-spin text-[var(--color-primary)] text-3xl"></i>
                    </div>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-8 py-20 text-center text-[var(--color-text-secondary)]">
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
                        <div className="text-sm font-bold text-[var(--color-text)] leading-none mb-1.5">{formatDate(log.created_at)}</div>
                        <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-[10px] font-bold border border-[var(--color-primary)]/20 shadow-sm">
                          {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION MATCHING THEME */}
        {totalLogs > 0 && totalPages > 1 && (
          <div className="flex justify-between gap-3 mt-6 pt-6 pb-4 px-4 border-t border-[var(--color-border)] bg-[var(--color-background)]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="px-3 py-2 border border-[var(--color-border)] rounded-lg disabled:opacity-40 cursor-pointer"
                aria-label="First page"
              >
                <i className="fas fa-angle-double-left" aria-hidden></i>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="px-3 py-2 border border-[var(--color-border)] rounded-lg disabled:opacity-40 cursor-pointer"
                aria-label="Previous page"
              >
                <i className="fas fa-chevron-left" aria-hidden></i>
              </button>
            </div>
            <span className="text-sm max-sm:text-xs font-semibold text-[var(--color-text)] px-3 py-2 bg-[var(--color-primary-light)] rounded-lg">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-2 border border-[var(--color-border)] rounded-lg disabled:opacity-40 cursor-pointer"
                aria-label="Next page"
              >
                <i className="fas fa-chevron-right" aria-hidden></i>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages}
                className="px-3 py-2 border border-[var(--color-border)] rounded-lg disabled:opacity-40 cursor-pointer"
                aria-label="Last page"
              >
                <i className="fas fa-angle-double-right" aria-hidden></i>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
