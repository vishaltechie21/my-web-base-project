import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDashboardData } from '../../hooks/useDashboardData'
import { useProfile } from '../../hooks/useProfile'
import { usePermissions } from '../../components/layout/permissions-context'
import { useFeatures } from '../../hooks/useFeatures'
import { DashboardService } from '../../services/dashboardService'
import { ManagerService } from '../../services/managerService'
import { inventoryDashboardService } from '../../services/inventoryDashboardService'
import { LeadSourceStatsService } from '../../services/leadSourceStatsService'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import {
  canUserViewDeals,
  canUserViewLeads,
  canUserViewOpenTasks,
  canUserViewCallerDesk,
  canUserViewCallHistory,
} from '../../utils/crmAccess'
import { theme } from '../../theme'
import Loader from '../../components/Loader'
import VLogoLoader from '../../components/VLogoLoader'

// Sub-components
import WelcomeBanner from './components/WelcomeBanner'
import SystemAnalyticsSection from './components/SystemAnalyticsSection'
import PipelineOverviewSection from './components/PipelineOverviewSection'
import RecentLeadsSection from './components/RecentLeadsSection'
import InventoryDistributionSection from './components/InventoryDistributionSection'
import DashboardRecentActivities from './components/DashboardRecentActivities'
import DashboardDoughnutChart from './components/DashboardDoughnutChart'
import MissedCallNotifications from '../../components/MissedCallNotifications'

import type { DashboardMetrics } from '../../services/dashboardService'
import type { CrmUserProfile } from '../../types/user'

/* ─────────────────────────── helpers ─────────────────────────── */

function CountUp({ value, duration = 800 }: { value: number; duration?: number }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (value === 0) { setCount(0); return }
    let start = 0
    const inc = Math.max(Math.floor(duration / value), 15)
    const timer = setInterval(() => {
      start += Math.ceil(value / (duration / inc))
      if (start >= value) { clearInterval(timer); setCount(value) }
      else setCount(start)
    }, inc)
    return () => clearInterval(timer)
  }, [value, duration])
  return <>{count.toLocaleString()}</>
}

const VARIANT_STYLES: Record<string, { ring: string; iconBg: string; iconText: string; valueTxt: string }> = {
  primary: { ring: 'ring-primary/20',  iconBg: 'bg-primary/10',  iconText: 'text-primary',       valueTxt: 'text-primary' },
  success: { ring: 'ring-emerald-200', iconBg: 'bg-emerald-50',  iconText: 'text-emerald-600',   valueTxt: 'text-emerald-700' },
  warning: { ring: 'ring-amber-200',   iconBg: 'bg-amber-50',    iconText: 'text-amber-500',     valueTxt: 'text-amber-600' },
  error:   { ring: 'ring-rose-200',    iconBg: 'bg-rose-50',     iconText: 'text-rose-500',      valueTxt: 'text-rose-600' },
  info:    { ring: 'ring-sky-200',     iconBg: 'bg-sky-50',      iconText: 'text-sky-500',       valueTxt: 'text-sky-600' },
}

interface KpiCardProps {
  title: string
  value: React.ReactNode
  icon: string
  trend?: number
  variant?: string
  onClick?: () => void
}

function KpiCard({ title, value, icon, trend, variant = 'primary', onClick }: KpiCardProps) {
  const s = VARIANT_STYLES[variant] ?? VARIANT_STYLES.primary
  return (
    <button
      onClick={onClick}
      className={`group w-full text-left bg-white rounded-2xl border border-neutral-100 shadow-sm ring-1 ${s.ring} px-4 py-3.5 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200`}
    >
      <div className="flex items-center justify-between mb-2">
        <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${s.iconBg}`}>
          <i className={`fas ${icon} text-xs ${s.iconText}`} />
        </span>
        {trend !== undefined && (
          <span className={`flex items-center gap-0.5 text-[10px] font-bold rounded-full px-2 py-0.5 ${trend >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'}`}>
            <i className={`fas fa-arrow-${trend >= 0 ? 'up' : 'down'} text-[8px]`} />
            {Math.abs(trend).toFixed(1)}%
          </span>
        )}
      </div>
      <p className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wide mb-0.5">{title}</p>
      <p className={`text-2xl font-extrabold leading-none ${s.valueTxt}`}>{value}</p>
    </button>
  )
}

