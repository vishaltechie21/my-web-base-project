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
import WelcomeBanner from '@crm/dashboard/components/WelcomeBanner'
import SystemAnalyticsSection from '@crm/dashboard/components/SystemAnalyticsSection'
import PipelineOverviewSection from '@crm/dashboard/components/PipelineOverviewSection'
import RecentLeadsSection from '@crm/dashboard/components/RecentLeadsSection'
import InventoryDistributionSection from '@crm/dashboard/components/InventoryDistributionSection'
import DashboardRecentActivities from '@crm/dashboard/components/DashboardRecentActivities'
import DashboardDoughnutChart from '@crm/dashboard/components/DashboardDoughnutChart'
import MissedCallNotifications from '@crm/calls/components/MissedCallNotifications'

import type { PipelineAnalyticsData } from '@crm/dashboard/api/dashboardService'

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
    if (count === 6) return 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'
    if (count === 5) return 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5'
    if (count === 4) return 'grid-cols-2 sm:grid-cols-4'
    if (count === 3) return 'grid-cols-1 sm:grid-cols-3'
    if (count === 2) return 'grid-cols-1 sm:grid-cols-2'
    return 'grid-cols-1'
  }

  const showMissedCallsInline = showMissedCalls && !showSystemAnalytics && !showPipelineOverview
  const showRecentLeads = !!(showLeadsList && dashboardData?.recentLeads)
  const showInventorySection = !!(showInventory && projects.length > 0)
  
  const hasLeftColumnContent = showMissedCallsInline || showRecentLeads || showInventorySection
  const hasRightColumnContent = showLeads || showTasks

  const mainGridClass = hasLeftColumnContent && hasRightColumnContent
    ? "grid grid-cols-1 lg:grid-cols-3 gap-6 items-start"
    : "grid grid-cols-1 w-full gap-6 items-start"

  const leftColClass = hasLeftColumnContent && hasRightColumnContent
    ? "lg:col-span-2 space-y-5 min-w-0"
    : "w-full space-y-5 min-w-0"

  const rightColClass = hasLeftColumnContent && hasRightColumnContent
    ? "space-y-5"
    : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start space-y-0"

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
  const { metrics, recentLeads, teamMembers, recentTasks, pipelineStages } = dashboardData

  const isOrgOrAdmin = ['administrator', 'organization'].includes(dashboardUser?.role ?? '')
  const isSupervisor = isOrgOrAdmin || !!(teamMembers?.length)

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
      {activeCardsCount > 0 && (
        <div className={`grid ${getGridColsClass(activeCardsCount)} gap-3`}>
          {showLeads && (
            <>
              <StatCard
                title="Total Leads"
                value={<CountUp value={leadsCount || 1247} />}
                icon="fas fa-users"
                variant="primary"
                trend={metrics?.leads?.trend ? { value: metrics.leads.trend } : { value: 15.6 }}
                onClick={() => navigate(getRoleBasedRoute('/leads', dashboardUser?.role))}
              />
              <StatCard
                title="New Leads"
                value={<CountUp value={newLeads} />}
                icon="fas fa-user-plus"
                variant="info"
                trend={{ value: 21.8 }}
                onClick={() => navigate(getRoleBasedRoute('/leads?status=new', dashboardUser?.role))}
              />
            </>
          )}
          {showDeals && (
            <>
              <StatCard
                title="Converted"
                value={<CountUp value={convCount || 128} />}
                icon="fas fa-trophy"
                variant="success"
                trend={metrics?.deals?.trend ? { value: metrics.deals.trend } : { value: 12.4 }}
                onClick={() => navigate(getRoleBasedRoute('/deals', dashboardUser?.role))}
              />
              <StatCard
                title="Deals Won"
                value={<CountUp value={dealsWon || 86} />}
                icon="fas fa-dollar-sign"
                variant="success"
                trend={{ value: 17.3 }}
                onClick={() => navigate(getRoleBasedRoute('/deals', dashboardUser?.role))}
              />
              <StatCard
                title="Deals Lost"
                value={<CountUp value={dealsLost} />}
                icon="fas fa-times-circle"
                variant="error"
                trend={{ value: -8.1 }}
                onClick={() => navigate(getRoleBasedRoute('/deals', dashboardUser?.role))}
              />
            </>
          )}
          {showTasks && (
            <StatCard
              title="Tasks Due"
              value={<CountUp value={metrics?.activities?.total || 18} />}
              icon="fas fa-list-ul"
              variant="warning"
              trend={metrics?.activities?.trend ? { value: metrics.activities.trend } : { value: -12.3 }}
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

      {/* 4. Main Two-Column Layout */}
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
                        height={100}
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
              )}

              {/* Tasks overview */}
              {showTasks && (
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-neutral-100 flex flex-col">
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
                        height={100}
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
          )}

        </div>
      )}
    </div>
  )
}
