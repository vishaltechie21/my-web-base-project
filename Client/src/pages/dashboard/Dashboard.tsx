import { useDashboardData } from '../../hooks/useDashboardData'
import { formatRoleLabel } from '../../utils/permissions'
import type { CrmUserProfile } from '../../types/user'
import type { OrganizationPermission } from '../../types/user'
import type { DashboardMetrics, SystemAnalyticsData, PipelineAnalyticsData, DashboardTask, PipelineStage } from '../../services/dashboardService'
import type { Database } from '../../types/db'
import { useNavigate, type NavigateFunction } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import type { Props as LegendContentProps } from 'recharts/types/component/DefaultLegendContent'
import { useState, useEffect, useCallback } from 'react'
import { DashboardService } from '../../services/dashboardService'
import { ManagerService } from '../../services/managerService'
import { inventoryDashboardService, type InventoryDashboardData } from '../../services/inventoryDashboardService'
import MissedCallNotifications from '../../components/MissedCallNotifications'
import TaskWidget from '../../components/TaskWidget'
import { formatDate } from '../../utils/dateFormat'
import StatCard from '../../components/StatCards'
import Loader from '../../components/Loader'
import { usePermissions } from '../../components/layout/permissions-context'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface TeamMemberWithPerformance {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  performance?: {
    totalLeads?: number;
    qualifiedLeads?: number;
    conversionRate?: number;
    averageResponseTime?: number;
    recentActivity?: number;
  };
}

function CountUp({ value, duration = 800 }: { value: number; duration?: number }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = value;
    if (start === end) {
      setCount(end);
      return;
    }

    const totalMiliseconds = duration;
    const incrementTime = Math.max(Math.floor(totalMiliseconds / end), 15);
    
    const timer = setInterval(() => {
      start += Math.ceil(end / (totalMiliseconds / incrementTime));
      if (start >= end) {
        clearInterval(timer);
        setCount(end);
      } else {
        setCount(start);
      }
    }, incrementTime);

    return () => clearInterval(timer);
  }, [value, duration]);

  return <>{count.toLocaleString()}</>;
}

interface TooltipPayloadItem {
  name: string;
  value: number | string;
  stroke?: string;
  fill?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}

