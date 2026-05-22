import { useState, useEffect, useCallback, useMemo } from 'react'
import { NavLink } from 'react-router-dom'
import { sessionManagementService, type UserSession, type UserActivityLog } from '../../services/sessionManagementService'
import { useSocketContext } from '../../hooks/useSocketContext'
import { toast } from 'sonner'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import StatCard from '../../components/StatCards'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { formatDate } from '../../utils/dateFormat'

const formatDateTime = (dateStr: string | Date) => {
  const date = dateStr instanceof Date ? dateStr : new Date(dateStr);
  if (isNaN(date.getTime())) return String(dateStr);
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // the hour '0' should be '12'
  const h = String(hours).padStart(2, '0');
  return `${d}/${m}/${y} ${h}:${minutes}:${seconds} ${ampm}`;
};

const formatDetails = (details: Record<string, unknown> | unknown) => {
  if (!details || typeof details !== 'object' || Object.keys(details).length === 0) return '-';
  
  return Object.entries(details)
    .filter(([key, value]) => {
      if (value === null || value === undefined || value === '') return false;
      if (key === 'session_id' || key === 'organization_id' || key === 'user_id' || key === 'id') return false;
      return true;
    })
    .map(([key, value]) => {
      let displayKey = key;
      if (key === 'pathname') displayKey = 'Path';
      else if (key === 'search') displayKey = 'Search';
      else displayKey = key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      
      const displayValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
      return `${displayKey}: ${displayValue}`;
    })
    .join(', ');
};

