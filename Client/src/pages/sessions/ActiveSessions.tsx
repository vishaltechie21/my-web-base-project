import { useState, useEffect, useCallback, useMemo } from 'react'
import { sessionManagementService, type UserSession } from '../../services/sessionManagementService'
import { toast } from 'sonner'
import StatCard from '../../components/StatCards'
import ConfirmationDialog from '../../components/ConfirmationDialog'

export default function ActiveSessionsPage() {
  const [sessions, setSessions] = useState<UserSession[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'history' | 'today'>('active')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const [showRevokeDialog, setShowRevokeDialog] = useState(false)
  const [sessionToRevoke, setSessionToRevoke] = useState<string | null>(null)
  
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

  const fetchSessions = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await sessionManagementService.getAllSessions()
      setSessions(data || [])
      toast.success('Sessions loaded successfully')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'An error occurred while fetching sessions')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSessions()
  }, [fetchSessions])

  const stats = useMemo(() => {
    const active = sessions.filter(s => s.is_active).length
    const history = sessions.filter(s => !s.is_active).length
    const todayStr = new Date().toLocaleDateString()
    const todayCount = sessions.filter(s => new Date(s.login_at).toLocaleDateString() === todayStr).length
    
    return {
      total: sessions.length,
      active,
      history,
      today: todayStr,
      todayCount
    }
  }, [sessions])

  const filteredSessions = useMemo(() => {
    let filtered = [...sessions]
    
    // Sort by login_at descending by default
    filtered.sort((a, b) => new Date(b.login_at).getTime() - new Date(a.login_at).getTime())

    if (activeTab === 'active') {
      filtered = filtered.filter(s => s.is_active)
    } else if (activeTab === 'history') {
      filtered = filtered.filter(s => !s.is_active)
    } else if (activeTab === 'today') {
      const today = new Date().toLocaleDateString()
      filtered = filtered.filter(s => new Date(s.login_at).toLocaleDateString() === today)
    }
    // 'all' doesn't need additional filtering beyond the initial spread

    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      filtered = filtered.filter(s =>
        s.profiles?.name?.toLowerCase().includes(term) ||
        s.profiles?.email?.toLowerCase().includes(term) ||
        s.browser?.toLowerCase().includes(term) ||
        s.device?.toLowerCase().includes(term) ||
        s.os?.toLowerCase().includes(term) ||
        s.ip_address?.toLowerCase().includes(term) ||
        s.location_city?.toLowerCase().includes(term) ||
        s.location_country?.toLowerCase().includes(term)
      )
    }
    return filtered
  }, [sessions, activeTab, searchTerm])

  const totalPages = Math.ceil(filteredSessions.length / itemsPerPage)
  const paginatedSessions = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filteredSessions.slice(start, start + itemsPerPage)
  }, [filteredSessions, currentPage])

  useEffect(() => {
    setCurrentPage(1)
  }, [activeTab, searchTerm])

  const handleRevoke = async (sessionId: string) => {
    setSessionToRevoke(sessionId)
    setShowRevokeDialog(true)
  }

  const confirmRevoke = async () => {
    if (!sessionToRevoke) return
    try {
      await sessionManagementService.revokeSession(sessionToRevoke)
      toast.success('Session revoked successfully')
      fetchSessions()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'An error occurred while revoking the session')
    } finally {
      setShowRevokeDialog(false)
      setSessionToRevoke(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4">
      <div className="flex justify-between items-start sm:items-center">
        <div className="mb-6 sm:mb-8">
          <div className="flex items-center gap-4 mb-2">
            <div className="flex h-12 w-12 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-primary shadow-lg">
              <i className="fas fa-user-clock text-lg sm:text-2xl text-white" aria-hidden></i>
            </div>
            <h1 className="text-3xl font-bold text-[var(--color-text)]">Active Sessions</h1>
          </div>
          <p className="text-[var(--color-text-secondary)] text-sm lg:text-base">
            View and manage all active user sessions across all departments.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 min-[1200px]:grid-cols-4 gap-4 mb-8 keep-grid-cols">
        <StatCard
          title="Total Sessions"
          value={stats.total}
          subtext="All login records"
          variant="primary"
          icon="fas fa-user-clock"
          onClick={() => setActiveTab('all')}
          isActive={activeTab === 'all'}
        />
        <StatCard
          title="Active Sessions"
          value={stats.active}
          subtext="Currently online"
          variant="success"
          icon="fas fa-user-check"
          onClick={() => setActiveTab('active')}
          isActive={activeTab === 'active'}
        />
        <StatCard
          title="History Sessions"
          value={stats.history}
          subtext="Logged out sessions"
          variant="warning"
          icon="fas fa-history"
          onClick={() => setActiveTab('history')}
          isActive={activeTab === 'history'}
        />
        <StatCard
          title="Today"
          value={stats.today}
          subtext={`${stats.todayCount} sessions today`}
          variant="info"
          icon="fas fa-calendar-day"
          onClick={() => setActiveTab('today')}
          isActive={activeTab === 'today'}
        />
      </div>

      <div className="bg-[var(--color-surface)] rounded-xl border border-[var(--color-border)] shadow-sm overflow-hidden">
        <div className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--color-border)]">
          <h2 className="text-xl font-semibold text-[var(--color-text)] flex items-center">
            {activeTab === 'active' ? (
              <i className="fas fa-desktop text-[var(--color-text-secondary)] mr-2" aria-hidden></i>
            ) : activeTab === 'history' ? (
              <i className="fas fa-history text-[var(--color-text-secondary)] mr-2" aria-hidden></i>
            ) : activeTab === 'today' ? (
              <i className="fas fa-calendar-day text-[var(--color-text-secondary)] mr-2" aria-hidden></i>
            ) : (
              <i className="fas fa-list text-[var(--color-text-secondary)] mr-2" aria-hidden></i>
            )}
            {activeTab === 'active' ? 'Active Sessions' : 
             activeTab === 'history' ? 'Session History' : 
             activeTab === 'today' ? 'Today\'s Sessions' : 
             'All Sessions'}
          </h2>
          <div className="flex items-center gap-4">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" aria-hidden></i>
              <input
                type="text"
                placeholder="Search sessions..."
                className="pl-10 pr-4 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg text-sm w-full md:w-64 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={fetchSessions}
              className="flex items-center text-sm text-[var(--color-primary)] hover:underline cursor-pointer"
            >
              <i className={`fas fa-sync-alt mr-1 ${isLoading ? 'animate-spin' : ''}`} aria-hidden></i>
              Refresh
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="min-w-[1100px] w-full text-left">
            <thead>
              <tr className="bg-[var(--color-background)] border-b border-[var(--color-border)]">
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap">
                  User
                </th>
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap">
                  Device
                </th>
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap">
                  IP Address
                </th>
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap">
                  Location
                </th>
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap">
                  Login Time
                </th>
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap">
                  Duration
                </th>
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap">
                  Status
                </th>
                <th className="px-6 py-4 text-xs sm:text-sm font-semibold text-[var(--color-text)] uppercase whitespace-nowrap text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <div className="flex justify-center items-center">
                      <i className="fas fa-spinner fa-spin text-[var(--color-primary)] text-2xl" aria-hidden></i>
                    </div>
                  </td>
                </tr>
              ) : paginatedSessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-[var(--color-text-secondary)]">
                    <div className="flex flex-col items-center gap-2">
                      <i className="fas fa-users text-[var(--color-text-secondary)] text-4xl opacity-50" aria-hidden></i>
                      <p>No sessions found</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedSessions.map((session) => (
                  <tr key={session.id} className="hover:bg-[var(--color-primary-light)]/20 transition-colors">
                    {/* USER */}
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <div 
                          className="w-10 h-10 rounded-full flex items-center justify-center mr-3 text-white font-bold shadow-sm"
                          style={{
                            background: getAvatarColor(session.profiles?.name || 'Unknown User'),
                            opacity: 0.9
                          }}
                        >
                          {session.profiles?.name?.charAt(0)?.toUpperCase() || 'U'}
                        </div>
                        <div>
                          <div className="text-sm font-medium text-[var(--color-text)]">
                            {session.profiles?.name || 'Unknown User'}
                          </div>
                          <div className="text-xs text-[var(--color-text-secondary)]">
                            {session.profiles?.email || 'No email'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* DEVICE */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <i className={`fas ${session.device?.toLowerCase().includes('mobile') ? 'fa-mobile-alt' : 'fa-desktop'} text-[var(--color-text-secondary)]`} aria-hidden></i>
                        <div>
                          <div className="text-sm text-[var(--color-text)]">
                            {session.device || 'Unknown'}
                          </div>
                          <div className="text-xs text-[var(--color-text-secondary)]">
                            {session.browser || 'Unknown browser'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* IP ADDRESS */}
                    <td className="px-6 py-4">
                      <div className="text-sm text-[var(--color-text-secondary)] font-mono">
                        {session.ip_address || 'N/A'}
                      </div>
                    </td>

                    {/* LOCATION */}
                    <td className="px-6 py-4">
                      <div className="flex items-center text-sm text-[var(--color-text-secondary)]">
                        <i className="fas fa-map-marker-alt mr-1" aria-hidden></i>
                        {session.location_city || 'Unknown'}, {session.location_country || 'Unknown'}
                      </div>
                    </td>

                    {/* LOGIN TIME */}
                    <td className="px-6 py-4">
                      <div className="text-sm text-[var(--color-text)]">
                        {new Date(session.login_at).toLocaleDateString()}
                      </div>
                      <div className="text-xs text-[var(--color-text-secondary)]">
                        {new Date(session.login_at).toLocaleTimeString()}
                      </div>
                    </td>

                    {/* DURATION */}
                    <td className="px-6 py-4">
                      {session.is_active ? (
                        <div className="flex items-center text-sm text-[var(--color-success)]">
                          <i className="fas fa-clock mr-1" aria-hidden></i>
                          Active now
                        </div>
                      ) : session.active_duration ? (
                        <span className="text-sm text-[var(--color-text-secondary)]">
                          {session.active_duration < 1
                            ? `${(session.active_duration * 60).toFixed(0)}m`
                            : `${session.active_duration.toFixed(1)}h`}
                        </span>
                      ) : (
                        <span className="text-sm text-[var(--color-text-secondary)]">N/A</span>
                      )}
                    </td>

                    {/* STATUS */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      {session.is_active ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--color-success)]/10 text-[var(--color-success)]">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--color-background)] text-[var(--color-text-secondary)]">
                          Logged out
                        </span>
                      )}
                    </td>

                    {/* ACTION */}
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {session.is_active && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(session.id)}
                          className="text-[var(--color-error)] hover:text-[var(--color-error)] transition-colors p-2 rounded-lg hover:bg-[var(--color-error)]/10 cursor-pointer"
                          title="Revoke session"
                        >
                          <i className="fas fa-sign-out-alt" aria-hidden></i>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredSessions.length > 0 && totalPages > 1 && (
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

      {/* Revoke Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={showRevokeDialog}
        onClose={() => {
          setShowRevokeDialog(false)
          setSessionToRevoke(null)
        }}
        onConfirm={confirmRevoke}
        title="Revoke Session"
        message="Are you sure you want to revoke this session? The user will be logged out immediately and will need to sign in again."
        confirmText="Revoke"
        cancelText="Cancel"
        confirmButtonColor="red"
      />
    </div>
  )
}