function CustomFrostedTooltip({ active, payload, label }: CustomTooltipProps) {
  if (active && payload && payload.length) {
    return (
      <div className="backdrop-blur-md bg-white/75 border border-white/40 p-4 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.08)] transition-all duration-200 max-w-xs">
        <p className="font-extrabold text-neutral-800 mb-2.5 text-xs tracking-wider uppercase">{label}</p>
        <div className="space-y-2">
          {payload.map((item: TooltipPayloadItem, idx: number) => (
            <div key={idx} className="flex items-center justify-between gap-6 text-xs font-semibold text-neutral-600">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: item.stroke || item.fill || 'var(--color-primary)' }}></span>
                <span>{item.name}:</span>
              </div>
              <span className="font-bold text-neutral-800">{(item.value || 0).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
}

export default function Dashboard() {
  const { data: dashboardData, loading, error, user } = useDashboardData()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const navigate = useNavigate()

  // State for System Analytics date range
  const [analyticsData, setAnalyticsData] = useState<SystemAnalyticsData[] | undefined>(dashboardData?.systemAnalytics)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [dateRange, setDateRange] = useState({
    startYear: new Date().getFullYear(),
    startMonth: new Date().getMonth() - 5, // 6 months ago
    endYear: new Date().getFullYear(),
    endMonth: new Date().getMonth()
  })

  // State for Pipeline Analytics date range
  const [pipelineAnalyticsData, setPipelineAnalyticsData] = useState<PipelineAnalyticsData[] | undefined>(dashboardData?.pipelineAnalytics)
  const [pipelineLoading, setPipelineLoading] = useState(false)
  const [pipelineDateRange, setPipelineDateRange] = useState({
    startYear: new Date().getFullYear(),
    startMonth: new Date().getMonth() - 5, // 6 months ago
    endYear: new Date().getFullYear(),
    endMonth: new Date().getMonth()
  })

  // State for manager-specific data
  const [managerTeamMembers, setManagerTeamMembers] = useState<TeamMemberWithPerformance[]>([])
  const [agentCount, setAgentCount] = useState<number>(0)

  // State for active card highlighting
  const [activeCard, setActiveCard] = useState<string | null>(null)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>([])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (user?.role) {
      const savedOrder = localStorage.getItem(`dashboard_card_order_${user.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Check if saved keys match the current default keys to avoid schema misalignment
            const defaultOrder = getDefaultCardOrder(user.role)
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key)) && defaultOrder.every(key => parsed.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading dashboard card order:', e)
        }
      }
      setCardOrder(getDefaultCardOrder(user.role))
    }
  }, [user?.role])

  // HTML5 Drag and Drop event handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    // Firefox compatibility
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    // Remove the dragged item
    newOrder.splice(draggedIndex, 1)
    // Insert the dragged item at the drop target index
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (user?.role) {
      localStorage.setItem(`dashboard_card_order_${user.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleResetLayout = () => {
    if (user?.role) {
      localStorage.removeItem(`dashboard_card_order_${user.role}`)
      setCardOrder(getDefaultCardOrder(user.role))
    }
  }

  const isOrderCustom = user?.role ? JSON.stringify(cardOrder) !== JSON.stringify(getDefaultCardOrder(user.role)) : false

  // State for non-contacted leads count
  const [, setNonContactedLeadsCount] = useState<number>(0)
  // State for contacted leads count
  const [contactedLeadsCount, setContactedLeadsCount] = useState<number>(0)
  // State for inventory data
  const [inventoryData, setInventoryData] = useState<InventoryDashboardData | null>(null)
  const [inventoryLoading, setInventoryLoading] = useState(false)
  const [projects, setProjects] = useState<{ id: string, name: string }[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')


  // Load manager-specific data
  const loadManagerData = useCallback(async () => {
    if (!user || user.role !== 'manager') return

    try {
      console.log('Loading manager data for user:', user.id, user.role)
      const managerService = new ManagerService(user)
      const [teamMembers, performanceMetrics] = await Promise.all([
        managerService.getTeamMembers(),
        managerService.getTeamPerformanceMetrics()
      ])

      console.log('Manager team members loaded:', teamMembers)
      console.log('Performance metrics loaded:', performanceMetrics)
      // Map ManagerTeamMember to TeamMemberWithPerformance
      const mappedMembers: TeamMemberWithPerformance[] = teamMembers.map(member => ({
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        status: member.status,
        performance: {
          totalLeads: member.performance.totalLeads,
          qualifiedLeads: member.performance.convertedLeads,
          conversionRate: parseFloat(member.performance.conversionRate)
        }
      }));
      setManagerTeamMembers(mappedMembers)
    } catch (error) {
      console.error('Failed to load manager data:', error)
    }
  }, [user])

  // Load analytics data with custom date range
  const loadAnalyticsData = useCallback(async () => {
    if (!user) return

    setAnalyticsLoading(true)
    try {
      const dashboardService = new DashboardService(user)
      const data = await dashboardService.getSystemAnalyticsWithDateRange(
        dateRange.startYear,
        dateRange.startMonth,
        dateRange.endYear,
        dateRange.endMonth
      )
      setAnalyticsData(data)
    } catch (error) {
      console.error('Failed to load analytics data:', error)
    } finally {
      setAnalyticsLoading(false)
    }
  }, [user, dateRange])

  // Load pipeline analytics data with custom date range
  const loadPipelineAnalyticsData = useCallback(async () => {
    if (!user) return

    setPipelineLoading(true)
    try {
      const dashboardService = new DashboardService(user)
      const data = await dashboardService.getPipelineAnalyticsWithDateRange(
        pipelineDateRange.startYear,
        pipelineDateRange.startMonth,
        pipelineDateRange.endYear,
        pipelineDateRange.endMonth
      )
      setPipelineAnalyticsData(data)
    } catch (error) {
      console.error('Failed to load pipeline analytics data:', error)
    } finally {
      setPipelineLoading(false)
    }
  }, [user, pipelineDateRange])

  // Manager team + agent counts + agent lead counts come from CRM dashboard API (no direct DB from browser)
  useEffect(() => {
    if (!dashboardData) return

    if (user?.role === 'manager') {
      const raw = dashboardData.managerTeamMembers
      if (raw && raw.length > 0) {
        const mappedMembers: TeamMemberWithPerformance[] = raw.map((member) => ({
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          status: member.status,
          performance: member.performance
            ? {
              totalLeads: member.performance.totalLeads,
              qualifiedLeads: member.performance.convertedLeads,
              conversionRate: parseFloat(member.performance.conversionRate),
            }
            : undefined,
        }))
        setManagerTeamMembers(mappedMembers)
      } else {
        setManagerTeamMembers([])
      }
      setAgentCount(
        typeof dashboardData.managerAgentCount === 'number' ? dashboardData.managerAgentCount : 0
      )
    } else {
      setManagerTeamMembers([])
      setAgentCount(0)
    }

    if (profile?.role === 'agent' && dashboardData.agentLeadCounts) {
      setNonContactedLeadsCount(dashboardData.agentLeadCounts.nonContacted ?? 0)
      setContactedLeadsCount(dashboardData.agentLeadCounts.contacted ?? 0)
    } else if (profile?.role !== 'agent') {
      setNonContactedLeadsCount(0)
      setContactedLeadsCount(0)
    }
  }, [dashboardData, user?.role, profile?.role])

  // Keep chart state in sync when main dashboard payload loads (useState init only runs once)
  useEffect(() => {
    if (!dashboardData) return
    if (dashboardData.systemAnalytics?.length) {
      setAnalyticsData(dashboardData.systemAnalytics)
    }
    if (dashboardData.pipelineAnalytics?.length) {
      setPipelineAnalyticsData(dashboardData.pipelineAnalytics)
    }
  }, [profile, dashboardData])

  // Fetch projects for dropdown
  useEffect(() => {
    const fetchProjects = async () => {
      if (!user) return
      try {
        const service = inventoryDashboardService(user)
        const projectList = await service.getProjects()
        setProjects(projectList)
      } catch (error) {
        console.error('Failed to fetch projects:', error)
      }
    }
    fetchProjects()
  }, [user])

  // Fetch inventory data
  useEffect(() => {
    const fetchInventoryData = async () => {
      if (!user) return
      setInventoryLoading(true)
      try {
        const service = inventoryDashboardService(user)
        const data = await service.getInventoryDashboardData(30, selectedProjectId || undefined)
        setInventoryData(data)
      } catch (error) {
        console.error('Failed to load inventory data:', error)
      } finally {
        setInventoryLoading(false)
      }
    }

    fetchInventoryData()
  }, [user, selectedProjectId])

  // Update analytics data when date range changes
  useEffect(() => {
    if (user?.role === 'administrator' || user?.role === 'agent') {
      loadAnalyticsData()
    }
    if (user?.role === 'agent' || user?.role === 'manager' || user?.role === 'organization') {
      loadPipelineAnalyticsData()
    }
  }, [dateRange, pipelineDateRange, user, loadAnalyticsData, loadPipelineAnalyticsData])

  if (loading) {
    return <Loader />
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <h1 className="text-xl font-semibold text-neutral-900 sm:text-2xl">Dashboard</h1>
        <div className="mt-4 rounded-lg bg-error-light p-4">
          <div className="flex">
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error-dark">Error loading dashboard</h3>
              <div className="mt-2 text-sm text-error">{error}</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!dashboardData) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <h1 className="text-xl font-semibold text-neutral-900 sm:text-2xl">Dashboard</h1>
        <div className="mt-4 rounded-lg bg-neutral-50 p-4">
          <p className="text-sm text-neutral-600">No dashboard data available</p>
        </div>
      </div>
    )
  }

  const { metrics, pipelineStages, recentTasks, recentLeads, teamMembers } = dashboardData

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return { text: 'Good morning', icon: 'fa-sun text-amber-500' };
    if (hour < 17) return { text: 'Good afternoon', icon: 'fa-cloud-sun text-orange-400' };
    return { text: 'Good evening', icon: 'fa-moon text-indigo-400' };
  };
  const greeting = getGreeting();

  return (
    <div className="mx-auto w-full max-w-7xl">

      <div className="relative overflow-hidden rounded-2xl border border-success/30 bg-gradient-to-r from-emerald-100 via-green-50 to-teal-100 p-6 shadow-sm mb-8">
        {/* Decorative background shape */}
        <div className="absolute -right-16 -top-16 w-48 h-48 rounded-full bg-success/20 blur-3xl pointer-events-none"></div>
        <div className="absolute -left-16 -bottom-16 w-48 h-48 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none"></div>
        
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-gradient-to-tr from-success to-emerald-500 rounded-2xl flex items-center justify-center shadow-lg shadow-success/20 text-white flex-shrink-0 animate-pulse">
              <i className={`fas ${greeting.icon} text-2xl`}></i>
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-bold text-success-600 tracking-wider uppercase">{greeting.text}</span>
                <span className="inline-flex items-center rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success ring-1 ring-inset ring-success/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-success mr-1"></span> Live
                </span>
              </div>
              <h1 className="text-2xl font-extrabold text-neutral-800 tracking-tight">
                Welcome back, {user?.name}!
              </h1>
              <p className="text-neutral-500 text-xs mt-0.5">
                Role: <span className="font-semibold text-neutral-600">{formatRoleLabel(user?.role || null)}</span>
              </p>
            </div>
          </div>
          
          {metrics && (
            <div className="flex flex-wrap gap-3 items-center">
              {(user?.role !== 'manager' || hasPermission('module_access_leads')) && (
                <div className="px-4 py-2.5 rounded-xl border border-primary/25 bg-gradient-to-br from-primary/15 to-primary/5 text-sm flex items-center gap-3 shadow-[0_4px_20px_rgba(59,130,246,0.04)] hover:shadow-[0_8px_30px_rgba(59,130,246,0.08)] hover:-translate-y-0.5 hover:ring-2 hover:ring-primary/15 transition-all duration-300">
                <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center flex-shrink-0 shadow-sm shadow-primary/30">
                  <i className="fas fa-users text-sm"></i>
                </div>
                <div>
                  <div className="text-[9px] uppercase font-bold text-primary-700/80 tracking-wider">Total Leads</div>
                  <div className="font-extrabold text-neutral-800">
                    <CountUp value={metrics.leads.total + metrics.deals.total} />
                  </div>
                </div>
              </div>
              )}
              {(user?.role !== 'manager' || hasPermission('module_access_deals')) && (
              <div className="px-4 py-2.5 rounded-xl border border-success/25 bg-gradient-to-br from-success/15 to-success/5 text-sm flex items-center gap-3 shadow-[0_4px_20px_rgba(34,197,94,0.04)] hover:shadow-[0_8px_30px_rgba(34,197,94,0.08)] hover:-translate-y-0.5 hover:ring-2 hover:ring-success/15 transition-all duration-300">
                <div className="w-8 h-8 rounded-lg bg-success text-white flex items-center justify-center flex-shrink-0 shadow-sm shadow-success/30">
                  <i className="fas fa-handshake text-sm"></i>
                </div>
                <div>
                  <div className="text-[9px] uppercase font-bold text-success-700/80 tracking-wider">Leads Converted</div>
                  <div className="font-extrabold text-neutral-800">
                    <CountUp value={metrics.deals.total} />
                  </div>
                </div>
              </div>
              )}
              {(user?.role !== 'manager' || hasPermission('module_access_leads')) && (
              <div className="px-4 py-2.5 rounded-xl border border-warning/25 bg-gradient-to-br from-warning/15 to-warning/5 text-sm flex items-center gap-3 shadow-[0_4px_20px_rgba(245,158,11,0.04)] hover:shadow-[0_8px_30px_rgba(245,158,11,0.08)] hover:-translate-y-0.5 hover:ring-2 hover:ring-warning/15 transition-all duration-300">
                <div className="w-8 h-8 rounded-lg bg-warning text-white flex items-center justify-center flex-shrink-0 shadow-sm shadow-warning/30">
                  <i className="fas fa-clock text-sm"></i>
                </div>
                <div>
                  <div className="text-[9px] uppercase font-bold text-warning-700/80 tracking-wider">Remaining Leads</div>
                  <div className="font-extrabold text-neutral-800">
                    <CountUp value={metrics.leads.total} />
                  </div>
                </div>
              </div>
              )}
              {isOrderCustom && (
                <button
                  onClick={handleResetLayout}
                  className="px-4 py-2.5 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-bold shadow-sm flex items-center gap-2 transition-all duration-200"
                  title="Restore original metric card order"
                >
                  <i className="fas fa-undo"></i>
                  Reset Layout
                </button>
              )}
            </div>
          )}
        </div>
      </div>


      <div className={`grid grid-cols-1 gap-6 mb-8 ${user?.role === 'administrator'
        ? 'sm:grid-cols-2 lg:grid-cols-5'
        : user?.role === 'agent'
          ? 'sm:grid-cols-2 lg:grid-cols-5'
          : user?.role === 'manager'
            ? 'sm:grid-cols-2 lg:grid-cols-5'
            : user?.role === 'organization'
              ? 'sm:grid-cols-2 lg:grid-cols-5'
              : 'sm:grid-cols-1 lg:grid-cols-2'
        }`}>
        {getMetricsCards({
          userRole: user?.role,
          metrics,
          navigate,
          managerTeamMembers,
          teamMembers,
          activeCard,
          setActiveCard,
          agentCount,
          profile,
          contactedLeadsCount,
          cardOrder,
          draggedIndex,
          dragOverIndex,
          handleDragStart,
          handleDragOver,
          handleDrop,
          handleDragEnd,
          managerHasPermission: hasPermission
        })}
      </div>


      {user?.role === 'administrator' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">

          <div className="lg:col-span-2 h-full">
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col">
              <div className="mb-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    System Analytics
                  </h2>
                  <SystemAnalyticsControls
                    dateRange={dateRange}
                    onDateRangeChange={setDateRange}
                    loading={analyticsLoading}
                  />
                </div>
              </div>
              <div className="flex-1">
                <SystemAnalyticsChart data={analyticsData} loading={analyticsLoading} />
              </div>
            </div>
          </div>


          <div className="h-full">
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  Quick Actions
                </h2>
              </div>
              <div className="flex-1">
                <QuickActionsPanel />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 mb-8">

          {(user?.role === 'organization' || user?.role === 'agent') && (
            <div className="h-full min-w-0">
              <div className="bg-background-secondary p-3 rounded-lg shadow-lg border h-full flex flex-col min-w-0">
                <div className="mb-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                      <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                      Pipeline Overview
                    </h2>
                    <PipelineAnalyticsControls
                      dateRange={pipelineDateRange}
                      onDateRangeChange={setPipelineDateRange}
                      loading={pipelineLoading}
                    />
                  </div>
                </div>
                <div className="flex-1">
                  <PipelineAnalyticsChart data={pipelineAnalyticsData} loading={pipelineLoading} userRole={user?.role} />
                </div>
              </div>
            </div>
          )}

          {(user?.role === 'organization' || user?.role === 'agent') && (
            <div className="h-full min-w-0">
              <MissedCallNotifications />
            </div>
          )}
        </div>
      )}







      {/* Role-specific sections */}
      {getRoleSpecificSections(user?.role, teamMembers, recentLeads, recentTasks, pipelineStages, metrics, navigate, user, pipelineDateRange, setPipelineDateRange, pipelineLoading, pipelineAnalyticsData, managerTeamMembers, loadManagerData, profile, inventoryData, inventoryLoading, projects, selectedProjectId, setSelectedProjectId, hasPermission)}

      {/* Due Tasks Widget */}
      {(user?.role !== 'manager' || hasPermission('module_access_tasks')) && (
        <TaskWidget user={profile} />
      )}
    </div>
  )
}

const renderPipelineLegend = ({ payload }: LegendContentProps) => {
  if (!payload || payload.length === 0) {
    return null
  }

  return (
    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm text-neutral-600 justify-center w-full">
      {payload.map((entry, index) => (
        <span key={`${entry.value ?? entry.color ?? index}`} className="inline-flex items-center gap-2 whitespace-nowrap font-medium">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: entry.color ?? 'var(--color-neutral-400)' }}
          ></span>
          {entry.value}
        </span>
      ))}
    </div>
  )
}

// Pipeline Analytics Chart Component - Shows different data based on user role
function PipelineAnalyticsChart({ data, loading, userRole }: {
  data?: Array<{
    month: string;
    // User count data for managers/organizations
    managers?: number;
    agents?: number;
    totalLeads?: number;
    // Lead status data for agents
    notContacted?: number;
    attemptedToContact?: number;
    contacted?: number;
    qualified?: number;
    unqualified?: number;
    junkLead?: number;
    lostLead?: number;
  }>,
  loading?: boolean,
  userRole?: string | null
}) {
  const [chartType, setChartType] = useState<'area' | 'bar' | 'pie'>('area');

  if (loading) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-6 border border-neutral-200 rounded-lg min-h-[350px] flex items-center justify-center">
          <Loader embedded label="Loading pipeline data..." />
        </div>
      </div>
    )
  }

  // Use real data if available, otherwise show empty state
  if (!data || data.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-6 border border-neutral-200 rounded-lg min-h-[350px] flex items-center justify-center">
          <div className="text-center">
            <svg className="w-12 h-12 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <p className="text-neutral-600 font-medium">No pipeline data available</p>
            <p className="text-neutral-400 text-sm mt-1">
              {userRole === 'agent'
                ? 'Data will appear as leads are created and updated'
                : 'Data will appear as managers, agents, and leads are created'
              }
            </p>
          </div>
        </div>
      </div>
    )
  }

  // aggregate data for pie chart
  const aggregateData = () => {
    if (userRole === 'agent') {
      return [
        { name: 'Not Contacted', value: data.reduce((sum, item) => sum + (item.notContacted || 0), 0), color: 'var(--color-neutral-400)' },
        { name: 'Attempted to Contact', value: data.reduce((sum, item) => sum + (item.attemptedToContact || 0), 0), color: 'var(--color-warning)' },
        { name: 'Contacted', value: data.reduce((sum, item) => sum + (item.contacted || 0), 0), color: 'var(--color-info)' },
        { name: 'Qualified', value: data.reduce((sum, item) => sum + (item.qualified || 0), 0), color: 'var(--color-success)' },
        { name: 'Unqualified', value: data.reduce((sum, item) => sum + (item.unqualified || 0), 0), color: 'var(--color-error)' },
        { name: 'Junk Lead', value: data.reduce((sum, item) => sum + (item.junkLead || 0), 0), color: 'var(--color-neutral-500)' },
        { name: 'Lost Lead', value: data.reduce((sum, item) => sum + (item.lostLead || 0), 0), color: 'var(--color-chart-purple)' },
      ].filter(item => item.value > 0);
    } else {
      return [
        { name: 'Managers', value: data.reduce((sum, item) => sum + (item.managers || 0), 0), color: 'var(--color-error)' },
        { name: 'Agents', value: data.reduce((sum, item) => sum + (item.agents || 0), 0), color: 'var(--color-warning)' },
        { name: 'Total Leads', value: data.reduce((sum, item) => sum + (item.totalLeads || 0), 0), color: 'var(--color-chart-purple)' },
      ].filter(item => item.value > 0);
    }
  };

  const pieData = aggregateData();

  return (
    <div className="h-full flex flex-col">
      <div className="flex justify-end mb-4 px-2">
        <div className="bg-neutral-100 p-1 rounded-lg flex items-center shadow-inner">
          <button
            onClick={() => setChartType('area')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'area'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-area"></i>
            Area
          </button>
          <button
            onClick={() => setChartType('bar')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'bar'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-bar"></i>
            Bar
          </button>
          <button
            onClick={() => setChartType('pie')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'pie'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-pie"></i>
            Pie
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-[350px]">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart
              data={data}
              margin={{ top: 5, right: 30, left: 10, bottom: 20 }}
            >
              <defs>
                {/* Agent gradients */}
                <linearGradient id="gradient-notContacted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-neutral-400)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-neutral-400)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-attemptedToContact" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-warning)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-warning)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-contacted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-info)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-info)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-qualified" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-success)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-success)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-unqualified" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-error)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-error)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-junkLead" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-neutral-500)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-neutral-500)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-lostLead" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-chart-purple)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-chart-purple)" stopOpacity={0.0}/>
                </linearGradient>

                {/* Manager / Org gradients */}
                <linearGradient id="gradient-managers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-error)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-error)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-agents" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-warning)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-warning)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-totalLeads" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-chart-purple)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-chart-purple)" stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px', fontWeight: 500 }}
                tick={{ fill: 'var(--color-neutral-600)' }}
                axisLine={false}
                tickLine={false}
                dy={10}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px' }}
                axisLine={false}
                tickLine={false}
                dx={-10}
              />
              <Tooltip content={<CustomFrostedTooltip />} />
              <Legend content={renderPipelineLegend} />

              {userRole === 'agent' ? (
                <>
                  <Area type="monotone" dataKey="notContacted" stroke="var(--color-neutral-400)" strokeWidth={3} fill="url(#gradient-notContacted)" dot={{ fill: 'var(--color-neutral-400)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Not Contacted" />
                  <Area type="monotone" dataKey="attemptedToContact" stroke="var(--color-warning)" strokeWidth={3} fill="url(#gradient-attemptedToContact)" dot={{ fill: 'var(--color-warning)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Attempted to Contact" />
                  <Area type="monotone" dataKey="contacted" stroke="var(--color-info)" strokeWidth={3} fill="url(#gradient-contacted)" dot={{ fill: 'var(--color-info)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Contacted" />
                  <Area type="monotone" dataKey="qualified" stroke="var(--color-success)" strokeWidth={3} fill="url(#gradient-qualified)" dot={{ fill: 'var(--color-success)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Qualified" />
                  <Area type="monotone" dataKey="unqualified" stroke="var(--color-error)" strokeWidth={3} fill="url(#gradient-unqualified)" dot={{ fill: 'var(--color-error)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Unqualified" />
                  <Area type="monotone" dataKey="junkLead" stroke="var(--color-neutral-500)" strokeWidth={3} fill="url(#gradient-junkLead)" dot={{ fill: 'var(--color-neutral-500)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Junk Lead" />
                  <Area type="monotone" dataKey="lostLead" stroke="var(--color-chart-purple)" strokeWidth={3} fill="url(#gradient-lostLead)" dot={{ fill: 'var(--color-chart-purple)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Lost Lead" />
                </>
              ) : (
                <>
                  {userRole !== 'manager' && (
                    <Area type="monotone" dataKey="managers" stroke="var(--color-error)" strokeWidth={3} fill="url(#gradient-managers)" dot={{ fill: 'var(--color-error)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Managers" />
                  )}
                  <Area type="monotone" dataKey="agents" stroke="var(--color-warning)" strokeWidth={3} fill="url(#gradient-agents)" dot={{ fill: 'var(--color-warning)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Agents" />
                  <Area type="monotone" dataKey="totalLeads" stroke="var(--color-chart-purple)" strokeWidth={3} fill="url(#gradient-totalLeads)" dot={{ fill: 'var(--color-chart-purple)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Total Leads" />
                </>
              )}
            </AreaChart>
          ) : chartType === 'bar' ? (
            <BarChart
              data={data}
              margin={{ top: 5, right: 30, left: 10, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px', fontWeight: 500 }}
                tick={{ fill: 'var(--color-neutral-600)' }}
                axisLine={false}
                tickLine={false}
                dy={10}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px' }}
                axisLine={false}
                tickLine={false}
                dx={-10}
              />
              <Tooltip
                cursor={{ fill: 'rgba(0, 0, 0, 0.04)' }}
                contentStyle={{
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  border: 'none',
                  borderRadius: '12px',
                  boxShadow: '0 8px 16px -4px rgba(0, 0, 0, 0.1), 0 4px 8px -2px rgba(0, 0, 0, 0.05)',
                  padding: '12px',
                }}
                labelStyle={{ fontWeight: 700, marginBottom: '8px', color: 'var(--color-neutral-800)' }}
              />
              <Legend content={renderPipelineLegend} />

              {userRole === 'agent' ? (
                <>
                  <Bar dataKey="notContacted" fill="var(--color-neutral-400)" radius={[4, 4, 0, 0]} name="Not Contacted" />
                  <Bar dataKey="attemptedToContact" fill="var(--color-warning)" radius={[4, 4, 0, 0]} name="Attempted to Contact" />
                  <Bar dataKey="contacted" fill="var(--color-info)" radius={[4, 4, 0, 0]} name="Contacted" />
                  <Bar dataKey="qualified" fill="var(--color-success)" radius={[4, 4, 0, 0]} name="Qualified" />
                  <Bar dataKey="unqualified" fill="var(--color-error)" radius={[4, 4, 0, 0]} name="Unqualified" />
                  <Bar dataKey="junkLead" fill="var(--color-neutral-500)" radius={[4, 4, 0, 0]} name="Junk Lead" />
                  <Bar dataKey="lostLead" fill="var(--color-chart-purple)" radius={[4, 4, 0, 0]} name="Lost Lead" />
                </>
              ) : (
                <>
                  {userRole !== 'manager' && (
                    <Bar dataKey="managers" fill="var(--color-error)" radius={[4, 4, 0, 0]} name="Managers" />
                  )}
                  <Bar dataKey="agents" fill="var(--color-warning)" radius={[4, 4, 0, 0]} name="Agents" />
                  <Bar dataKey="totalLeads" fill="var(--color-chart-purple)" radius={[4, 4, 0, 0]} name="Total Leads" />
                </>
              )}
            </BarChart>
          ) : (
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="45%"
                innerRadius={80}
                outerRadius={120}
                paddingAngle={5}
                dataKey="value"
                label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  border: 'none',
                  borderRadius: '12px',
                  boxShadow: '0 8px 16px -4px rgba(0, 0, 0, 0.1), 0 4px 8px -2px rgba(0, 0, 0, 0.05)',
                  padding: '12px',
                }}
              />
              <Legend content={renderPipelineLegend} />
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}


function TeamMembersList({ members, navigate }: {
  members: Array<{ id: string; name: string; email: string; role: string; status: string; parent_id?: string | null }>
  navigate?: (path: string) => void
}) {
  // Group members by role and build hierarchy
  const managers = members.filter(m => m.role === 'manager')
  const agents = members.filter(m => m.role === 'agent')

  // State for collapsed managers - start with all managers collapsed by default
  const [collapsedManagers, setCollapsedManagers] = useState<Set<string>>(new Set())
  const [initialized, setInitialized] = useState(false)

  // Initialize collapsed state with all manager IDs on mount
  useEffect(() => {
    if (!initialized && managers.length > 0) {
      setCollapsedManagers(new Set(managers.map(m => m.id)))
      setInitialized(true)
    }
  }, [initialized, managers])

  // Group agents by their manager's parent_id
  const agentsByManager = agents.reduce((acc, agent) => {
    const managerId = agent.parent_id
    if (!managerId) return acc
    if (!acc[managerId]) acc[managerId] = []
    acc[managerId].push(agent)
    return acc
  }, {} as Record<string, typeof agents>)

  // Toggle collapse state for a manager
  const toggleManager = (managerId: string, e: React.MouseEvent) => {
    e.stopPropagation() // Prevent manager click when toggling
    setCollapsedManagers(prev => {
      const newSet = new Set(prev)
      if (newSet.has(managerId)) {
        newSet.delete(managerId)
      } else {
        newSet.add(managerId)
      }
      return newSet
    })
  }

  const handleManagerClick = () => {
    if (navigate) {
      navigate(`/my-organization`)
    }
  }

  const handleAgentClick = () => {
    if (navigate) {
      navigate(`/my-organization`)
    }
  }

  // If no managers exist, show all members in flat list
  if (managers.length === 0) {
    return (
      <div className="space-y-3">
        {agents.map((member) => (
          <div
            key={member.id}
            className="bg-neutral-50 rounded-lg p-4 border border-neutral-200 ml-4 cursor-pointer hover:bg-primary-50 hover:border-primary transition-all duration-200 group"
            onClick={() => handleAgentClick()}
          >
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-neutral-400 rounded-full flex items-center justify-center group-hover:bg-primary transition-colors duration-200">
                <span className="text-white font-bold text-lg">
                  {member.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-neutral-800 truncate">{member.name}</div>
                <div className="text-xs text-neutral-500 truncate">{member.email}</div>
                <div className="flex items-center mt-1 space-x-2">
                  <span className="text-xs text-neutral-600 font-medium">
                    {formatRoleLabel(member.role as CrmUserProfile['role'])}
                  </span>
                  <div className={`w-2 h-2 rounded-full ${member.status === 'active' ? 'bg-success' :
                    member.status === 'inactive' ? 'bg-neutral-400' :
                      'bg-error'
                    }`}></div>
                  <span className="text-xs text-neutral-500 capitalize">{member.status}</span>
                </div>
              </div>
              <i className="fas fa-chevron-right text-neutral-400 group-hover:text-primary transition-colors duration-200"></i>
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {managers.map((manager) => {
        const isCollapsed = collapsedManagers.has(manager.id)
        const hasAgents = agentsByManager[manager.id] && agentsByManager[manager.id].length > 0

        return (
          <div key={manager.id} className="bg-background-secondary rounded-lg border-2 border-neutral-200 hover:border-primary transition-colors duration-200 overflow-hidden">

            <div
              className="bg-gradient-to-r from-primary/10 to-primary/5 p-5 border-b border-neutral-200 cursor-pointer hover:from-primary/15 hover:to-primary/10 transition-all duration-200 group"
              onClick={() => handleManagerClick()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  <div className="w-14 h-14 bg-primary rounded-full flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform duration-200">
                    <i className="fas fa-user-tie text-white text-lg"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2">
                      <div className="text-base font-bold text-neutral-800 truncate">{manager.name}</div>
                      <div className={`w-2 h-2 rounded-full ${manager.status === 'active' ? 'bg-success' :
                        manager.status === 'inactive' ? 'bg-neutral-400' :
                          'bg-error'
                        }`}></div>
                    </div>
                    <div className="text-xs text-neutral-500 truncate">{manager.email}</div>
                    <div className="flex items-center mt-1 space-x-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary/20 text-primary">
                        <i className="fas fa-briefcase mr-1 text-xs"></i>
                        {formatRoleLabel(manager.role as CrmUserProfile['role'])}
                      </span>
                      <span className="text-xs text-neutral-500 capitalize">{manager.status}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {hasAgents && (
                    <button
                      onClick={(e) => toggleManager(manager.id, e)}
                      className="p-1.5 rounded-md hover:bg-primary/20 transition-colors duration-200"
                      title={isCollapsed ? 'Expand agents' : 'Collapse agents'}
                    >
                      <i className={`fas fa-chevron-down text-neutral-600 transition-transform duration-200 ${isCollapsed ? '' : 'rotate-180'}`}></i>
                    </button>
                  )}
                </div>
              </div>
            </div>


            {!isCollapsed && hasAgents && (
              <div className="p-4 space-y-2 bg-neutral-50/50">
                <div className="flex items-center mb-3">
                  <i className="fas fa-users text-primary text-sm mr-2"></i>
                  <span className="text-sm font-semibold text-neutral-700">Agents ({agentsByManager[manager.id].length})</span>
                </div>
                {agentsByManager[manager.id].map((agent, index) => (
                  <div
                    key={agent.id}
                    className="bg-white rounded-lg p-3 border border-neutral-200 ml-6 cursor-pointer hover:bg-primary-50 hover:border-primary transition-all duration-200 group relative"
                    onClick={() => handleAgentClick()}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-neutral-400 rounded-full flex items-center justify-center group-hover:bg-primary transition-colors duration-200 relative">
                        <span className="text-white font-bold text-sm">
                          {agent.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                        </span>
                        <div className="absolute -top-1 -right-1 w-3 h-3 bg-success rounded-full border-2 border-white"></div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <div className="text-sm font-semibold text-neutral-800 truncate">{agent.name}</div>
                          <div className={`w-1.5 h-1.5 rounded-full ${agent.status === 'active' ? 'bg-success' :
                            agent.status === 'inactive' ? 'bg-neutral-400' :
                              'bg-error'
                            }`}></div>
                        </div>
                        <div className="text-xs text-neutral-500 truncate">{agent.email}</div>
                        <div className="flex items-center mt-1 space-x-2">
                          <span className="text-xs text-neutral-600 font-medium">
                            {formatRoleLabel(agent.role as CrmUserProfile['role'])}
                          </span>
                          <span className="text-xs text-neutral-500 capitalize">{agent.status}</span>
                        </div>
                      </div>
                      <i className="fas fa-chevron-right text-neutral-300 group-hover:text-primary transition-colors duration-200 text-xs"></i>
                    </div>

                    {index < agentsByManager[manager.id].length - 1 && (
                      <div className="absolute left-8 bottom-0 w-0.5 h-3 bg-neutral-200"></div>
                    )}
                  </div>
                ))}
              </div>
            )}


            {!isCollapsed && (!agentsByManager[manager.id] || agentsByManager[manager.id].length === 0) && (
              <div className="p-6">
                <div className="text-center py-3 text-sm text-neutral-400">
                  <i className="fas fa-users text-3xl text-neutral-300 mb-2"></i>
                  <p className="mt-2">No agents under this manager</p>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function RecentLeadsList({ leads, navigate, showMoreButton = false, profile }: {
  leads: Array<{
    id: string;
    full_name: string | null;
    email: string | null;
    status: string | null;
    created_at: string;
    lead_source?: string | null;
    subsource?: string | null;
    assigned_user?: { id: string; name: string; email: string } | null;
  }>,
  navigate?: ReturnType<typeof useNavigate>;
  showMoreButton?: boolean;
  profile?: CrmUserProfile | null;
}) {
  const handleLeadClick = (e: React.MouseEvent<HTMLTableRowElement>, leadId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (navigate && leadId) {
      // Lead profile route is global, not role-prefixed
      navigate(`/leads/profile/${leadId}`)
    }
  }

  const handleShowMore = () => {
    if (navigate && profile) {
      navigate(getRoleBasedRoute('/leads', profile?.role))
    }
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-lg border border-neutral-200 bg-background-secondary shadow-sm">
        <div className="">
          <table className="w-full table-fixed divide-y divide-neutral-200">
            <thead className="bg-neutral-50">
              <tr>
                <th className="w-1/4 px-4 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Name</th>
                <th className="w-1/4 px-4 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Source</th>
                <th className="w-1/4 px-4 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Assigned Agent</th>
                <th className="w-1/4 px-4 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="bg-background-secondary divide-y divide-neutral-100">
              {leads.length > 0 ? (
                leads.map((lead, index) => (
                  <tr
                    key={lead.id}
                    className={`${index % 2 === 0 ? 'bg-background-secondary' : 'bg-neutral-50'} ${navigate ? 'cursor-pointer hover:bg-primary-50 transition-colors duration-200' : ''}`}
                    onClick={(e) => handleLeadClick(e, lead.id)}
                  >
                    <td className="px-4 py-4">
                      <div className="flex items-center min-w-0">
                        <div className="flex-shrink-0 w-8 h-8 bg-primary rounded-full flex items-center justify-center mr-3 shadow-sm">
                          <span className="text-white text-[10px] font-bold">
                            {(lead.full_name || 'N/A').split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                          </span>
                        </div>
                        <div className="truncate">
                          <div className="text-sm font-semibold text-neutral-800 truncate">{lead.full_name || 'N/A'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex px-2.5 py-1 text-[10px] font-medium rounded-md bg-info-light text-info-dark border border-info truncate max-w-full">
                        {lead.lead_source || 'N/A'}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {lead.assigned_user ? (
                        <div className="flex items-center min-w-0">
                          <div className="flex-shrink-0 w-6 h-6 bg-primary/10 rounded-full flex items-center justify-center mr-2">
                            <span className="text-primary text-[10px] font-bold">
                              {lead.assigned_user.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                            </span>
                          </div>
                          <div className="truncate">
                            <div className="text-sm font-medium text-neutral-800 truncate">{lead.assigned_user.name}</div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-neutral-400 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex px-2.5 py-1 text-[10px] font-semibold rounded-full truncate max-w-full ${lead.status === 'Qualified' ? 'bg-success-light text-success-dark border border-success/20' :
                        lead.status === 'Contacted' ? 'bg-info-light text-info border border-info/20' :
                          lead.status === 'Unqualified' ? 'bg-error-light text-error-dark border border-error/20' :
                            lead.status === 'Lost Lead' ? 'bg-neutral-100 text-neutral-800 border border-neutral-200' :
                              'bg-neutral-100 text-neutral-800 border border-neutral-200'
                        }`}>
                        {lead.status || 'Not Contacted'}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-sm text-neutral-500">
                    No recent leads found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {showMoreButton && leads.length > 0 && (
        <div className="flex justify-end">
          <button
            onClick={handleShowMore}
            className="flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium shadow-sm"
          >
            <i className="fas fa-arrow-right mr-2"></i>
            Show More
          </button>
        </div>
      )}
    </div>
  )
}

function TeamLeadsList({ leads, navigate }: { leads: Array<{ id: string; full_name: string | null; company: string | null; email: string | null; status: string | null; created_at: string; assigned_user?: { id: string; name: string; email: string } | null }>, navigate?: NavigateFunction | ((path: string) => void) }) {
  const handleLeadClick = (e: React.MouseEvent<HTMLTableRowElement>, leadId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (navigate && leadId) {
      // Lead profile route is global, not role-prefixed
      navigate(`/leads/profile/${leadId}`)
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border border-neutral-200">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-neutral-200">
          <thead className="bg-neutral-50">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Name</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Company</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Assigned Agent</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Created</th>
            </tr>
          </thead>
          <tbody className="bg-background-secondary divide-y divide-neutral-100">
            {leads.map((lead, index) => (
              <tr
                key={lead.id}
                className={`${index % 2 === 0 ? 'bg-background-secondary' : 'bg-neutral-50'} ${navigate ? 'cursor-pointer hover:bg-primary-50 transition-colors duration-200' : ''}`}
                onClick={(e) => handleLeadClick(e, lead.id)}
              >
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="w-8 h-8 bg-neutral-400 rounded-full flex items-center justify-center mr-3">
                      <span className="text-white text-xs font-bold">
                        {(lead.full_name || 'N/A').split(' ').map(n => n[0]).join('').toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-neutral-800">{lead.full_name || 'N/A'}</div>
                      {lead.email && (
                        <div className="text-xs text-neutral-500">{lead.email}</div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-600 font-medium">
                  {lead.company || 'N/A'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full ${lead.status === 'Qualified' ? 'bg-success-light text-success-dark' :
                    lead.status === 'Contacted' ? 'bg-info-light text-info' :
                      lead.status === 'Unqualified' ? 'bg-error-light text-error-dark' :
                        lead.status === 'Lost Lead' ? 'bg-neutral-100 text-neutral-800' :
                          'bg-neutral-100 text-neutral-800'
                    }`}>
                    {lead.status || 'Not Contacted'}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-600">
                  {lead.assigned_user ? (
                    <div className="flex items-center">
                      <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-2">
                        <span className="text-white text-xs font-bold">
                          {lead.assigned_user.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-neutral-800">{lead.assigned_user.name}</div>
                        <div className="text-xs text-neutral-500">{lead.assigned_user.email}</div>
                      </div>
                    </div>
                  ) : (
                    <span className="text-neutral-400 text-sm">Unassigned</span>
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                  {formatDate(lead.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const getDefaultCardOrder = (role: string | null | undefined): string[] => {
  switch (role) {
    case 'administrator':
      return ['admin-organizations', 'admin-deals', 'admin-tasks', 'admin-leads', 'admin-projects']
    case 'organization':
    case 'other':
      return ['org-leads', 'org-users', 'org-deals', 'org-tasks', 'org-projects']
    case 'manager':
      return ['mgr-leads', 'mgr-deals', 'mgr-agents', 'mgr-tasks', 'mgr-projects']
    case 'agent':
    default:
      return ['agt-all-leads', 'agt-contacted-leads', 'agt-tasks', 'agt-deals', 'agt-projects']
  }
}

function getMetricsCards({
  userRole,
  metrics,
  navigate,
  managerTeamMembers,
  teamMembers,
  activeCard,
  setActiveCard,
  agentCount,
  profile,
  contactedLeadsCount,
  cardOrder,
  draggedIndex,
  dragOverIndex,
  handleDragStart,
  handleDragOver,
  handleDrop,
  handleDragEnd,
  managerHasPermission
}: {
  userRole: string | null | undefined;
  metrics: DashboardMetrics;
  navigate: (path: string) => void;
  managerTeamMembers?: TeamMemberWithPerformance[];
  teamMembers?: CrmUserProfile[];
  activeCard?: string | null;
  setActiveCard?: (card: string | null) => void;
  agentCount?: number;
  profile?: CrmUserProfile | null;
  contactedLeadsCount?: number;
  cardOrder: string[];
  draggedIndex: number | null;
  dragOverIndex: number | null;
  handleDragStart: (e: React.DragEvent<HTMLDivElement>, index: number) => void;
  handleDragOver: (e: React.DragEvent<HTMLDivElement>, index: number) => void;
  handleDrop: (e: React.DragEvent<HTMLDivElement>, index: number) => void;
  handleDragEnd: (e: React.DragEvent<HTMLDivElement>) => void;
  managerHasPermission?: (permission: OrganizationPermission) => boolean;
}) {

  // Helper to navigate with role-based routes
  const navigateTo = (path: string) => {
    navigate(getRoleBasedRoute(path, profile?.role))
  }

  // Define config for each possible card ID
  const cardConfigs: Record<string, {
    title: React.ReactNode;
    value: React.ReactNode;
    icon?: string;
    onClick?: () => void;
    isActive?: boolean;
    variant?: string;
    subtext?: React.ReactNode;
  }> = {
    // Administrator
    'admin-organizations': {
      title: "Total Organizations",
      value: (metrics.organizations?.total || 0).toLocaleString(),
      icon: "fas fa-building",
      onClick: () => {
        setActiveCard?.('organizations')
        navigateTo('/organizations')
      },
      isActive: activeCard === 'organizations',
      variant: 'primary'
    },
    'admin-deals': {
      title: "Total Deals",
      value: metrics.deals.total.toLocaleString(),
      icon: "fas fa-handshake",
      onClick: () => {
        setActiveCard?.('deals')
        navigateTo('/deals')
      },
      isActive: activeCard === 'deals',
      variant: 'success'
    },
    'admin-tasks': {
      title: "Open Tasks",
      value: metrics.activities.total.toLocaleString(),
      icon: "fas fa-tasks",
      onClick: () => {
        setActiveCard?.('tasks')
        navigate(getRoleBasedRoute('/activities', profile?.role))
      },
      isActive: activeCard === 'tasks',
      variant: 'warning'
    },
    'admin-leads': {
      title: "Total Leads",
      value: metrics.leads.total.toLocaleString(),
      icon: "fas fa-chart-bar",
      onClick: () => {
        setActiveCard?.('leads')
        navigateTo('/leads')
      },
      isActive: activeCard === 'leads',
      variant: 'error'
    },
    'admin-projects': {
      title: "Projects",
      value: (metrics.projects?.total || 0).toLocaleString(),
      icon: "fas fa-folder",
      onClick: () => {
        setActiveCard?.('projects')
        navigateTo('/projects')
      },
      isActive: activeCard === 'projects',
      variant: 'info'
    },

    // Organization / Other
    'org-leads': {
      title: "Leads",
      value: metrics.leads.total.toLocaleString(),
      icon: "fas fa-chart-bar",
      onClick: () => {
        setActiveCard?.('leads')
        navigateTo('/leads')
      },
      isActive: activeCard === 'leads',
      variant: 'primary'
    },
    'org-users': {
      title: "Users",
      value: (teamMembers?.filter(member => member.role === 'manager' || member.role === 'agent').length || 0).toLocaleString(),
      icon: "fas fa-user-tie",
      onClick: () => {
        setActiveCard?.('users')
        navigate(getRoleBasedRoute('/my-organization', profile?.role))
      },
      isActive: activeCard === 'users',
      variant: 'success'
    },
    'org-deals': {
      title: "Deals",
      value: metrics.deals.total.toLocaleString(),
      icon: "fas fa-handshake",
      onClick: () => {
        setActiveCard?.('deals')
        navigateTo('/deals')
      },
      isActive: activeCard === 'deals',
      variant: 'warning'
    },
    'org-tasks': {
      title: "Open Tasks",
      value: metrics.activities.total.toLocaleString(),
      icon: "fas fa-tasks",
      onClick: () => {
        sessionStorage.removeItem('activitiesLeadId')
        setActiveCard?.('tasks')
        navigate(getRoleBasedRoute('/activities', profile?.role))
      },
      isActive: activeCard === 'tasks',
      variant: 'error'
    },
    'org-projects': {
      title: "Projects",
      value: (metrics.projects?.total || 0).toLocaleString(),
      icon: "fas fa-folder",
      onClick: () => {
        setActiveCard?.('projects')
        navigateTo('/projects')
      },
      isActive: activeCard === 'projects',
      variant: 'info'
    },

    // Manager
    'mgr-leads': {
      title: "Team Leads",
      value: metrics.leads.total.toLocaleString(),
      icon: "fas fa-chart-bar",
      onClick: () => {
        setActiveCard?.('leads')
        navigateTo('/leads')
      },
      isActive: activeCard === 'leads',
      variant: 'primary'
    },
    'mgr-deals': {
      title: "Team Deals",
      value: metrics.deals.total.toLocaleString(),
      icon: "fas fa-handshake",
      onClick: () => {
        setActiveCard?.('deals')
        navigateTo('/deals')
      },
      isActive: activeCard === 'deals',
      variant: 'success'
    },
    'mgr-agents': {
      title: "Total Agents",
      value: (managerTeamMembers?.length || agentCount || 0).toLocaleString(),
      icon: "fas fa-users",
      onClick: () => {
        setActiveCard?.('agents')
        navigate('/organization/team')
      },
      isActive: activeCard === 'agents',
      variant: 'info'
    },
    'mgr-tasks': {
      title: "Open Tasks",
      value: metrics.activities.total.toLocaleString(),
      icon: "fas fa-tasks",
      onClick: () => {
        setActiveCard?.('tasks')
        navigate(getRoleBasedRoute('/activities', profile?.role))
      },
      isActive: activeCard === 'tasks',
      variant: 'warning'
    },
    'mgr-projects': {
      title: "Total Projects",
      value: (metrics.projects?.total || 0).toLocaleString(),
      icon: "fas fa-folder",
      onClick: () => {
        setActiveCard?.('projects')
        navigateTo('/projects')
      },
      isActive: activeCard === 'projects',
      variant: 'error'
    },

    // Agent
    'agt-all-leads': {
      title: "All Leads",
      value: metrics.leads.total.toLocaleString(),
      icon: "fas fa-chart-bar",
      onClick: () => {
        setActiveCard?.('all-leads')
        navigateTo('/leads?status=all')
      },
      isActive: activeCard === 'all-leads',
      variant: 'primary'
    },
    'agt-contacted-leads': {
      title: "Contacted Leads",
      value: (contactedLeadsCount || 0).toLocaleString(),
      icon: "fas fa-phone",
      onClick: () => {
        setActiveCard?.('contacted-leads')
        navigateTo('/leads?status=Contacted')
      },
      isActive: activeCard === 'contacted-leads',
      variant: 'success'
    },
    'agt-tasks': {
      title: "Open Tasks",
      value: metrics.activities.total.toLocaleString(),
      icon: "fas fa-tasks",
      onClick: () => {
        setActiveCard?.('tasks')
        navigate(getRoleBasedRoute('/activities', profile?.role))
      },
      isActive: activeCard === 'tasks',
      variant: 'warning'
    },
    'agt-deals': {
      title: "All Deals",
      value: metrics.deals.total.toLocaleString(),
      icon: "fas fa-handshake",
      onClick: () => {
        setActiveCard?.('deals')
        navigateTo('/deals')
      },
      isActive: activeCard === 'deals',
      variant: 'info'
    },
    'agt-projects': {
      title: "Total Projects",
      value: (metrics.projects?.total || 0).toLocaleString(),
      icon: "fas fa-folder",
      onClick: () => {
        setActiveCard?.('projects')
        navigateTo('/projects')
      },
      isActive: activeCard === 'projects',
      variant: 'error'
    }
  }

  const currentOrder = cardOrder.length > 0 ? cardOrder : getDefaultCardOrder(userRole)

  // For managers, filter out stat cards whose module is not assigned
  const managerCardModuleMap: Record<string, OrganizationPermission> = {
    'mgr-leads': 'module_access_leads',
    'mgr-deals': 'module_access_deals',
    'mgr-tasks': 'module_access_tasks',
    'mgr-projects': 'module_access_inventory',
    'mgr-agents': 'module_access_team',
  }

  const filteredOrder = userRole === 'manager' && managerHasPermission
    ? currentOrder.filter(cardId => {
        const requiredPermission = managerCardModuleMap[cardId]
        if (!requiredPermission) return true // No module gate (agents, projects)
        return managerHasPermission(requiredPermission)
      })
    : currentOrder

  const parseNumericValue = (val: React.ReactNode): number => {
    if (typeof val === 'number') return val
    if (typeof val === 'string') {
      const parsed = parseInt(val.replace(/,/g, ''), 10)
      return isNaN(parsed) ? 0 : parsed
    }
    return 0
  }

  return (
    <>
      {filteredOrder.map((cardId, index) => {
        const config = cardConfigs[cardId]
        if (!config) return null

        return (
          <StatCard
            key={cardId}
            title={config.title}
            value={<CountUp value={parseNumericValue(config.value)} />}
            icon={config.icon}
            onClick={config.onClick}
            isActive={config.isActive}
            variant={config.variant}
            subtext={config.subtext}
            draggable={true}
            onDragStart={(e) => handleDragStart(e, index)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDragEnd={handleDragEnd}
            onDrop={(e) => handleDrop(e, index)}
            isDragging={draggedIndex === index}
            isDragOver={dragOverIndex === index}
          />
        )
      })}
    </>
  )
}

function getRoleSpecificSections(
  userRole: string | null | undefined,
  teamMembers: CrmUserProfile[] | undefined,
  recentLeads: LeadRow[] | undefined,
  recentTasks?: DashboardTask[] | undefined,
  pipelineStages?: PipelineStage[] | undefined,
  metrics?: DashboardMetrics | undefined,
  navigate?: (path: string) => void,
  user?: CrmUserProfile | null,
  pipelineDateRange?: { startYear: number; startMonth: number; endYear: number; endMonth: number },
  setPipelineDateRange?: (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => void,
  pipelineLoading?: boolean,
  pipelineAnalyticsData?: PipelineAnalyticsData[],
  managerTeamMembers?: TeamMemberWithPerformance[] | undefined,
  loadManagerData?: () => void,
  profile?: CrmUserProfile | null,
  inventoryData?: InventoryDashboardData | null,
  inventoryLoading?: boolean,
  projects?: { id: string, name: string }[],
  selectedProjectId?: string,
  setSelectedProjectId?: (id: string) => void,
  hasPermission?: (permission: OrganizationPermission) => boolean
) {
  switch (userRole) {
    case 'administrator':
      return null

    case 'organization':
    case 'other':
      return (
        <>
          {teamMembers && teamMembers.length > 0 && (
            <div className="mb-8">
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    Team Overview
                  </h2>
                </div>
                <div className="p-6">
                  <TeamMembersList members={teamMembers} navigate={navigate} />
                </div>
              </div>
            </div>
          )}
          {/* Recent Leads and Empty Container Row */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8">
            {/* Recent Leads for Organization/Trainer */}
            {recentLeads && recentLeads.filter(l => l.status !== 'Qualified').length > 0 && (
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                    <i className="fas fa-users w-5 h-5 mr-2 text-neutral-600"></i>
                    Recent Leads
                  </h2>
                  <p className="text-sm text-neutral-600 mt-1">Latest 10 leads from your organization</p>
                </div>
                <div>
                  <RecentLeadsList
                    leads={recentLeads.filter(l => l.status !== 'Qualified').map(lead => {
                      const assignedUser = 'assigned_user' in lead && lead.assigned_user &&
                        typeof lead.assigned_user === 'object' &&
                        'id' in lead.assigned_user &&
                        'name' in lead.assigned_user &&
                        'email' in lead.assigned_user
                        ? lead.assigned_user as { id: string; name: string; email: string }
                        : null;
                      return {
                        id: lead.id,
                        full_name: lead.full_name,
                        email: lead.email,
                        status: lead.status,
                        created_at: lead.created_at,
                        lead_source: lead.lead_source,
                        subsource: lead.subsource,
                        assigned_user: assignedUser
                      };
                    })}
                    navigate={navigate as NavigateFunction}
                    showMoreButton={true}
                    profile={profile}
                  />
                </div>
              </div>
            )}

            {/* Inventory Distribution */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col items-center">
              <div className="w-full mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <h2 className="text-xl font-bold text-neutral-900 flex items-center">
                  <i className="fas fa-boxes w-6 h-6 mr-2 text-neutral-600"></i>
                  Inventory Distribution
                </h2>

                {/* Project Selector Dropdown */}
                <div className="relative min-w-[200px]">
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId?.(e.target.value)}
                    className="w-full bg-white border border-neutral-200 text-neutral-700 py-2 px-4 pr-8 rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer text-sm font-medium"
                  >
                    <option value="">All Projects</option>
                    {projects?.map(project => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-neutral-500">
                    <i className="fas fa-chevron-down text-xs"></i>
                  </div>
                </div>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center gap-10 w-full pb-6">
                {inventoryLoading ? (
                  <div className="w-full flex items-center justify-center h-64">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
                  </div>
                ) : inventoryData ? (
                  <>
                    <div className="w-full max-w-[700px] h-[450px] relative">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={[
                              { name: 'Available', value: inventoryData.metrics.availableUnits.value, color: '#fbbf24' },
                              { name: 'Booked', value: inventoryData.metrics.bookedUnits.value, color: '#f97316' },
                              { name: 'Hold', value: inventoryData.metrics.holdUnits.value, color: '#ec4899' },
                              { name: 'Strong Hold', value: inventoryData.metrics.strongHoldUnits.value, color: '#ef4444' },
                              { name: 'Registered', value: inventoryData.metrics.soldUnits.value, color: '#06b6d4' }
                            ]}
                            cx="50%"
                            cy="50%"
                            innerRadius={110}
                            outerRadius={160}
                            paddingAngle={5}
                            dataKey="value"
                            animationBegin={0}
                            animationDuration={1500}
                            animationEasing="ease-out"
                          >
                            {[
                              '#fbbf24', // Available
                              '#f97316', // Booked
                              '#ec4899', // Hold
                              '#ef4444', // Strong Hold
                              '#06b6d4'  // Registered
                            ].map((color, index) => (
                              <Cell key={`cell-${index}`} fill={color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-base text-neutral-500 font-bold uppercase tracking-wider">Total Units</span>
                        <span className="text-5xl font-black text-neutral-900">
                          {inventoryData.metrics.totalUnits.value.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 px-6">
                      <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-amber-600 font-bold uppercase mb-2">Total Available</p>
                        <p className="text-2xl font-black text-amber-700">{inventoryData.metrics.availableUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-orange-600 font-bold uppercase mb-2">Total Booked</p>
                        <p className="text-2xl font-black text-orange-700">{inventoryData.metrics.bookedUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-pink-50 rounded-2xl border border-pink-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-pink-600 font-bold uppercase mb-2">Total Hold</p>
                        <p className="text-2xl font-black text-pink-700">{inventoryData.metrics.holdUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-red-50 rounded-2xl border border-red-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-red-600 font-bold uppercase mb-2">Total Strong Hold</p>
                        <p className="text-2xl font-black text-red-700">{inventoryData.metrics.strongHoldUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-cyan-50 rounded-2xl border border-cyan-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all col-span-2 sm:col-span-1 lg:col-span-1">
                        <p className="text-[10px] text-cyan-600 font-bold uppercase mb-2">Registered Unit</p>
                        <p className="text-2xl font-black text-cyan-700">{inventoryData.metrics.soldUnits.value.toLocaleString()}</p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="w-full text-center text-neutral-500 py-12">No inventory data available</div>
                )}
              </div>
            </div>
          </div>

        </>
      )

    case 'manager': {
      // Build inventory pie data based on only_view_available_units permission
      const onlyViewAvailable = hasPermission?.('only_view_available_units') ?? false
      const managerPieData = inventoryData ? (
        onlyViewAvailable
          ? [
              { name: 'Available', value: inventoryData.metrics.availableUnits.value, color: '#fbbf24' }
            ]
          : [
              { name: 'Available', value: inventoryData.metrics.availableUnits.value, color: '#fbbf24' },
              { name: 'Hold', value: inventoryData.metrics.holdUnits.value, color: '#ec4899' }
            ]
      ) : []
      const managerPieColors = managerPieData.map(d => d.color)
      const managerPieTotal = managerPieData.reduce((sum, d) => sum + d.value, 0)
      const managerHasCallAccess = hasPermission?.('module_access_calls') ?? true
      const managerHasInventoryAccess = hasPermission?.('module_access_inventory') ?? true
      return (
        <>
          {/* Inventory Distribution */}
          {managerHasInventoryAccess && (
          <div className="mb-8">
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col items-center">
              <div className="w-full mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <h2 className="text-xl font-bold text-neutral-900 flex items-center">
                  <i className="fas fa-boxes w-6 h-6 mr-2 text-neutral-600"></i>
                  Inventory Distribution
                </h2>

                {/* Project Selector Dropdown */}
                <div className="relative min-w-[200px]">
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId?.(e.target.value)}
                    className="w-full bg-white border border-neutral-200 text-neutral-700 py-2 px-4 pr-8 rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer text-sm font-medium"
                  >
                    <option value="">All Projects</option>
                    {projects?.map(project => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-neutral-500">
                    <i className="fas fa-chevron-down text-xs"></i>
                  </div>
                </div>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center gap-10 w-full pb-6">
                {inventoryLoading ? (
                  <div className="w-full flex items-center justify-center h-64">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
                  </div>
                ) : inventoryData ? (
                  <>
                    <div className="w-full max-w-[700px] h-[450px] relative">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={managerPieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={110}
                            outerRadius={160}
                            paddingAngle={5}
                            dataKey="value"
                            animationBegin={0}
                            animationDuration={1500}
                            animationEasing="ease-out"
                          >
                            {managerPieColors.map((color, index) => (
                              <Cell key={`cell-${index}`} fill={color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-base text-neutral-500 font-bold uppercase tracking-wider">Total Units</span>
                        <span className="text-5xl font-black text-neutral-900">
                          {managerPieTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className={`w-full grid gap-4 px-6 ${onlyViewAvailable ? 'grid-cols-1 max-w-[300px] mx-auto' : 'grid-cols-2 max-w-[500px] mx-auto'}`}>
                      <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-amber-600 font-bold uppercase mb-2">Total Available</p>
                        <p className="text-2xl font-black text-amber-700">{inventoryData.metrics.availableUnits.value.toLocaleString()}</p>
                      </div>
                      {!onlyViewAvailable && (
                        <div className="p-4 bg-pink-50 rounded-2xl border border-pink-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                          <p className="text-[10px] text-pink-600 font-bold uppercase mb-2">Total Hold</p>
                          <p className="text-2xl font-black text-pink-700">{inventoryData.metrics.holdUnits.value.toLocaleString()}</p>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="w-full text-center text-neutral-500 py-12">No inventory data available</div>
                )}
              </div>
            </div>
          </div>
          )}

          {/* Manager-specific sections grid */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 mb-8">

            {(hasPermission?.('module_access_team') ?? true) && pipelineDateRange && setPipelineDateRange && pipelineLoading !== undefined && (
              <div className="h-full min-w-0">
                <div className="bg-background-secondary p-3 rounded-lg shadow-lg border h-full flex flex-col min-w-0">
                  <div className="mb-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                        <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                        </svg>
                        Pipeline Overview
                      </h2>
                      <PipelineAnalyticsControls
                        dateRange={pipelineDateRange}
                        onDateRangeChange={setPipelineDateRange}
                        loading={pipelineLoading}
                      />
                    </div>
                  </div>
                  <div className="flex-1">
                    <PipelineAnalyticsChart data={pipelineAnalyticsData} loading={pipelineLoading} userRole={user?.role} />
                  </div>
                </div>
              </div>
            )}


            {managerHasCallAccess && (
              <div className="h-full min-w-0">
                <MissedCallNotifications />
              </div>
            )}
          </div>


          {(hasPermission?.('module_access_leads') ?? true) && recentLeads && recentLeads.filter(l => l.status !== 'Qualified').length > 0 && (
            <div className="mb-8">
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                    </svg>
                    Team Leads
                  </h2>
                </div>
                <div className="p-6">
                  <TeamLeadsList leads={recentLeads.filter(l => l.status !== 'Qualified') as LeadRow[]} navigate={navigate} />
                </div>
              </div>
            </div>
          )}
        </>
      )
    }

    case 'agent':
    default:
      return (
        <>
          {/* Inventory Distribution */}
          <div className="mb-8">
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col items-center">
              <div className="w-full mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <h2 className="text-xl font-bold text-neutral-900 flex items-center">
                  <i className="fas fa-boxes w-6 h-6 mr-2 text-neutral-600"></i>
                  Inventory Distribution
                </h2>

                {/* Project Selector Dropdown */}
                <div className="relative min-w-[200px]">
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId?.(e.target.value)}
                    className="w-full bg-white border border-neutral-200 text-neutral-700 py-2 px-4 pr-8 rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer text-sm font-medium"
                  >
                    <option value="">All Projects</option>
                    {projects?.map(project => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-neutral-500">
                    <i className="fas fa-chevron-down text-xs"></i>
                  </div>
                </div>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center gap-10 w-full pb-6">
                {inventoryLoading ? (
                  <div className="w-full flex items-center justify-center h-64">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
                  </div>
                ) : inventoryData ? (
                  <>
                    <div className="w-full max-w-[700px] h-[450px] relative">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={[
                              { name: 'Available', value: inventoryData.metrics.availableUnits.value, color: '#fbbf24' },
                              { name: 'Booked', value: inventoryData.metrics.bookedUnits.value, color: '#f97316' },
                              { name: 'Hold', value: inventoryData.metrics.holdUnits.value, color: '#ec4899' },
                              { name: 'Strong Hold', value: inventoryData.metrics.strongHoldUnits.value, color: '#ef4444' },
                              { name: 'Registered', value: inventoryData.metrics.soldUnits.value, color: '#06b6d4' }
                            ]}
                            cx="50%"
                            cy="50%"
                            innerRadius={110}
                            outerRadius={160}
                            paddingAngle={5}
                            dataKey="value"
                            animationBegin={0}
                            animationDuration={1500}
                            animationEasing="ease-out"
                          >
                            {[
                              '#fbbf24', // Available
                              '#f97316', // Booked
                              '#ec4899', // Hold
                              '#ef4444', // Strong Hold
                              '#06b6d4'  // Registered
                            ].map((color, index) => (
                              <Cell key={`cell-${index}`} fill={color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-base text-neutral-500 font-bold uppercase tracking-wider">Total Units</span>
                        <span className="text-5xl font-black text-neutral-900">
                          {inventoryData.metrics.totalUnits.value.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 px-6">
                      <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-neutral-500 font-bold uppercase mb-2">Total Available</p>
                        <p className="text-2xl font-black text-neutral-900">{inventoryData.metrics.availableUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-neutral-500 font-bold uppercase mb-2">Total Booked</p>
                        <p className="text-2xl font-black text-neutral-900">{inventoryData.metrics.bookedUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-neutral-500 font-bold uppercase mb-2">Total Hold</p>
                        <p className="text-2xl font-black text-neutral-900">{inventoryData.metrics.holdUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all">
                        <p className="text-[10px] text-neutral-500 font-bold uppercase mb-2">Total Strong Hold</p>
                        <p className="text-2xl font-black text-neutral-900">{inventoryData.metrics.strongHoldUnits.value.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col items-center text-center shadow-sm hover:shadow-md transition-all col-span-2 sm:col-span-1 lg:col-span-1">
                        <p className="text-[10px] text-neutral-500 font-bold uppercase mb-2">Registered Unit</p>
                        <p className="text-2xl font-black text-neutral-900">{inventoryData.metrics.soldUnits.value.toLocaleString()}</p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="w-full text-center text-neutral-500 py-12">No inventory data available</div>
                )}
              </div>
            </div>
          </div>


          {/* Recent Leads for Agent */}
          {recentLeads && recentLeads.filter(l => l.status !== 'Qualified').length > 0 && (
            <div className="mb-8">
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                    </svg>
                    My Recent Leads
                  </h2>
                </div>
                <div className="p-6">
                  <RecentLeadsList leads={recentLeads.filter(l => l.status !== 'Qualified')} navigate={navigate as NavigateFunction} profile={profile} />
                </div>
              </div>
            </div>
          )}
        </>
      )
  }
}

// System Analytics Chart Component
function SystemAnalyticsChart({ data, loading }: { data?: Array<{ month: string; organizations: number; managers: number; agents: number; leads: number }>, loading?: boolean }) {
  const [chartType, setChartType] = useState<'area' | 'bar' | 'pie'>('area');

  // Show loading state
  if (loading) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-6 border border-neutral-200 rounded-lg min-h-[350px] flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-neutral-600 font-medium">Loading analytics data...</p>
          </div>
        </div>
      </div>
    )
  }

  // Use real data if available, otherwise show empty state
  if (!data || data.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-6 border border-neutral-200 rounded-lg min-h-[350px] flex items-center justify-center">
          <div className="text-center">
            <svg className="w-12 h-12 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <p className="text-neutral-600 font-medium">No analytics data available</p>
            <p className="text-neutral-400 text-sm mt-1">Data will appear as organizations and agents are created</p>
          </div>
        </div>
      </div>
    )
  }

  const pieData = [
    { name: 'Organizations', value: data.reduce((sum, item) => sum + (item.organizations || 0), 0), color: 'var(--color-chart-green-light)' },
    { name: 'Managers', value: data.reduce((sum, item) => sum + (item.managers || 0), 0), color: 'var(--color-error)' },
    { name: 'Agents', value: data.reduce((sum, item) => sum + (item.agents || 0), 0), color: 'var(--color-warning)' },
    { name: 'Leads', value: data.reduce((sum, item) => sum + (item.leads || 0), 0), color: 'var(--color-chart-purple)' },
  ].filter(item => item.value > 0);

  return (
    <div className="h-full flex flex-col">
      <div className="flex justify-end mb-4 px-2">
        <div className="bg-neutral-100 p-1 rounded-lg flex items-center shadow-inner">
          <button
            onClick={() => setChartType('area')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'area'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-area"></i>
            Area
          </button>
          <button
            onClick={() => setChartType('bar')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'bar'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-bar"></i>
            Bar
          </button>
          <button
            onClick={() => setChartType('pie')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'pie'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-pie"></i>
            Pie
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-[350px]">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart
              data={data}
              margin={{ top: 5, right: 30, left: 10, bottom: 20 }}
            >
              <defs>
                <linearGradient id="gradient-sys-organizations" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-chart-green-light)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-chart-green-light)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-sys-managers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-error)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-error)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-sys-agents" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-warning)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-warning)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-sys-leads" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-chart-purple)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-chart-purple)" stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px', fontWeight: 500 }}
                tick={{ fill: 'var(--color-neutral-600)' }}
                axisLine={false}
                tickLine={false}
                dy={10}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px' }}
                axisLine={false}
                tickLine={false}
                dx={-10}
              />
              <Tooltip content={<CustomFrostedTooltip />} />
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
              <Area type="monotone" dataKey="organizations" stroke="var(--color-chart-green-light)" strokeWidth={3} fill="url(#gradient-sys-organizations)" dot={{ fill: 'var(--color-chart-green-light)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Organizations" />
              <Area type="monotone" dataKey="managers" stroke="var(--color-error)" strokeWidth={3} fill="url(#gradient-sys-managers)" dot={{ fill: 'var(--color-error)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Managers" />
              <Area type="monotone" dataKey="agents" stroke="var(--color-warning)" strokeWidth={3} fill="url(#gradient-sys-agents)" dot={{ fill: 'var(--color-warning)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Agents" />
              <Area type="monotone" dataKey="leads" stroke="var(--color-chart-purple)" strokeWidth={3} fill="url(#gradient-sys-leads)" dot={{ fill: 'var(--color-chart-purple)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Leads" />
            </AreaChart>
          ) : chartType === 'bar' ? (
            <BarChart
              data={data}
              margin={{ top: 5, right: 30, left: 10, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px', fontWeight: 500 }}
                tick={{ fill: 'var(--color-neutral-600)' }}
                axisLine={false}
                tickLine={false}
                dy={10}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px' }}
                axisLine={false}
                tickLine={false}
                dx={-10}
              />
              <Tooltip
                cursor={{ fill: 'rgba(0, 0, 0, 0.04)' }}
                contentStyle={{
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  border: 'none',
                  borderRadius: '12px',
                  boxShadow: '0 8px 16px -4px rgba(0, 0, 0, 0.1), 0 4px 8px -2px rgba(0, 0, 0, 0.05)',
                  padding: '12px',
                }}
                labelStyle={{ fontWeight: 700, marginBottom: '8px', color: 'var(--color-neutral-800)' }}
              />
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
              <Bar dataKey="organizations" fill="var(--color-chart-green-light)" radius={[4, 4, 0, 0]} name="Organizations" />
              <Bar dataKey="managers" fill="var(--color-error)" radius={[4, 4, 0, 0]} name="Managers" />
              <Bar dataKey="agents" fill="var(--color-warning)" radius={[4, 4, 0, 0]} name="Agents" />
              <Bar dataKey="leads" fill="var(--color-chart-purple)" radius={[4, 4, 0, 0]} name="Leads" />
            </BarChart>
          ) : (
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="45%"
                innerRadius={80}
                outerRadius={120}
                paddingAngle={5}
                dataKey="value"
                label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  border: 'none',
                  borderRadius: '12px',
                  boxShadow: '0 8px 16px -4px rgba(0, 0, 0, 0.1), 0 4px 8px -2px rgba(0, 0, 0, 0.05)',
                  padding: '12px',
                }}
              />
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}


// Pipeline Analytics Controls Component (matches SystemAnalyticsControls exactly)
function PipelineAnalyticsControls({
  dateRange,
  onDateRangeChange,
  loading
}: {
  dateRange: { startYear: number; startMonth: number; endYear: number; endMonth: number }
  onDateRangeChange: (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => void
  loading: boolean
}) {
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ]

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i)
  const endYears = years.filter(year => year >= dateRange.startYear)

  const isEndMonthDisabled = (monthIndex: number) =>
    dateRange.endYear === dateRange.startYear && monthIndex < dateRange.startMonth

  const ensureEndNotBeforeStart = (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => {
    const start = new Date(range.startYear, range.startMonth, 1).getTime()
    const end = new Date(range.endYear, range.endMonth, 1).getTime()

    if (end < start) {
      return { ...range, endYear: range.startYear, endMonth: range.startMonth }
    }

    return range
  }

  const handleStartYearChange = (year: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, startYear: year }))
  }

  const handleStartMonthChange = (month: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, startMonth: month }))
  }

  const handleEndYearChange = (year: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, endYear: year }))
  }

  const handleEndMonthChange = (month: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, endMonth: month }))
  }

  return (
    <div className="flex items-center space-x-4">
      <div className="flex items-center space-x-2">
        <span className="text-sm text-neutral-600 font-medium">From:</span>
        <select
          value={dateRange.startYear}
          onChange={(e) => handleStartYearChange(Number(e.target.value))}
          disabled={loading}
          className="text-sm border border-neutral-300 rounded px-2 py-1 bg-background-secondary disabled:opacity-50"
        >
          {years.map(year => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>
        <select
          value={dateRange.startMonth}
          onChange={(e) => handleStartMonthChange(Number(e.target.value))}
          disabled={loading}
          className="text-sm border border-neutral-300 rounded px-2 py-1 bg-background-secondary disabled:opacity-50"
        >
          {months.map((month, index) => (
            <option key={index} value={index}>{month}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center space-x-2">
        <span className="text-sm text-neutral-600 font-medium">To:</span>
        <select
          value={dateRange.endYear}
          onChange={(e) => handleEndYearChange(Number(e.target.value))}
          disabled={loading}
          className="text-sm border border-neutral-300 rounded px-2 py-1 bg-background-secondary disabled:opacity-50"
        >
          {endYears.map(year => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>
        <select
          value={dateRange.endMonth}
          onChange={(e) => handleEndMonthChange(Number(e.target.value))}
          disabled={loading}
          className="text-sm border border-neutral-300 rounded px-2 py-1 bg-background-secondary disabled:opacity-50"
        >
          {months.map((month, index) => (
            <option key={index} value={index} disabled={isEndMonthDisabled(index)}>
              {month}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

// System Analytics Controls Component
function SystemAnalyticsControls({
  dateRange,
  onDateRangeChange,
  loading
}: {
  dateRange: { startYear: number; startMonth: number; endYear: number; endMonth: number }
  onDateRangeChange: (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => void
  loading: boolean
}) {
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i) // Last 5 years
  const endYears = years.filter(year => year >= dateRange.startYear)
  const months = [
    { value: 0, label: 'Jan' },
    { value: 1, label: 'Feb' },
    { value: 2, label: 'Mar' },
    { value: 3, label: 'Apr' },
    { value: 4, label: 'May' },
    { value: 5, label: 'Jun' },
    { value: 6, label: 'Jul' },
    { value: 7, label: 'Aug' },
    { value: 8, label: 'Sep' },
    { value: 9, label: 'Oct' },
    { value: 10, label: 'Nov' },
    { value: 11, label: 'Dec' }
  ]

  const isEndMonthDisabled = (monthValue: number) =>
    dateRange.endYear === dateRange.startYear && monthValue < dateRange.startMonth

  const ensureEndNotBeforeStart = (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => {
    const start = new Date(range.startYear, range.startMonth, 1).getTime()
    const end = new Date(range.endYear, range.endMonth, 1).getTime()

    if (end < start) {
      return { ...range, endYear: range.startYear, endMonth: range.startMonth }
    }

    return range
  }

  const handleStartYearChange = (year: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, startYear: year }))
  }

  const handleStartMonthChange = (month: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, startMonth: month }))
  }

  const handleEndYearChange = (year: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, endYear: year }))
  }

  const handleEndMonthChange = (month: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, endMonth: month }))
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-neutral-600 font-medium">From:</span>
      <select
        value={dateRange.startYear}
        onChange={(e) => handleStartYearChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {years.map(year => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
      <select
        value={dateRange.startMonth}
        onChange={(e) => handleStartMonthChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {months.map(month => (
          <option key={month.value} value={month.value}>{month.label}</option>
        ))}
      </select>

      <span className="text-neutral-600 font-medium">To:</span>
      <select
        value={dateRange.endYear}
        onChange={(e) => handleEndYearChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {endYears.map(year => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
      <select
        value={dateRange.endMonth}
        onChange={(e) => handleEndMonthChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {months.map(month => (
          <option key={month.value} value={month.value} disabled={isEndMonthDisabled(month.value)}>
            {month.label}
          </option>
        ))}
      </select>
    </div>
  )
}

// Quick Actions Panel Component
function QuickActionsPanel() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()

  const actions = [
    {
      title: 'Manage Organizations',
      description: 'View all organizations',
      icon: '📋',
      onClick: () => navigate(getRoleBasedRoute('/organizations', profile?.role)),
      color: 'bg-success-light hover:bg-success border-success'
    }
  ]


  return (
    <div className="space-y-3">
      {actions.map((action, index) => (
        <button
          key={index}
          onClick={action.onClick}
          className={`w-full p-4 rounded-lg border transition-colors duration-200 cursor-pointer ${action.color}`}
        >
          <div className="flex items-center space-x-3">
            <div className="text-2xl">{action.icon}</div>
            <div className="text-left">
              <div className="font-semibold text-neutral-800">{action.title}</div>
              <div className="text-sm text-neutral-600">{action.description}</div>
            </div>
          </div>
        </button>
      ))}
    </div>
  )
}