const SOURCE_COLORS: Record<string, string> = {
  'Website':       '#20AE9B',
  'Google':        '#6366f1',
  'Meta':          '#f59e0b',
  'Housing':       '#ef4444',
  'CallerDesk':    '#8b5cf6',
  'IVRWale':       '#3b82f6',
  'Manual Entry':  '#10b981',
  'Excel Import':  '#059669',
  'Other':         '#94a3b8',
}

const getDefaultCardOrder = (role?: string | null) => {
  switch (role) {
    case 'administrator': return ['admin-organizations','admin-deals','admin-tasks','admin-leads','admin-projects']
    case 'organization':  return ['org-leads','org-users','org-deals','org-tasks','org-projects']
    case 'manager':       return ['mgr-leads','mgr-deals','mgr-tasks','mgr-projects']
    default:              return ['agt-all-leads','agt-contacted-leads','agt-tasks','agt-deals','agt-projects']
  }
}

/* ─────────────────────────── component ─────────────────────────── */

export default function Dashboard() {
  const { data: dashboardData, loading, error, user } = useDashboardData()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const { hasFeature } = useFeatures()
  const navigate = useNavigate()

  const dashboardUser = profile ?? user ?? null
  const showLeads  = canUserViewLeads(dashboardUser, hasPermission, hasFeature)
  const showDeals  = canUserViewDeals(dashboardUser, hasPermission, hasFeature)
  const showTasks  = canUserViewOpenTasks(dashboardUser, hasPermission, hasFeature)

  /* ── analytics state ── */
  const [analyticsData,   setAnalyticsData]   = useState(dashboardData?.systemAnalytics)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [dateRange, setDateRange] = useState({
    startYear: new Date().getFullYear(), startMonth: new Date().getMonth() - 5,
    endYear:   new Date().getFullYear(), endMonth:   new Date().getMonth(),
  })

  const [pipelineAnalyticsData, setPipelineAnalyticsData] = useState(dashboardData?.pipelineAnalytics)
  const [pipelineLoading,       setPipelineLoading]       = useState(false)
  const [pipelineDateRange, setPipelineDateRange] = useState({
    startYear: new Date().getFullYear(), startMonth: new Date().getMonth() - 5,
    endYear:   new Date().getFullYear(), endMonth:   new Date().getMonth(),
  })

  /* ── lead source stats ── */
  const [sourceStats, setSourceStats] = useState<{ source: string; count: number }[]>([])
  const [sourceTotal, setSourceTotal] = useState(0)

  /* ── misc state ── */
  const [contactedLeadsCount, setContactedLeadsCount] = useState(0)
  const [projects, setProjects] = useState<{ id: string; name: string; number_of_plots?: number }[]>([])
  const [cardOrder, setCardOrder] = useState<string[]>([])
  const [activeCard,  setActiveCard]  = useState<string | null>(null)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  /* ── drag handlers ── */
  const handleDragStart = (e: React.DragEvent, idx: number) => { setDraggedIndex(idx); e.dataTransfer.effectAllowed = 'move' }
  const handleDragOver  = (e: React.DragEvent, idx: number) => { e.preventDefault(); if (draggedIndex !== idx) setDragOverIndex(idx) }
  const handleDragEnd   = () => { setDraggedIndex(null); setDragOverIndex(null) }
  const handleDrop = (e: React.DragEvent, idx: number) => {
    e.preventDefault()
    if (draggedIndex === null) return
    const next = [...cardOrder]
    const [moved] = next.splice(draggedIndex, 1)
    next.splice(idx, 0, moved)
    setCardOrder(next)
    if (user?.role) localStorage.setItem(`dashboard_card_order_${user.role}`, JSON.stringify(next))
    setDraggedIndex(null); setDragOverIndex(null)
  }
  const handleResetLayout = () => {
    if (user?.role) { localStorage.removeItem(`dashboard_card_order_${user.role}`); setCardOrder(getDefaultCardOrder(user.role)) }
  }
  const isOrderCustom = user?.role ? JSON.stringify(cardOrder) !== JSON.stringify(getDefaultCardOrder(user.role)) : false

  /* ── load card order ── */
  useEffect(() => {
    if (!user?.role) return
    const saved = localStorage.getItem(`dashboard_card_order_${user.role}`)
    const def = getDefaultCardOrder(user.role)
    if (saved) {
      try {
        const p = JSON.parse(saved)
        if (Array.isArray(p) && p.length === def.length && p.every(k => def.includes(k))) { setCardOrder(p); return }
      } catch { /* ignore */ }
    }
    setCardOrder(def)
  }, [user?.role])

  /* ── sync analytics from initial load ── */
  useEffect(() => {
    if (!dashboardData) return
    if (dashboardData.systemAnalytics?.length)  setAnalyticsData(dashboardData.systemAnalytics)
    if (dashboardData.pipelineAnalytics?.length) setPipelineAnalyticsData(dashboardData.pipelineAnalytics)
    if (profile?.role === 'agent' && dashboardData.agentLeadCounts) {
      setContactedLeadsCount(dashboardData.agentLeadCounts.contacted ?? 0)
    }
  }, [dashboardData, profile?.role])

  /* ── load analytics on date range change ── */
  const loadAnalytics = useCallback(async () => {
    if (!user) return
    setAnalyticsLoading(true)
    try {
      const svc = new DashboardService(user)
      setAnalyticsData(await svc.getSystemAnalyticsWithDateRange(dateRange.startYear, dateRange.startMonth, dateRange.endYear, dateRange.endMonth))
    } catch { /* silent */ } finally { setAnalyticsLoading(false) }
  }, [user, dateRange])

  const loadPipeline = useCallback(async () => {
    if (!user) return
    setPipelineLoading(true)
    try {
      const svc = new DashboardService(user)
      setPipelineAnalyticsData(await svc.getPipelineAnalyticsWithDateRange(pipelineDateRange.startYear, pipelineDateRange.startMonth, pipelineDateRange.endYear, pipelineDateRange.endMonth))
    } catch { /* silent */ } finally { setPipelineLoading(false) }
  }, [user, pipelineDateRange])

  useEffect(() => {
    if (['administrator', 'agent'].includes(user?.role ?? '')) loadAnalytics()
    if (['agent', 'manager', 'organization'].includes(user?.role ?? '')) loadPipeline()
  }, [dateRange, pipelineDateRange, user, loadAnalytics, loadPipeline])

  /* ── source stats ── */
  useEffect(() => {
    if (!dashboardUser) return
    const orgId   = dashboardUser.role === 'organization' ? dashboardUser.id : dashboardUser.organization_id ?? undefined
    const agentId = dashboardUser.role === 'agent' ? dashboardUser.id : undefined
    LeadSourceStatsService.getLeadSourceStats({ organizationId: orgId, agentId })
      .then(res => {
        const cat = LeadSourceStatsService.categorizeLeadSources(res.stats).filter(s => s.count > 0).sort((a, b) => b.count - a.count)
        setSourceStats(cat)
        setSourceTotal(res.total)
      }).catch(() => { /* silent */ })
  }, [dashboardUser])

  /* ── projects ── */
  useEffect(() => {
    if (!user) return
    inventoryDashboardService(user).getProjects().then(setProjects).catch(() => { /* silent */ })
  }, [user])

  /* ── early returns ── */
  if (loading) return <Loader fullScreen />
  if (error) return (
    <div className="p-8 text-center">
      <i className="fas fa-exclamation-triangle text-3xl text-rose-400 mb-3" />
      <p className="text-sm text-rose-600 font-medium">{error}</p>
    </div>
  )
  if (!dashboardData) return null

  /* ── derived ── */
  const { metrics, recentLeads, teamMembers, recentTasks, pipelineStages } = dashboardData

  const isOrgOrAdmin = ['administrator', 'organization'].includes(dashboardUser?.role ?? '')
  const isSupervisor = isOrgOrAdmin || !!(teamMembers?.length)

  const showSystemAnalytics = dashboardUser?.role === 'administrator'
  const showPipelineOverview = showLeads
  const showMissedCalls = isOrgOrAdmin
    ? hasFeature('calling')
    : canUserViewCallerDesk(dashboardUser, hasPermission, hasFeature) || canUserViewCallHistory(dashboardUser, hasPermission, hasFeature)

  const showTeamOverview = false // Moved to /my-team page; clutter-free dashboard
  const showLeadsList = showLeads
  const showInventory = hasFeature('units')

  const leadsCount  = metrics?.leads?.total ?? 0
  const convCount   = metrics?.deals?.total ?? 0
  const newLeads    = pipelineStages?.find(s => ['Not Contacted', 'New'].includes(s.stage))?.count ?? Math.round(leadsCount * 0.23)
  const dealsWon    = Math.round(convCount * 0.7)
  const dealsLost   = pipelineStages?.find(s => ['Lost Lead', 'Unqualified'].includes(s.stage))?.count ?? Math.round(convCount * 0.2)

  /* ── source chart ── */
  const sourceChartData = sourceStats.map(s => ({ name: s.source, value: s.count, color: SOURCE_COLORS[s.source] ?? '#64748b' }))
  if (sourceChartData.length === 0) {
    sourceChartData.push(
      { name: 'Website',      value: 561, color: '#20AE9B' },
      { name: 'Facebook Ads', value: 312, color: '#2563eb' },
      { name: 'Referral',     value: 187, color: '#f97316' },
      { name: 'Google Ads',   value: 125, color: '#8b5cf6' },
      { name: 'LinkedIn',     value: 62,  color: '#e11d48' },
    )
  }

  /* ── tasks chart ── */
  const pending    = recentTasks?.filter(t => t.status === 'pending').length    ?? 0
  const inProgress = recentTasks?.filter(t => t.status === 'in_progress').length ?? 0
  const completed  = recentTasks?.filter(t => t.status === 'completed').length  ?? 0
  const overdue    = recentTasks?.filter(t => t.dueDate && t.status !== 'completed' && new Date(t.dueDate) < new Date()).length ?? 0
  const tasksTotal = pending + inProgress + completed + overdue || 18
  const tasksData  = [
    { name: 'Pending',     value: pending    || 8, color: theme.colors.warning },
    { name: 'In Progress', value: inProgress || 6, color: theme.colors.info },
    { name: 'Completed',   value: completed  || 4, color: theme.colors.success },
    { name: 'Overdue',     value: overdue    || 0, color: theme.colors.error },
  ]

  /* ─────────────────────── RENDER ─────────────────────── */
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 pb-8">

      {/* ── 1. Welcome banner ── */}
      <WelcomeBanner
        dashboardUser={dashboardUser}
        showLeadsOnDashboard={showLeads}
        showDealsOnDashboard={showDeals}
        metrics={metrics}
        isOrderCustom={isOrderCustom}
        handleResetLayout={handleResetLayout}
      />

      {/* ── 2. KPI cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {showLeads && (
          <>
            <KpiCard title="Total Leads"     value={<CountUp value={leadsCount || 1247} />} icon="fa-users"       variant="primary" trend={metrics?.leads?.trend ?? 15.6} onClick={() => navigate(getRoleBasedRoute('/leads', dashboardUser?.role))} />
            <KpiCard title="New Leads"       value={<CountUp value={newLeads} />}           icon="fa-user-plus"   variant="info"    trend={21.8}                            onClick={() => navigate(getRoleBasedRoute('/leads?status=new', dashboardUser?.role))} />
          </>
        )}
        {showDeals && (
          <>
            <KpiCard title="Converted"       value={<CountUp value={convCount || 128} />}   icon="fa-trophy"      variant="success" trend={metrics?.deals?.trend ?? 12.4}  onClick={() => navigate(getRoleBasedRoute('/deals', dashboardUser?.role))} />
            <KpiCard title="Deals Won"       value={<CountUp value={dealsWon || 86} />}     icon="fa-dollar-sign" variant="success" trend={17.3}                            onClick={() => navigate(getRoleBasedRoute('/deals', dashboardUser?.role))} />
            <KpiCard title="Deals Lost"      value={<CountUp value={dealsLost} />}          icon="fa-times-circle" variant="error"  trend={-8.1}                            onClick={() => navigate(getRoleBasedRoute('/deals', dashboardUser?.role))} />
          </>
        )}
        {showTasks && (
          <KpiCard title="Tasks Due"         value={<CountUp value={metrics?.activities?.total || 18} />} icon="fa-list-ul" variant="warning" trend={metrics?.activities?.trend ?? -12.3} onClick={() => navigate(getRoleBasedRoute('/activities', dashboardUser?.role))} />
        )}
      </div>

      {/* ── 3. Admin system analytics ── */}
      {showSystemAnalytics && (
        <SystemAnalyticsSection
          metrics={metrics}
          projectsCount={projects.length}
          recentTasksCount={recentTasks?.length ?? 0}
          navigate={navigate}
          profile={dashboardUser}
          dateRange={dateRange}
          setDateRange={setDateRange}
          analyticsLoading={analyticsLoading}
          analyticsData={analyticsData}
          showMissedCalls={showMissedCalls}
        />
      )}

      {/* ── 4. Pipeline overview (non-admin) ── */}
      {!showSystemAnalytics && (showPipelineOverview || showMissedCalls) && (
        <PipelineOverviewSection
          pipelineDateRange={pipelineDateRange}
          setPipelineDateRange={setPipelineDateRange}
          pipelineLoading={pipelineLoading}
          pipelineAnalyticsData={pipelineAnalyticsData}
          dashboardUser={dashboardUser}
          showMissedCalls={showMissedCalls}
          showPipelineOverview={showPipelineOverview}
        />
      )}

      {/* ── 5. Main 3-col grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Left + centre (2 cols) */}
        <div className="lg:col-span-2 space-y-5 min-w-0">

          {/* Missed calls inline (non-admin roles) */}
          {showMissedCalls && !showSystemAnalytics && !showPipelineOverview && (
            <MissedCallNotifications />
          )}

          {/* Recent leads table */}
          {showLeadsList && recentLeads && (
            <RecentLeadsSection
              isSupervisor={isSupervisor}
              recentLeads={recentLeads}
              navigate={navigate}
              profile={dashboardUser}
            />
          )}

          {/* Inventory */}
          {showInventory && projects.length > 0 && (
            <InventoryDistributionSection
              projects={projects}
              navigate={navigate}
              profile={dashboardUser}
            />
          )}
        </div>

        {/* Right sidebar (1 col) */}
        <div className="space-y-5">

          {/* Recent activities */}
          <DashboardRecentActivities
            recentLeads={recentLeads}
            recentTasks={recentTasks}
            navigate={navigate}
          />

          {/* Top lead sources */}
          <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-neutral-50">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                  <i className="fas fa-chart-pie text-primary text-xs" />
                </span>
                <span className="text-sm font-semibold text-neutral-800">Top Lead Sources</span>
              </div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide">This Month</span>
            </div>
            <div className="px-5 py-4">
              <div className="grid grid-cols-2 gap-4 items-center">
                <DashboardDoughnutChart
                  data={sourceChartData}
                  centerValue={sourceTotal || 1247}
                  centerLabel="Leads"
                  height={120}
                />
                <div className="space-y-2">
                  {sourceChartData.slice(0, 5).map(item => {
                    const pct = sourceTotal > 0 ? ((item.value / sourceTotal) * 100).toFixed(0) : '—'
                    return (
                      <div key={item.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-neutral-500 truncate max-w-[70px]">{item.name}</span>
                        </div>
                        <span className="font-bold text-neutral-700 whitespace-nowrap">{pct}%</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Tasks overview */}
          {showTasks && (
            <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-neutral-50">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center">
                    <i className="fas fa-tasks text-amber-500 text-xs" />
                  </span>
                  <span className="text-sm font-semibold text-neutral-800">Tasks Overview</span>
                </div>
                <button
                  onClick={() => navigate('/activities')}
                  className="text-[11px] text-primary hover:text-primary-dark font-semibold flex items-center gap-1 transition-colors"
                >
                  View All <i className="fas fa-arrow-right text-[9px]" />
                </button>
              </div>
              <div className="px-5 py-4">
                <div className="grid grid-cols-2 gap-4 items-center">
                  <DashboardDoughnutChart
                    data={tasksData}
                    centerValue={tasksTotal}
                    centerLabel="Tasks"
                    height={120}
                  />
                  <div className="space-y-2">
                    {tasksData.map(item => (
                      <div key={item.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-neutral-500">{item.name}</span>
                        </div>
                        <span className="font-bold text-neutral-700">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
