import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDashboardData } from '@crm/dashboard/hooks/useDashboardData'
import { useProfile } from '@shared/hooks/useProfile'
import { usePermissions } from '@core/auth/permissions-context'
import { useFeatures } from '@shared/hooks/useFeatures'
import { DashboardService } from '@crm/dashboard/api/dashboardService'
import { inventoryDashboardService } from '@crm/inventory/api/inventoryDashboardService'
import { LeadSourceStatsService } from '@crm/dashboard/api/leadSourceStatsService'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import {
  canUserViewDeals,
  canUserViewLeads,
  canUserViewOpenTasks,
  canUserViewCallerDesk,
  canUserViewCallHistory,
} from '@shared/utils/crmAccess'
import { theme } from '@shared/lib/theme'
import Loader from '@shared/components/Loader'
import StatCard from '@shared/components/StatCards'

// Sub-components
import CountUp from '@crm/dashboard/components/CountUp'
import WelcomeBanner from '@crm/dashboard/components/WelcomeBanner'
import SystemAnalyticsSection from '@crm/dashboard/components/SystemAnalyticsSection'
import PipelineOverviewSection from '@crm/dashboard/components/PipelineOverviewSection'
import RecentLeadsSection from '@crm/dashboard/components/RecentLeadsSection'
import InventoryDistributionSection from '@crm/dashboard/components/InventoryDistributionSection'
import DashboardRecentActivities from '@crm/dashboard/components/DashboardRecentActivities'
import DashboardDoughnutChart from '@crm/dashboard/components/DashboardDoughnutChart'
import MissedCallNotifications from '@crm/calls/components/MissedCallNotifications'