export default function ActiveSessionsPage() {
  const [sessions, setSessions] = useState<UserSession[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'history' | 'today'>('active')
  const [currentPage, setCurrentPage] = useState(1)
 const [itemsPerPage, setItemsPerPage] = useState<number>(10)
  const [showRevokeDialog, setShowRevokeDialog] = useState(false)
  const [sessionToRevoke, setSessionToRevoke] = useState<string | null>(null)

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
    const todayStr = formatDate(new Date())
    const todayCount = sessions.filter(s => formatDate(s.login_at) === todayStr).length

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
      const today = formatDate(new Date())
      filtered = filtered.filter(s => formatDate(s.login_at) === today)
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
   }, [filteredSessions, currentPage, itemsPerPage])

  useEffect(() => {
    setCurrentPage(1)
   }, [activeTab, searchTerm, itemsPerPage])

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
      console.error('Error revoking session:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to revoke session')
    } finally {
      setShowRevokeDialog(false)
      setSessionToRevoke(null)
    }
  }

  const handleDownloadLogs = async (session: UserSession) => {
    if (!socket || !isConnected) {
      toast.error('WebSocket not connected. Please try again in a moment.', { id: 'download-logs' });
      return;
    }

    try {
      toast.loading('Preparing log file...', { id: 'download-logs' });

      // Use Socket.IO acknowledgement callback to get the response
      socket.emit('get-session-activity-logs', { sessionId: session.id }, (response: { success: boolean; data?: UserActivityLog[]; error?: string }) => {
        if (!response?.success) {
          toast.error(response?.error || 'Failed to fetch logs from server.', { id: 'download-logs' });
          return;
        }

        const logs: UserActivityLog[] = response.data || [];

        if (logs.length === 0) {
          toast.error('No activity logs found for this session.', { id: 'download-logs' });
          return;
        }

        // Generate PDF using jsPDF
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        
        // Header - Title
        doc.setFontSize(20);
        doc.setTextColor(67, 56, 202); // Primary Indigo color
        doc.text('ACTIVITY LOG REPORT', pageWidth / 2, 20, { align: 'center' });
        
        // Header - Metadata
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139); // Slate color
        doc.text(`Generated on: ${formatDateTime(new Date())}`, pageWidth - 15, 30, { align: 'right' });
        
        doc.setDrawColor(226, 232, 240); // Border color
        doc.line(15, 35, pageWidth - 15, 35);
        
        // Session Info Block
        doc.setFontSize(12);
        doc.setTextColor(30, 41, 59); // Dark slate
        doc.text('Session Information', 15, 45);
        
        doc.setFontSize(10);
        doc.text(`User: ${session.profiles?.name || 'Unknown'} (${session.profiles?.email || 'N/A'})`, 15, 52);
        doc.text(`Session ID: ${session.id}`, 15, 58);
        doc.text(`Login Time: ${formatDateTime(session.login_at)}`, 15, 64);
        doc.text(`IP Address: ${session.ip_address || 'N/A'}`, pageWidth / 2 + 10, 52);
        doc.text(`Device: ${session.os || 'N/A'} / ${session.browser || 'N/A'}`, pageWidth / 2 + 10, 58);
        doc.text(`Status: ${session.is_active ? 'Active' : 'Logged Out'}`, pageWidth / 2 + 10, 64);
        
        // Logs Table
        const tableData = logs.map(log => [
          formatDateTime(log.created_at),
          (log.activity_type || 'action').toUpperCase(),
          log.activity_name,
          formatDetails(log.details)
        ]);
        
        autoTable(doc, {
          startY: 75,
          head: [['Timestamp', 'Type', 'Activity Name', 'Details']],
          body: tableData,
          headStyles: { fillColor: [67, 56, 202], textColor: 255, fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          margin: { top: 75 },
          styles: { fontSize: 9, cellPadding: 3 },
          columnStyles: {
            0: { cellWidth: 40 },
            1: { cellWidth: 25 },
            2: { cellWidth: 60 },
            3: { cellWidth: 'auto' }
          }
        });
        
        // Footer
        const totalPages = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
          doc.setPage(i);
          doc.setFontSize(8);
          doc.setTextColor(150);
          doc.text(`Page ${i} of ${totalPages}`, pageWidth / 2, doc.internal.pageSize.getHeight() - 10, { align: 'center' });
          doc.text('Maxpine CRM - Secure Audit Log', 15, doc.internal.pageSize.getHeight() - 10);
        }
        
        // Save PDF
        const fileName = `log_${session.profiles?.name?.replace(/\s+/g, '_') || 'user'}_${session.id.substring(0, 8)}.pdf`;
        doc.save(fileName);

        toast.success('PDF report generated successfully.', { id: 'download-logs' });
      });
    } catch (error) {
      console.error('Error downloading logs:', error);
      toast.error('Failed to generate log file.', { id: 'download-logs' });
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-gradient-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-user-clock text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Active Sessions</h1>
              <p className="text-neutral-600 text-lg">
                View and manage all active user sessions across the organization.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-8">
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
          value={stats.todayCount}
          subtext={`${stats.today} (Date)`}
          variant="info"
          icon="fas fa-calendar-day"
          onClick={() => setActiveTab('today')}
          isActive={activeTab === 'today'}
        />
      </div>

      <div className="bg-background-secondary rounded-xl border border-neutral-200 shadow-lg overflow-hidden">
        <div className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-100 bg-neutral-50/30">
          <h2 className="text-xl font-bold text-neutral-800 flex items-center">
            {activeTab === 'active' ? (
              <i className="fas fa-desktop text-neutral-500 mr-3" aria-hidden></i>
            ) : activeTab === 'history' ? (
              <i className="fas fa-history text-neutral-500 mr-3" aria-hidden></i>
            ) : activeTab === 'today' ? (
              <i className="fas fa-calendar-day text-neutral-500 mr-3" aria-hidden></i>
            ) : (
              <i className="fas fa-list text-neutral-500 mr-3" aria-hidden></i>
            )}
            {activeTab === 'active' ? 'Active Sessions' :
              activeTab === 'history' ? 'Session History' :
                activeTab === 'today' ? 'Today\'s Sessions' :
                  'All Sessions'}
          </h2>
           <div className="flex items-center gap-3 flex-wrap">
            {/* Search */}
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" aria-hidden></i>
              <input
                type="text"
                placeholder="Search sessions..."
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

            {/* Refresh */}
            <button
              type="button"
              onClick={fetchSessions}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold text-primary hover:bg-neutral-50 transition-all shadow-sm active:scale-95 cursor-pointer group"
            >
              <i className={`fas fa-sync-alt ${isLoading ? 'animate-spin' : 'group-hover:rotate-180'} transition-all duration-500`} aria-hidden></i>
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="min-w-[1400px] w-full border-collapse">
            <thead>
              <tr className="bg-neutral-50/50 border-b border-neutral-100">
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  User
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Device
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  IP Address
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Location
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Login Time
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Duration
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Status
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Activity
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Download
                </th>
                <th className="px-8 py-5 text-xs font-bold text-neutral-500 uppercase tracking-wider text-center">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 bg-white">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="px-8 py-16 text-center">
                    <div className="flex flex-col justify-center items-center gap-3">
                      <i className="fas fa-spinner fa-spin text-[var(--color-primary)] text-3xl" aria-hidden></i>
                      <span className="text-sm text-[var(--color-text-secondary)] font-medium">Loading sessions...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedSessions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-8 py-16 text-center text-[var(--color-text-secondary)]">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-2">
                        <i className="fas fa-users text-neutral-400 text-3xl" aria-hidden></i>
                      </div>
                      <p className="text-lg font-medium">No sessions found</p>
                      <p className="text-sm opacity-70">Try adjusting your search or refresh the page</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedSessions.map((session) => (
                  <tr key={session.id} className="hover:bg-neutral-50/80 transition-all duration-200">
                    {/* USER */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center text-center">
                        <div
                          className="w-11 h-11 rounded-full flex items-center justify-center mb-2 text-white font-bold shadow-md ring-2 ring-white"
                          style={{
                            background: getAvatarColor(session.profiles?.name || 'Unknown User'),
                          }}
                        >
                          {(() => {
                            const names = (session.profiles?.name || 'U').split(' ');
                            if (names.length >= 2) return (names[0][0] + names[names.length - 1][0]).toUpperCase();
                            return names[0].substring(0, 2).toUpperCase();
                          })()}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[var(--color-text)]">
                            {session.profiles?.name || 'Unknown User'}
                          </div>
                          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                            {session.profiles?.email || 'No email'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* DEVICE */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center text-center gap-1">
                        <div className="w-9 h-9 bg-neutral-100 rounded-lg flex items-center justify-center text-[var(--color-text-secondary)] mb-1">
                          <i className={`fas ${session.device?.toLowerCase().includes('mobile') ? 'fa-mobile-alt text-lg' : 'fa-desktop text-base'} `} aria-hidden></i>
                        </div>
                        <div>
                          <div className="text-sm font-medium text-[var(--color-text)]">
                            {session.device || 'Unknown'}
                          </div>
                          <div className="text-xs text-[var(--color-text-secondary)]">
                            {session.browser || 'Unknown browser'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* IP ADDRESS */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        <span className="text-sm text-[var(--color-text-secondary)] font-mono bg-neutral-100 px-2.5 py-1 rounded-md">
                          {session.ip_address || 'N/A'}
                        </span>
                      </div>
                    </td>

                    {/* LOCATION */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center text-center text-sm text-[var(--color-text-secondary)]">
                        <div className="w-8 h-8 bg-neutral-100 rounded-full flex items-center justify-center mb-1 text-primary/70">
                          <i className="fas fa-map-marker-alt" aria-hidden></i>
                        </div>
                        <span>{session.location_city || 'Unknown'}, {session.location_country || 'Unknown'}</span>
                      </div>
                    </td>

                    {/* LOGIN TIME */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center text-center">
                        <div className="text-sm font-bold text-gray-900 mb-1.5">
                          {formatDate(session.login_at)}
                        </div>
                        <div className="text-[11px] font-bold text-[var(--color-primary)] px-3 py-1 bg-[var(--color-primary)]/5 rounded-lg border border-[var(--color-primary)]/10 shadow-sm">
                          {new Date(session.login_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </div>
                      </div>
                    </td>

                    {/* DURATION */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        {session.is_active ? (
                          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--color-success)] px-3 py-1 bg-[var(--color-success)]/10 rounded-full animate-pulse">
                            <i className="fas fa-clock text-xs"></i>
                            Active now
                          </div>
                        ) : session.active_duration ? (
                          <span className="text-sm font-medium text-[var(--color-text-secondary)] px-3 py-1 bg-neutral-100 rounded-full">
                            {session.active_duration < 1
                              ? `${(session.active_duration * 60).toFixed(0)}m`
                              : `${session.active_duration.toFixed(1)}h`}
                          </span>
                        ) : (
                          <span className="text-sm text-neutral-300">N/A</span>
                        )}
                      </div>
                    </td>

                    {/* STATUS */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        {session.is_active ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20 shadow-sm">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-success)] mr-2"></span>
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-neutral-100 text-neutral-500 border border-neutral-200">
                            Logged out
                          </span>
                        )}
                      </div>
                    </td>

                    {/* ACTIVITY */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        <NavLink
                          to={`/activity-logs?session_id=${session.id}`}
                          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--color-primary)]/5 text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:!text-white transition-all duration-200 border border-[var(--color-primary)]/10 shadow-sm group"
                          title="View detailed activity logs"
                        >
                          <i className={`fas ${session.last_activity?.includes('login') ? 'fa-sign-in-alt' :
                              session.last_activity?.includes('lead') ? 'fa-user-plus' :
                                session.last_activity?.includes('delete') ? 'fa-trash-alt' :
                                  session.last_activity?.includes('assign') ? 'fa-user-tag' :
                                    'fa-mouse-pointer'
                            } text-xs group-hover:scale-110 group-hover:!text-white transition-transform`}></i>
                          <span className="text-sm font-bold truncate max-w-[120px] group-hover:!text-white">
                            {session.last_activity?.replace(/_/g, ' ') || 'Activity'}
                          </span>
                        </NavLink>
                      </div>
                    </td>

                    {/* DOWNLOAD */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        <button
                          type="button"
                          onClick={() => handleDownloadLogs(session)}
                          className="w-10 h-10 flex items-center justify-center text-[var(--color-primary)] hover:text-white transition-all rounded-full hover:bg-[var(--color-primary)] border border-[var(--color-primary)]/20 cursor-pointer shadow-sm active:scale-95"
                          title="Download session logs"
                        >
                          <i className="fas fa-download text-sm" aria-hidden></i>
                        </button>
                      </div>
                    </td>

                    {/* ACTION */}
                    <td className="px-8 py-5">
                      <div className="flex flex-col items-center">
                        {session.is_active ? (
                          <button
                            type="button"
                            onClick={() => handleRevoke(session.id)}
                            className="w-10 h-10 flex items-center justify-center text-[var(--color-error)] hover:text-white transition-all rounded-full hover:bg-[var(--color-error)] border border-[var(--color-error)]/20 cursor-pointer shadow-sm active:scale-95"
                            title="Revoke session"
                          >
                            <i className="fas fa-sign-out-alt text-sm" aria-hidden></i>
                          </button>
                        ) : (
                          <div className="w-10 h-10 flex items-center justify-center text-neutral-300 grayscale opacity-40">
                            <i className="fas fa-ban text-sm"></i>
                          </div>
                        )}
                      </div>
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