/* ─────────────────────────── helpers ─────────────────────────── */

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
  const [projects, setProjects] = useState<{ id: string; name: string; number_of_plots?: number }[]>([])
  const [cardOrder, setCardOrder] = useState<string[]>([])

  const showSystemAnalytics = dashboardUser?.role === 'administrator'
  const showPipelineOverview = showLeads
  const showMissedCalls = dashboardUser?.role === 'organization' || dashboardUser?.role === 'administrator'
    ? hasFeature('calling')
    : canUserViewCallerDesk(dashboardUser, hasPermission, hasFeature) || canUserViewCallHistory(dashboardUser, hasPermission, hasFeature)

  const showLeadsList = showLeads
  const showInventory = hasFeature('units')

  /* ── layout config ── */
  const activeCardsCount = (showLeads ? 2 : 0) + (showDeals ? 3 : 0) + (showTasks ? 1 : 0)

  const getGridColsClass = (count: number) => {
    if (count === 6) return 'grid-cols-2 sm:grid-cols-3'
    if (count === 5) return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
    if (count === 4) return 'grid-cols-2 sm:grid-cols-4'
    if (count === 3) return 'grid-cols-2 sm:grid-cols-3'
    if (count === 2) return 'grid-cols-2'
    return 'grid-cols-1'
  }

  const showMissedCallsInline = showMissedCalls && !showSystemAnalytics && !showPipelineOverview
  const showRecentLeads = !!(showLeadsList && dashboardData?.recentLeads)
  const showInventorySection = !!(showInventory && projects.length > 0)
  
  const hasLeftColumnContent = showMissedCallsInline || showRecentLeads || showInventorySection
  const hasRightColumnContent = showLeads || showTasks

  const mainGridClass = hasLeftColumnContent && hasRightColumnContent
    ? "grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4 items-start"
    : "grid grid-cols-1 w-full gap-3.5 sm:gap-4 items-start"

  const leftColClass = hasLeftColumnContent && hasRightColumnContent
    ? "lg:col-span-2 space-y-3.5 sm:space-y-4 min-w-0"
    : "w-full space-y-3.5 sm:space-y-4 min-w-0"

  const rightColClass = hasLeftColumnContent && hasRightColumnContent
    ? "space-y-3.5 sm:space-y-4 min-w-0"
    : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 items-start space-y-0"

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
  }, [dashboardData])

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

  const initialAnalyticsLoadedRef = useRef(false)
  const initialPipelineLoadedRef = useRef(false)

  useEffect(() => {
    if (showSystemAnalytics) {
      if (initialAnalyticsLoadedRef.current) {
        loadAnalytics()
      } else if (dashboardData?.systemAnalytics?.length) {
        initialAnalyticsLoadedRef.current = true
      }
    }
  }, [dateRange, user, loadAnalytics, showSystemAnalytics, dashboardData?.systemAnalytics?.length])

  useEffect(() => {
    if (showPipelineOverview && ['agent', 'manager', 'organization'].includes(user?.role ?? '')) {
      if (initialPipelineLoadedRef.current) {
        loadPipeline()
      } else if (dashboardData?.pipelineAnalytics?.length) {
        initialPipelineLoadedRef.current = true
      }
    }
  }, [pipelineDateRange, user, loadPipeline, showPipelineOverview, dashboardData?.pipelineAnalytics?.length])

  /* ── source stats ── */
  useEffect(() => {
    if (!dashboardUser || !showLeads) return
    const orgId   = dashboardUser.role === 'organization' ? dashboardUser.id : dashboardUser.organization_id ?? undefined
    const agentId = dashboardUser.role === 'agent' ? dashboardUser.id : undefined
    LeadSourceStatsService.getLeadSourceStats({ organizationId: orgId, agentId })
      .then(res => {
        const cat = LeadSourceStatsService.categorizeLeadSources(res.stats).filter(s => s.count > 0).sort((a, b) => b.count - a.count)
        setSourceStats(cat)
        setSourceTotal(res.total)
      }).catch(() => { /* silent */ })
  }, [dashboardUser, showLeads])

  /* ── projects ── */
  useEffect(() => {
    if (!user || !showInventory) return
    inventoryDashboardService(user).getProjects().then(setProjects).catch(() => { /* silent */ })
  }, [user, showInventory])

  /* ── early returns ── */
  if (loading && !dashboardData) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader embedded label="Loading dashboard data..." />
      </div>
    )
  }
  if (error && !dashboardData) return (
    <div className="p-8 text-center">
      <i className="fas fa-exclamation-triangle text-3xl text-rose-400 mb-3" />
      <p className="text-sm text-rose-600 font-medium">{error}</p>
    </div>
  )
  if (!dashboardData) return null

  /* ── derived ── */
  const { metrics, recentLeads, teamMembers, recentTasks } = dashboardData

  const isOrgOrAdmin = ['administrator', 'organization'].includes(dashboardUser?.role ?? '')
  const isSupervisor = isOrgOrAdmin || !!(teamMembers?.length)

  /* ── source chart ── */
  const sourceChartData = sourceStats.map(s => ({ name: s.source, value: s.count, color: SOURCE_COLORS[s.source] ?? '#64748b' }))

  /* ── tasks chart ── */
  const tasksTotal = metrics.tasks.open + metrics.tasks.closed
  const tasksData  = [
    { name: 'Open',    value: metrics.tasks.open - metrics.tasks.overdue, color: theme.colors.warning },
    { name: 'Overdue', value: metrics.tasks.overdue, color: theme.colors.error },
    { name: 'Closed',  value: metrics.tasks.closed,  color: theme.colors.success },
  ]

  /* ─────────────────────── RENDER ─────────────────────── */
  return (
    <div className="mx-auto w-full max-w-7xl space-y-3.5 sm:space-y-4 pb-6">

      {/* ── 1. Compact greeting header ── */}
      <WelcomeBanner
        dashboardUser={dashboardUser}
        showLeadsOnDashboard={showLeads}
        showDealsOnDashboard={showDeals}
        metrics={metrics}
        isOrderCustom={isOrderCustom}
        handleResetLayout={handleResetLayout}
      />

      {/* ── 2. Compact even KPI cards ── */}
      {activeCardsCount > 0 && (
        <div className={`grid ${getGridColsClass(activeCardsCount)} gap-2.5 sm:gap-3`}>
          {showLeads && (
            <>
              <StatCard
                minimal
                title="Total Leads"
                value={<CountUp value={metrics.leads.total} />}
                subtext={metrics.leads.change === null ? undefined : `+${metrics.leads.change}% this month`}
                variant="primary"
                onClick={() => navigate(getRoleBasedRoute('/leads', dashboardUser?.role))}
              />
              <StatCard
                minimal
                title="New Leads"
                value={<CountUp value={metrics.newLeads} />}
                variant="info"
                onClick={() => navigate(getRoleBasedRoute('/leads?status=new', dashboardUser?.role))}
              />
            </>
          )}
          {showDeals && (
            <>
              <StatCard
                minimal
                title="Converted"
                value={<CountUp value={metrics.deals.total} />}
                variant="success"
                onClick={() => navigate(getRoleBasedRoute('/deals', dashboardUser?.role))}
              />
              <StatCard
                minimal
                title="Deals Won"
                value={<CountUp value={metrics.dealsWon} />}
                variant="success"
                onClick={() => navigate(getRoleBasedRoute('/deals/won', dashboardUser?.role))}
              />
              <StatCard
                minimal
                title="Deals Lost"
                value={<CountUp value={metrics.dealsLost} />}
                variant="error"
                onClick={() => navigate(getRoleBasedRoute('/deals/lost', dashboardUser?.role))}
              />
            </>
          )}
          {showTasks && (
            <StatCard
              minimal
              title="Open Tasks"
              value={<CountUp value={metrics.tasks.open} />}
              subtext={`${metrics.tasks.overdue} overdue`}
              variant="warning"
              onClick={() => navigate(getRoleBasedRoute('/activities', dashboardUser?.role))}
            />
          )}
        </div>
      )}

      {/* ── 3. Admin system analytics ── */}
      {showSystemAnalytics && (
        <SystemAnalyticsSection
          metrics={metrics}
          projectsCount={projects.length}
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

      {/* ── 5. Main Two-Column Layout ── */}
      {(hasLeftColumnContent || hasRightColumnContent) && (
        <div className={mainGridClass}>

          {/* Left + centre (2 cols) */}
          {hasLeftColumnContent && (
            <div className={leftColClass}>

              {/* Missed calls inline (non-admin roles) */}
              {showMissedCallsInline && (
                <MissedCallNotifications />
              )}

              {/* Recent leads table */}
              {showRecentLeads && (
                <RecentLeadsSection
                  isSupervisor={isSupervisor}
                  recentLeads={recentLeads}
                  navigate={navigate}
                  profile={dashboardUser}
                />
              )}

              {/* Inventory */}
              {showInventorySection && (
                <InventoryDistributionSection
                  projects={projects}
                  navigate={navigate}
                  profile={dashboardUser}
                />
              )}
            </div>
          )}

          {/* Right sidebar (1 col or full width grid) */}
          {hasRightColumnContent && (
            <div className={rightColClass}>

              {/* Recent activities */}
              {(showLeads || showTasks) && (
                <DashboardRecentActivities
                  recentLeads={showLeads ? recentLeads : null}
                  recentTasks={showTasks ? recentTasks : null}
                  navigate={navigate}
                />
              )}

              {/* Top lead sources */}
              {showLeads && (
                <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <i className="fas fa-chart-pie text-primary text-xs" />
                      </span>
                      <span className="text-sm font-semibold text-neutral-800">Top Lead Sources</span>
                    </div>
                    <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wide">All Time</span>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                      <DashboardDoughnutChart
                        data={sourceChartData}
                        centerValue={sourceTotal}
                        centerLabel="Leads"
                        height={110}
                      />
                      <div className="space-y-2 min-w-0">
                        {sourceChartData.length === 0 && (
                          <p className="text-xs text-neutral-400">No leads yet</p>
                        )}
                        {sourceChartData.slice(0, 5).map(item => {
                          const pct = sourceTotal > 0 ? ((item.value / sourceTotal) * 100).toFixed(0) : '—'
                          return (
                            <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="text-neutral-600 truncate">{item.name}</span>
                              </div>
                              <span className="font-semibold text-neutral-800 whitespace-nowrap">{pct}%</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tasks overview */}
              {showTasks && (
                <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center shrink-0">
                        <i className="fas fa-tasks text-amber-500 text-xs" />
                      </span>
                      <span className="text-sm font-semibold text-neutral-800">Tasks Overview</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/activities')}
                      className="text-[11px] text-primary hover:text-primary-dark font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      View All <i className="fas fa-arrow-right text-[9px]" />
                    </button>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                      <DashboardDoughnutChart
                        data={tasksData}
                        centerValue={tasksTotal}
                        centerLabel="Tasks"
                        height={110}
                      />
                      <div className="space-y-2 min-w-0">
                        {tasksData.map(item => (
                          <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                              <span className="text-neutral-600 truncate">{item.name}</span>
                            </div>
                            <span className="font-semibold text-neutral-800 whitespace-nowrap">{item.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

        </div>
      )}
    </div>
  )
}
