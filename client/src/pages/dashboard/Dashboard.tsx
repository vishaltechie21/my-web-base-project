import { useDashboardData } from '../../hooks/useDashboardData'
import { formatRoleLabel } from '../../utils/permissions'
import type { CrmUserProfile } from '../../types/user'
import type { DashboardMetrics, SystemAnalyticsData, PipelineAnalyticsData, DashboardTask, PipelineStage } from '../../services/dashboardService'
import type { Database } from '../../../../supabase/types/database.types'
import { useNavigate, type NavigateFunction } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, BarChart as RechartsBarChart, Bar } from 'recharts'
import type { Props as LegendContentProps } from 'recharts/types/component/DefaultLegendContent'
import { useState, useEffect, useCallback, type ReactNode } from 'react'
import { 
  AlertCircle, 
  Target, 
  Handshake, 
  ClipboardList, 
  BarChart, 
  PlusCircle, 
  ArrowRight, 
  UserRound,
  Users,
  Briefcase,
  ChevronRight,
  ChevronDown,
  Building2
} from 'lucide-react'
import SectionCard from '../../components/ui/SectionCard'
import { DashboardService } from '../../services/dashboardService'
import { ManagerService } from '../../services/managerService'
import { inventoryDashboardService, type InventoryDashboardData } from '../../services/inventoryDashboardService'
import MissedCallNotifications from '../../components/MissedCallNotifications'
import TaskWidget from '../../components/TaskWidget'
import Avatar from '../../components/Avatar'
import Loader from '../../components/Loader'
import { supabase } from '../../../../supabase/lib/supabase'
import { formatDate } from '../../utils/dateFormat'

type LeadRow = Database['public']['Tables']['leads']['Row']
type UserRow = Database['public']['Tables']['users']['Row']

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

export default function Dashboard() {
  const { data: dashboardData, loading, error, user } = useDashboardData()
  const { data: profile } = useProfile()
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

  // Load manager data when user changes
  useEffect(() => {
    if (user?.role === 'manager') {
      loadManagerData()

      // Also query agent count directly for faster display
      const fetchAgentCount = async () => {
        try {
          const { count, error } = await supabase
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('parent_id', user.id)
            .eq('role', 'agent')

          if (!error && count !== null) {
            setAgentCount(count)
          }
        } catch (error) {
          console.error('Error fetching agent count:', error)
        }
      }

      fetchAgentCount()
    } else {
      setAgentCount(0)
    }
  }, [user, loadManagerData])

  // Fetch lead counts for agent role (non-contacted, contacted, and other)
  useEffect(() => {
    let isMounted = true

    const fetchLeadCounts = async () => {
      if (!profile || profile.role !== 'agent') {
        setNonContactedLeadsCount(0)
        setContactedLeadsCount(0)
        return
      }

      try {
        // Fetch non-contacted leads count (exclude deals)
        const { count: nonContactedCount, error: nonContactedError } = await supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .or('is_deal.is.null,is_deal.eq.false')
          .eq('assigned_to', profile.id)
          .eq('status', 'Not Contacted')

        // Fetch contacted leads count (exclude deals)
        const { count: contactedCount, error: contactedError } = await supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .or('is_deal.is.null,is_deal.eq.false')
          .eq('assigned_to', profile.id)
          .eq('status', 'Contacted')

        // Fetch other leads count (status other than Contacted and Not Contacted, exclude deals)
        // Logic: is_deal is null or false, AND status is NOT "Contacted", AND status is NOT "Not Contacted"
        // Since Supabase doesn't easily support "NOT IN", fetch all leads and filter in memory
        const { error: allLeadsError } = await supabase
          .from('leads')
          .select('id, status, is_deal')
          .or('is_deal.is.null,is_deal.eq.false')
          .eq('assigned_to', profile.id)

        const otherError = allLeadsError

        if (!isMounted) return

        if (nonContactedError) {
          console.error('Error fetching non-contacted leads count:', nonContactedError)
          setNonContactedLeadsCount(0)
        } else {
          setNonContactedLeadsCount(nonContactedCount || 0)
        }

        if (contactedError) {
          console.error('Error fetching contacted leads count:', contactedError)
          setContactedLeadsCount(0)
        } else {
          setContactedLeadsCount(contactedCount || 0)
        }

        if (otherError) {
          console.error('Error fetching other leads count:', otherError)
        }
      } catch (error) {
        console.error('Error fetching lead counts:', error)
        if (isMounted) {
          setNonContactedLeadsCount(0)
          setContactedLeadsCount(0)
        }
      }
    }

    fetchLeadCounts()

    return () => {
      isMounted = false
    }
  }, [profile])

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
    return (
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-4 lg:px-6">
        <div className="animate-pulse">
          {/* Header Skeleton */}
          <div className="mb-4 sm:mb-6 lg:mb-8">
            <div className="bg-neutral-200 rounded-lg p-4 sm:p-6 h-20 sm:h-24"></div>
          </div>

          {/* Metrics Cards Skeleton */}
          <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-4 sm:mb-6 lg:mb-8">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-background-secondary rounded-2xl shadow-lg overflow-hidden">
              </div>
            ))}
          </div>

          {/* Main Content Skeleton */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
            <div className="lg:col-span-2 h-full">
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg h-full flex flex-col">
                <div className="bg-neutral-100 px-6 py-4 h-16 rounded-lg mb-6"></div>
                <div className="flex-1">
                  <div className="h-full rounded-xl bg-neutral-100"></div>
                </div>
              </div>
            </div>
            <div className="h-full">
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg h-full flex flex-col">
                <div className="bg-neutral-100 px-6 py-4 h-16 rounded-lg mb-6"></div>
                <div className="flex-1 space-y-3">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-16 bg-neutral-100 rounded-xl"></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-4 lg:px-6 py-8 flex items-center justify-center">
        <div className="bg-error/10 border border-error/20 rounded-lg p-4 flex items-center">
          <AlertCircle className="text-error mr-2 w-5 h-5 flex-shrink-0" />
          <span className="text-error font-medium">Error: {error}</span>
        </div>
      </div>
    )
  }

  if (!dashboardData) {
    return (
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-4 lg:px-6 py-8">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center flex flex-col items-center justify-center">
          <Loader label="Loading dashboard data..." embedded />
        </div>
      </div>
    )
  }

  const { metrics, pipelineStages, recentTasks, recentLeads, teamMembers } = dashboardData
  // const userRole = user?.role ?? profile?.role ?? null
  // const userName = profile?.name || user?.name || 'Sales Team'
  /* 
  const dashboardDescriptionByRole: Record<string, string> = {
    administrator: 'A clear view of platform growth, deal activity, and organization performance.',
    organization: 'Track lead flow, deals, team capacity, and follow-up pressure from one place.',
    manager: 'Monitor team momentum, coach agents faster, and stay on top of pipeline movement.',
    agent: 'Keep your leads, calls, and deal progress visible so you can move the day faster.'
  }
  const overviewLabelByRole: Record<string, string> = {
    administrator: 'Active organizations',
    organization: 'Team members',
    manager: 'Agents reporting',
    agent: 'Contacted leads'
  }
  const overviewValueByRole: Record<string, string> = {
    administrator: (metrics.organizations?.total || 0).toLocaleString(),
    organization: (teamMembers?.filter(member => member.role === 'manager' || member.role === 'agent').length || 0).toLocaleString(),
    manager: (managerTeamMembers.length || agentCount || 0).toLocaleString(),
    agent: contactedLeadsCount.toLocaleString()
  }
  const heroDescription = dashboardDescriptionByRole[userRole || 'agent'] || dashboardDescriptionByRole.agent
  const overviewLabel = overviewLabelByRole[userRole || 'agent'] || overviewLabelByRole.agent
  const overviewValue = overviewValueByRole[userRole || 'agent'] || overviewValueByRole.agent
  const heroSummaryItems = [
    {
      label: 'Total leads',
      value: metrics.leads.total.toLocaleString(),
      icon: <Target className="w-5 h-5" />
    },
    {
      label: 'Deals tracked',
      value: metrics.deals.total.toLocaleString(),
      icon: <Handshake className="w-5 h-5" />
    },
    {
      label: 'Open tasks',
      value: metrics.activities.total.toLocaleString(),
      icon: <ClipboardList className="w-5 h-5" />
    }
  ]
  */

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <section className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-chart-line text-white text-xl"></i>
          </div>
          <div className="flex-1">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Dashboard</h1>
                <p className="text-neutral-600 text-lg">
                  Welcome back, <span className="font-medium">{user?.name}</span> - {formatRoleLabel(user?.role || null)}
                </p>
              </div>
              {metrics && (
                <div className="flex flex-wrap gap-2 sm:gap-3 mt-1">
                  <div className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-neutral-200 bg-white text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-sm">
                    <span className="text-neutral-500 whitespace-nowrap">Total Leads:</span>
                    <span className="font-bold text-primary">{(metrics.leads.total + metrics.deals.total).toLocaleString()}</span>
                  </div>
                  <div className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-neutral-200 bg-white text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-sm">
                    <span className="text-neutral-500 whitespace-nowrap"> Lead Converted in deal:</span>
                    <span className="font-bold text-primary">{metrics.deals.total.toLocaleString()}</span>
                  </div>
                  <div className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-neutral-200 bg-white text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-sm">
                    <span className="text-neutral-500 whitespace-nowrap">Remaining Lead:</span>
                    <span className="font-bold text-primary">{metrics.leads.total.toLocaleString()}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Metrics Cards */}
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
          contactedLeadsCount
        })}
      </div>

      {/* Main Content Grid */}
      {user?.role === 'administrator' ? (
        <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-3">
          {/* System Analytics */}
          <div className="md:col-span-2 h-full">
            <DashboardPanel
              title="System Analytics"
              description="Monthly growth across organizations, managers, agents, and leads."
              icon={<BarChart className="w-5 h-5" />}
              action={
                <SystemAnalyticsControls
                  dateRange={dateRange}
                  onDateRangeChange={setDateRange}
                  loading={analyticsLoading}
                />
              }
            >
              <SystemAnalyticsChart data={analyticsData} loading={analyticsLoading} />
            </DashboardPanel>
          </div>

          {/* Quick Actions */}
          <div className="h-full">
            <DashboardPanel
              title="Quick Actions"
              description="Shortcuts for the most common admin workflows."
              icon={<PlusCircle className="w-5 h-5" />}
            >
              <QuickActionsPanel />
            </DashboardPanel>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
          {/* Pipeline Overview - Only for Organization and Agent roles */}
          {(user?.role === 'organization' || user?.role === 'agent') && (
            <div className="h-full min-w-0">
              <DashboardPanel
                title="Pipeline Overview"
                description="Lead movement and monthly pipeline activity across your working stages."
                icon={<BarChart className="w-5 h-5" />}
                action={
                  <PipelineAnalyticsControls
                    dateRange={pipelineDateRange}
                    onDateRangeChange={setPipelineDateRange}
                    loading={pipelineLoading}
                  />
                }
                className="min-w-0"
              >
                <PipelineAnalyticsChart data={pipelineAnalyticsData} loading={pipelineLoading} userRole={user?.role} />
              </DashboardPanel>
            </div>
          )}
          {/* Missed Call Notifications - Only for Organization and Agent roles (not for Manager) */}
          {(user?.role === 'organization' || user?.role === 'agent') && (
            <div className="h-full min-w-0">
              <div className="rounded-[28px] border border-neutral-200/80 bg-white/90 p-1 shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
                <MissedCallNotifications />
              </div>
            </div>
          )}
        </div>
      )}



      {/* Lead Source Statistics - Only for Organization role - Commented Out */}
      {/* {user?.role === 'organization' && (
        <div className="mb-8">
          <LeadSourceStats 
            organizationId={user?.organization_id || undefined} 
            userRole={user?.role} 
          />
        </div>
      )} */}

      {/* Role-specific sections */}
      {getRoleSpecificSections(user?.role, teamMembers, recentLeads, recentTasks, pipelineStages, metrics, navigate, user, pipelineDateRange, setPipelineDateRange, pipelineLoading, pipelineAnalyticsData, managerTeamMembers, loadManagerData, profile, inventoryData, inventoryLoading, projects, selectedProjectId, setSelectedProjectId)}
      
      {/* Due Tasks Widget */}
      <TaskWidget user={profile} />
    </div>
  )
}

function DashboardPanel({
  title,
  description,
  icon,
  action,
  children,
  className = ''
}: {
  title: string
  description?: string
  icon: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`h-full min-w-0 rounded-[1.5rem] sm:rounded-[1.75rem] border border-[#d8ead9] bg-[linear-gradient(180deg,_rgba(247,252,248,0.96),_rgba(255,255,255,0.94))] p-3 sm:p-4 shadow-[0_1.125rem_2.8125rem_rgba(15,23,42,0.08)] backdrop-blur md:p-6 ${className}`}>
      {/* min-width on title block prevents flex-1 + min-w-0 from collapsing to one character column beside date controls */}
      <div className="mb-3 sm:mb-4 flex min-w-0 flex-col gap-3 sm:gap-4 lg:flex-row lg:flex-wrap lg:items-start lg:justify-between lg:gap-4">
        <div className="flex w-full min-w-0 flex-1 items-start gap-2 sm:gap-3">
          <span className="mt-0.5 flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl border border-[#cfe8d1] bg-[#edf9ef] text-success shadow-sm text-sm sm:text-base">
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-neutral-900 md:text-xl">{title}</h2>
            {description ? (
              <p className="mt-1 max-w-full text-pretty text-xs leading-relaxed text-neutral-500 sm:text-sm sm:leading-6">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {action ? (
          <div className="w-full shrink-0 lg:w-auto lg:min-w-0 lg:max-w-full">{action}</div>
        ) : null}
      </div>
      <div className="h-[calc(100%-4rem)] sm:h-[calc(100%-5.5rem)] min-h-[280px] sm:min-h-[17.5rem]">{children}</div>
    </div>
  )
}

function StatCard({ title, value, icon, onClick, isActive, accent = 'primary', subtitle }: {
  title: string
  value: string
  icon: string
  onClick?: () => void
  isActive?: boolean
  accent?: 'primary' | 'success' | 'warning' | 'error' | 'purple'
  subtitle?: string
}) {
  const accentStyles: Record<string, { iconColor: string; valueColor: string; bg: string; ring: string; surface: string }> = {
    primary: { iconColor: 'text-primary', valueColor: 'text-primary', bg: 'bg-primary/10', ring: 'ring-primary/15', surface: 'from-primary/10 via-white to-white' },
    success: { iconColor: 'text-success', valueColor: 'text-success', bg: 'bg-success/10', ring: 'ring-success/15', surface: 'from-success/10 via-white to-white' },
    warning: { iconColor: 'text-warning', valueColor: 'text-warning', bg: 'bg-warning/10', ring: 'ring-warning/15', surface: 'from-warning/10 via-white to-white' },
    error: { iconColor: 'text-error', valueColor: 'text-error', bg: 'bg-error/10', ring: 'ring-error/15', surface: 'from-error/10 via-white to-white' },
    purple: { iconColor: 'text-purple-600', valueColor: 'text-purple-600', bg: 'bg-purple-100', ring: 'ring-purple-200', surface: 'from-purple-100 via-white to-white' },
  }
  const s = accentStyles[accent] || accentStyles.primary
  const isImageIcon = icon.startsWith('/') || icon.includes('.svg') || icon.includes('.png') || icon.includes('.jpg')

  return (
    <div
      className={`group relative overflow-hidden rounded-xl sm:rounded-2xl border border-neutral-200/80 bg-gradient-to-br ${s.surface} p-3 sm:p-4 sm:rounded-[1.625rem] sm:p-5 shadow-[0_1.125rem_2.8125rem_rgba(15,23,42,0.05)] ring-1 ${s.ring} transition-all duration-200 ${
        isActive
          ? 'border-primary shadow-[0_24px_55px_rgba(37,99,235,0.16)]'
          : onClick
            ? 'cursor-pointer hover:-translate-y-1 hover:shadow-[0_24px_55px_rgba(15,23,42,0.1)] hover:border-neutral-300'
            : ''
      }`}
      onClick={onClick}
    >
      <div className="mb-4 sm:mb-6 flex items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.28em] text-neutral-400 truncate">{title}</p>
          {subtitle && <p className="mt-2 sm:mt-3 text-xs sm:text-sm font-medium leading-5 sm:leading-6 text-neutral-500 break-words line-clamp-2">{subtitle}</p>}
        </div>
        <div className={`flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-2xl ${s.bg} flex-shrink-0`}>
          {isImageIcon ? (
            <img src={icon.startsWith('/') ? icon : `/${icon}`} alt={title} className="w-4 h-4 sm:w-5 sm:h-5 object-contain" />
          ) : (
            <i className={`${icon} text-base sm:text-lg ${s.iconColor}`}></i>
          )}
        </div>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 sm:gap-4">
        <p className={`text-xl sm:text-2xl font-black leading-none tracking-tight md:text-3xl lg:text-4xl ${s.valueColor}`}>{value}</p>
        <span className="rounded-full bg-white/80 px-2.5 sm:px-3 py-1 text-[0.625rem] sm:text-[0.6875rem] font-semibold uppercase tracking-[0.22em] text-neutral-400 shadow-sm whitespace-nowrap">
          Live
        </span>
      </div>
    </div>
  )
}

function TeamPerformanceCards({ members, navigate }: {
  members: Array<{ id: string; name: string; email: string; role: string; status: string; profile_image?: string | null; performance?: TeamMemberWithPerformance['performance'] }>
  navigate?: (path: string) => void
}) {
  const visibleMembers = members.filter((member) => member.role === 'manager' || member.role === 'agent').slice(0, 4)

  if (visibleMembers.length === 0) {
    return null
  }

  return (
    <div className="mb-8 rounded-[28px] border border-neutral-200/80 bg-white/90 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900">Team Performance</h2>
          <p className="mt-1 max-w-2xl text-xs sm:text-sm leading-relaxed text-neutral-500">
            High-visibility cards for managers and agents who are currently driving the pipeline.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate?.('/my-organization')}
          className="min-h-[44px] shrink-0 self-start rounded-full border border-success/30 bg-white px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold text-success shadow-sm transition-colors hover:bg-success/5 whitespace-nowrap"
        >
          View All Members
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibleMembers.map((member) => (
          <div
            key={member.id}
            onClick={() => navigate?.('/my-organization')}
            className="relative flex min-h-[200px] sm:min-h-[220px] cursor-pointer flex-col rounded-[20px] sm:rounded-[24px] border border-neutral-200 bg-[linear-gradient(180deg,_#ffffff,_#f9fafb)] p-4 sm:p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_22px_45px_rgba(15,23,42,0.1)]"
          >
            <span
              className={`absolute right-3 sm:right-4 top-3 sm:top-4 max-w-[45%] truncate rounded-full px-2 sm:px-2.5 py-1 text-center text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.18em] ${member.status === 'active' ? 'bg-success/10 text-success' : 'bg-neutral-100 text-neutral-500'}`}
              title={member.status}
            >
              {member.status}
            </span>
            <div className="mb-3 sm:mb-4 flex gap-2 sm:gap-3 pr-[4.5rem]">
              <div className="shrink-0">
                <Avatar name={member.name} imageSrc={member.profile_image || undefined} size="md" className="w-9 h-9 sm:w-11 sm:h-11" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words text-sm sm:text-base font-bold leading-snug text-neutral-900" title={member.name}>
                  {member.name}
                </p>
                <p
                  className="mt-1 line-clamp-1 break-all text-[11px] sm:text-xs leading-snug text-neutral-500"
                  title={member.email}
                >
                  {member.email}
                </p>
              </div>
            </div>
            <div className="mb-3 sm:mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl sm:rounded-2xl bg-neutral-50 px-2 sm:px-3 py-2">
              <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">Role</span>
              <span className="text-xs sm:text-sm font-semibold text-neutral-800">{formatRoleLabel(member.role as CrmUserProfile['role'])}</span>
            </div>
            <div className="mt-auto grid grid-cols-2 gap-2 sm:gap-3">
              <div className="rounded-xl sm:rounded-2xl bg-success/10 px-2 sm:px-3 py-2 sm:py-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] text-success/70">Leads</p>
                <p className="mt-1 sm:mt-2 text-lg sm:text-xl font-black tracking-tight text-success">{member.performance?.totalLeads?.toLocaleString() ?? '0'}</p>
              </div>
              <div className="rounded-xl sm:rounded-2xl bg-neutral-100 px-2 sm:px-3 py-2 sm:py-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] text-neutral-400">Conversion</p>
                <p className="mt-1 sm:mt-2 text-lg sm:text-xl font-black tracking-tight text-neutral-900">{member.performance?.conversionRate != null ? `${member.performance.conversionRate}%` : '0%'}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const renderPipelineLegend = ({ payload }: LegendContentProps) => {
  if (!payload || payload.length === 0) {
    return null
  }

  return (
    <div className="mt-4 flex w-full flex-wrap justify-center gap-x-5 gap-y-3 text-xs text-neutral-600 sm:text-sm">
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
  const pipelineColors = {
    sage: '#94a3b8',
    mint: '#84cc16',
    emerald: '#10b981',
    green: '#16a34a',
    forest: '#166534',
    olive: '#65a30d',
    teal: '#0f766e'
  }

  if (loading) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-5 border border-neutral-200 rounded-lg min-h-[300px] flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary mx-auto mb-3"></div>
            <p className="text-neutral-600 text-sm font-medium">Loading pipeline chart...</p>
          </div>
        </div>
      </div>
    )
  }

  // Use real data if available, otherwise show empty state
  if (!data || data.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-5 border border-neutral-200 rounded-lg min-h-[300px] flex items-center justify-center">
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

  const chartData = userRole === 'agent'
    ? data.map((item) => ({
      month: item.month,
      notContacted: item.notContacted || 0,
      contacted: item.contacted || 0,
      qualified: item.qualified || 0,
      other:
        (item.attemptedToContact || 0) +
        (item.unqualified || 0) +
        (item.junkLead || 0) +
        (item.lostLead || 0)
    }))
    : data

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 min-h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <RechartsBarChart
            data={chartData}
            margin={{ top: 6, right: 6, left: 0, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
            <XAxis
              dataKey="month"
              stroke="var(--color-gray-500)"
              style={{ fontSize: '0.72rem', fontWeight: 500 }}
              angle={-35}
              textAnchor="end"
              height={68}
            />
            <YAxis
              stroke="var(--color-gray-500)"
              style={{ fontSize: '0.75rem' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--color-white)',
                border: '1px solid var(--color-gray-200)',
                borderRadius: '0.5rem',
                boxShadow: '0 0.25rem 0.75rem rgba(15,23,42,0.12)'
              }}
              labelStyle={{ fontWeight: 600, marginBottom: '0.5rem' }}
            />
            <Legend content={renderPipelineLegend} />

            {userRole === 'agent' ? (
              <>
                <Bar
                  dataKey="notContacted"
                  stroke={pipelineColors.sage}
                  fill={pipelineColors.sage}
                  name="Not Contacted"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="contacted"
                  stroke={pipelineColors.emerald}
                  fill={pipelineColors.emerald}
                  name="Contacted"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="qualified"
                  stroke={pipelineColors.green}
                  fill={pipelineColors.green}
                  name="Qualified"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="other"
                  stroke={pipelineColors.teal}
                  fill={pipelineColors.teal}
                  name="Other"
                  radius={[4, 4, 0, 0]}
                />
              </>
            ) : (
              <>
                {userRole !== 'manager' && (
                  <Bar
                    dataKey="managers"
                    stroke="var(--color-chart-purple)"
                    fill="var(--color-chart-purple)"
                    name="Managers"
                    radius={[4, 4, 0, 0]}
                  />
                )}
                <Bar
                  dataKey="agents"
                  stroke="var(--color-success)"
                  fill="var(--color-success)"
                  name="Agents"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="totalLeads"
                  stroke="var(--color-warning)"
                  fill="var(--color-warning)"
                  name="Total Leads"
                  radius={[4, 4, 0, 0]}
                />
              </>
            )}
          </RechartsBarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function TeamMembersList({ members, navigate }: {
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
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-primary transition-colors duration-200" />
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
            {/* Manager Card */}
            <div
              className="bg-gradient-to-r from-primary/10 to-primary/5 p-5 border-b border-neutral-200 cursor-pointer hover:from-primary/15 hover:to-primary/10 transition-all duration-200 group"
              onClick={() => handleManagerClick()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  <div className="w-14 h-14 bg-primary rounded-full flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform duration-200">
                    <UserRound className="w-6 h-6 text-white" />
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
                        <Briefcase className="w-3 h-3 mr-1" />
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
                      <ChevronDown className={`w-4 h-4 text-neutral-600 transition-transform duration-200 ${isCollapsed ? '' : 'rotate-180'}`} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Agents under this manager */}
            {!isCollapsed && hasAgents && (
              <div className="p-4 space-y-2 bg-neutral-50/50">
                <div className="flex items-center mb-3">
                  <Users className="w-4 h-4 text-primary mr-2" />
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
                      <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-primary transition-colors duration-200" />
                    </div>
                    {/* Connect line */}
                    {index < agentsByManager[manager.id].length - 1 && (
                      <div className="absolute left-8 bottom-0 w-0.5 h-3 bg-neutral-200"></div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* No agents message */}
            {!isCollapsed && (!agentsByManager[manager.id] || agentsByManager[manager.id].length === 0) && (
              <div className="p-6">
                <div className="text-center py-3 text-sm text-neutral-400">
                  <Users className="w-10 h-10 text-neutral-300 mx-auto mb-2" />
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
  const handleLeadClick = (e: React.MouseEvent, leadId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (navigate && leadId) {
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
                    className={`${index % 2 === 0 ? 'bg-background-secondary' : 'bg-neutral-50'} cursor-pointer hover:bg-primary/5 transition-colors`}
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
                          <span className="text-sm font-semibold text-neutral-700">{lead.assigned_user.name}</span>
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
        <div className="flex justify-end pt-2">
          <button
            onClick={handleShowMore}
            className="flex min-h-[44px] items-center px-6 py-2.5 bg-primary text-white rounded-xl hover:bg-primary-dark transition-all active:scale-95 font-bold shadow-lg shadow-primary/20"
          >
            <ArrowRight className="w-4 h-4 mr-2" />
            Show More
          </button>
        </div>
      )}
    </div>
  )
}

function TeamLeadsList({ leads, navigate }: { 
  leads: Array<{ 
    id: string; 
    full_name: string | null; 
    company: string | null; 
    email: string | null; 
    status: string | null; 
    created_at: string; 
    assigned_user?: { id: string; name: string; email: string } | null 
  }>, 
  navigate?: NavigateFunction | ((path: string) => void) 
}) {
  const handleLeadClick = (e: React.MouseEvent, leadId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (navigate && leadId) {
      navigate(`/leads/profile/${leadId}`)
    }
  }

  return (
    <div className="space-y-4">
      {/* Mobile-Friendly Grid for Team Leads */}
      <div className="grid grid-cols-1 gap-4 md:hidden">
        {leads.length > 0 ? (
          leads.map((lead) => (
            <div
              key={lead.id}
              className="group relative overflow-hidden rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm transition-all active:scale-[0.98] active:bg-neutral-50"
              onClick={(e) => handleLeadClick(e, lead.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-sm transition-transform group-hover:scale-110">
                    <span className="text-sm font-bold">
                      {(lead.full_name || 'N/A').split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-bold tracking-tight text-neutral-900">{lead.full_name || 'N/A'}</h3>
                    <p className="truncate text-xs text-neutral-500 font-medium mt-0.5">{lead.company || 'Private Client'}</p>
                  </div>
                </div>
                <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                  lead.status === 'Qualified' ? 'bg-success/10 text-success' :
                  lead.status === 'Contacted' ? 'bg-info/10 text-info' :
                  'bg-neutral-100 text-neutral-600'
                }`}>
                  {lead.status || 'New'}
                </span>
              </div>
              
              <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3">
                <div className="flex items-center gap-2 text-[11px] font-bold text-neutral-400 uppercase tracking-tighter">
                   {formatDate(lead.created_at)}
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-neutral-50">
                  <Users className="w-2.5 h-2.5 text-neutral-400" />
                  <span className="text-[10px] font-bold text-neutral-600 truncate max-w-[80px]">
                    {lead.assigned_user?.name || 'Unassigned'}
                  </span>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/50 p-8 text-center">
            <Users className="w-8 h-8 mb-3 text-neutral-300 mx-auto" />
            <p className="text-sm text-neutral-500">No team leads found</p>
          </div>
        )}
      </div>

      {/* Desktop-Only Table View */}
      <div className="hidden overflow-hidden rounded-xl border border-neutral-200 bg-background-secondary shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-neutral-200">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Agent Details</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Company info</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Assigned Agent</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Created</th>
              </tr>
            </thead>
            <tbody className="bg-background-secondary divide-y divide-neutral-100">
              {leads.map((lead, index) => (
                <tr
                  key={lead.id}
                  className={`${index % 2 === 0 ? 'bg-background-secondary' : 'bg-neutral-50'} cursor-pointer hover:bg-primary/5 transition-colors duration-200`}
                  onClick={(e) => handleLeadClick(e, lead.id)}
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center mr-3 shadow-sm border border-primary/20">
                        <span className="text-primary text-xs font-black">
                          {(lead.full_name || 'N/A').split(' ').map(n => n[0]).join('').toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-bold text-neutral-900">{lead.full_name || 'N/A'}</div>
                        {lead.email && <div className="text-[11px] text-neutral-500 font-medium">{lead.email}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs text-neutral-600 font-bold">
                    {lead.company || 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-3 py-1 text-[10px] font-black uppercase tracking-widest rounded-full ${lead.status === 'Qualified' ? 'bg-success/10 text-success' :
                      lead.status === 'Contacted' ? 'bg-info/10 text-info' :
                      lead.status === 'Unqualified' ? 'bg-error/10 text-error' :
                      lead.status === 'Lost Lead' ? 'bg-neutral-100 text-neutral-800' :
                      'bg-neutral-100 text-neutral-800'
                      }`}>
                      {lead.status || 'Not Contacted'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-600">
                    {lead.assigned_user ? (
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-primary/5 rounded-full flex items-center justify-center">
                          <Users className="w-3 h-3 text-primary" />
                        </div>
                        <span className="text-xs font-semibold text-neutral-700">{lead.assigned_user.name}</span>
                      </div>
                    ) : (
                      <span className="text-neutral-400 text-xs italic font-medium">Unassigned</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-neutral-400">
                    {formatDate(lead.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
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
  contactedLeadsCount
}: {
  userRole: string | null | undefined;
  metrics: DashboardMetrics;
  navigate: (path: string) => void;
  managerTeamMembers?: TeamMemberWithPerformance[];
  teamMembers?: UserRow[];
  activeCard?: string | null;
  setActiveCard?: (card: string | null) => void;
  agentCount?: number;
  profile?: CrmUserProfile | null;
  contactedLeadsCount?: number;
}) {

  // Helper to navigate with role-based routes
  const navigateTo = (path: string) => {
    navigate(getRoleBasedRoute(path, profile?.role))
  }

  switch (userRole) {
    case 'administrator':
      return (
        <>
          <StatCard
            title="Total Organizations"
            value={(metrics.organizations?.total || 0).toLocaleString()}
            icon="totaluserdepartment-logo.png"
            accent="primary"
            subtitle="Platform accounts"
            onClick={() => {
              setActiveCard?.('organizations')
              navigateTo('/organizations')
            }}
            isActive={activeCard === 'organizations'}
          />
          <StatCard
            title="Total Deals"
            value={metrics.deals.total.toLocaleString()}
            icon="TotalDeal.png"
            accent="purple"
            subtitle="Tracked opportunities"
            onClick={() => {
              setActiveCard?.('deals')
              navigateTo('/deals')
            }}
            isActive={activeCard === 'deals'}
          />
          <StatCard
            title="Open Tasks"
            value={metrics.activities.total.toLocaleString()}
            icon="fas fa-tasks"
            onClick={() => {
              setActiveCard?.('tasks')
              navigate(getRoleBasedRoute('/activities', profile?.role))
            }}
            isActive={activeCard === 'tasks'}
          />
          <StatCard
            title="Total Leads"
            value={metrics.leads.total.toLocaleString()}
            icon="fas fa-chart-bar"
            accent="warning"
            subtitle="Captured in CRM"
            onClick={() => {
              setActiveCard?.('leads')
              navigateTo('/leads')
            }}
            isActive={activeCard === 'leads'}
          />
          <StatCard
            title="Projects"
            value={(metrics.projects?.total || 0).toLocaleString()}
            icon="fas fa-folder"
            onClick={() => {
              setActiveCard?.('projects')
              navigateTo('/projects')
            }}
            isActive={activeCard === 'projects'}
          />
        </>
      )

    case 'organization':
      return (
        <>
          <StatCard
            title="Leads"
            value={metrics.leads.total.toLocaleString()}
            icon="fas fa-chart-bar"
            accent="primary"
            subtitle="+12.5% vs last month"
            onClick={() => {
              setActiveCard?.('leads')
              navigateTo('/leads')
            }}
            isActive={activeCard === 'leads'}
          />
          <StatCard
            title="Users"
            value={(teamMembers?.filter(member => member.role === 'manager' || member.role === 'agent').length || 0).toLocaleString()}
            icon="fas fa-user-tie"
            accent="success"
            subtitle="Active users"
            onClick={() => {
              setActiveCard?.('users')
              navigate(getRoleBasedRoute('/my-organization', profile?.role))
            }}
            isActive={activeCard === 'users'}
          />
          <StatCard
            title="Deals"
            value={metrics.deals.total.toLocaleString()}
            icon="fas fa-handshake"
            accent="purple"
            subtitle="+5.4% conversion"
            onClick={() => {
              setActiveCard?.('deals')
              navigateTo('/deals')
            }}
            isActive={activeCard === 'deals'}
          />
          <StatCard
            title="Open Tasks"
            value={metrics.activities.total.toLocaleString()}
            icon="fas fa-tasks"
            accent="warning"
            subtitle="Action needed"
            onClick={() => {
              setActiveCard?.('tasks')
              navigate(getRoleBasedRoute('/activities', profile?.role))
            }}
            isActive={activeCard === 'tasks'}
          />
          <StatCard
            title="Projects"
            value={(metrics.projects?.total || 0).toLocaleString()}
            icon="fas fa-folder"
            onClick={() => {
              setActiveCard?.('projects')
              navigateTo('/projects')
            }}
            isActive={activeCard === 'projects'}
          />
        </>
      )

    case 'manager':
      return (
        <>
          <StatCard
            title="Team Leads"
            value={metrics.leads.total.toLocaleString()}
            icon="fas fa-chart-bar"
            accent="primary"
            onClick={() => {
              setActiveCard?.('leads')
              navigateTo('/leads')
            }}
            isActive={activeCard === 'leads'}
          />
          <StatCard
            title="Team Deals"
            value={metrics.deals.total.toLocaleString()}
            icon="fas fa-handshake"
            accent="purple"
            onClick={() => {
              setActiveCard?.('deals')
              navigateTo('/deals')
            }}
            isActive={activeCard === 'deals'}
          />
          <StatCard
            title="Total Agents"
            value={(managerTeamMembers?.length || agentCount || 0).toLocaleString()}
            icon="users.png"
            accent="success"
            onClick={() => {
              setActiveCard?.('agents')
              navigate('/organization/team')
            }}
            isActive={activeCard === 'agents'}
          />
          <StatCard
            title="Open Tasks"
            value={metrics.activities.total.toLocaleString()}
            icon="fas fa-tasks"
            onClick={() => {
              setActiveCard?.('tasks')
              navigate(getRoleBasedRoute('/activities', profile?.role))
            }}
            isActive={activeCard === 'tasks'}
          />
          <StatCard
            title="Total Projects"
            value={(metrics.projects?.total || 0).toLocaleString()}
            icon="fas fa-folder"
            onClick={() => {
              setActiveCard?.('projects')
              navigateTo('/projects')
            }}
            isActive={activeCard === 'projects'}
          />
        </>
      )

    case 'agent':
    default:
      return (
        <>
          <StatCard
            title="All Leads"
            value={metrics.leads.total.toLocaleString()}
            icon="TotalLead.png"
            accent="primary"
            onClick={() => {
              setActiveCard?.('all-leads')
              navigateTo('/leads?status=all')
            }}
            isActive={activeCard === 'all-leads'}
          />
          <StatCard
            title="Contacted Leads"
            value={(contactedLeadsCount || 0).toLocaleString()}
            icon="Converted1.png"
            accent="success"
            onClick={() => {
              setActiveCard?.('contacted-leads')
              navigateTo('/leads?status=Contacted')
            }}
            isActive={activeCard === 'contacted-leads'}
          />
          <StatCard
            title="Open Tasks"
            value={metrics.activities.total.toLocaleString()}
            icon="fas fa-tasks"
            onClick={() => {
              setActiveCard?.('tasks')
              navigate(getRoleBasedRoute('/activities', profile?.role))
            }}
            isActive={activeCard === 'tasks'}
          />
          <StatCard
            title="All Deals"
            value={metrics.deals.total.toLocaleString()}
            icon="TotalDeal.png"
            accent="purple"
            onClick={() => {
              setActiveCard?.('deals')
              navigateTo('/deals')
            }}
            isActive={activeCard === 'deals'}
          />
          <StatCard
            title="Total Projects"
            value={(metrics.projects?.total || 0).toLocaleString()}
            icon="fas fa-folder"
            onClick={() => {
              setActiveCard?.('projects')
              navigateTo('/projects')
            }}
            isActive={activeCard === 'projects'}
          />
        </>
      )
  }
}

function getRoleSpecificSections(
  userRole: string | null | undefined,
  teamMembers: UserRow[] | undefined,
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
  setSelectedProjectId?: (id: string) => void
) {
  switch (userRole) {
    case 'administrator':
      return null

    case 'organization':
      return (
        <>
          {/* Team Performance for Organization */}
          {teamMembers && teamMembers.length > 0 && <TeamPerformanceCards members={teamMembers as UserRow[]} navigate={navigate} />}

          {/* Recent Leads and Empty Container Row */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8">
            {/* Recent Leads for Organization */}
            {recentLeads && recentLeads.length > 0 && (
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
                    leads={recentLeads.map(lead => {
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

    case 'manager':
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

          {/* Manager-specific sections grid */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 mb-8">
            {/* Pipeline Overview */}
            {pipelineDateRange && setPipelineDateRange && pipelineLoading !== undefined && (
              <div className="h-full min-w-0">
                  <DashboardPanel
                    title="Pipeline Overview"
                    description="Team-level pipeline movement and stage pressure for the selected period."
                    icon={<BarChart className="w-5 h-5" />}
                    action={
                      <PipelineAnalyticsControls
                        dateRange={pipelineDateRange}
                        onDateRangeChange={setPipelineDateRange}
                        loading={pipelineLoading}
                      />
                    }
                    className="min-w-0"
                  >
                    <PipelineAnalyticsChart data={pipelineAnalyticsData} loading={pipelineLoading} userRole={user?.role} />
                  </DashboardPanel>
              </div>
            )}

            {/* Missed Call Notifications */}
            <div className="h-full min-w-0">
                <div className="rounded-[28px] border border-neutral-200/80 bg-white/90 p-1 shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
                  <MissedCallNotifications />
                </div>
            </div>
          </div>

            {managerTeamMembers && managerTeamMembers.length > 0 && (
              <TeamPerformanceCards members={managerTeamMembers} navigate={navigate} />
            )}


          {/* Recent Leads for Manager */}
          {recentLeads && recentLeads.length > 0 && (
            <SectionCard
              className="mb-8"
              title="Team Leads"
              icon={<Users className="w-5 h-5 text-success" />}
            >
              <TeamLeadsList leads={recentLeads as LeadRow[]} navigate={navigate} />
            </SectionCard>
          )}
        </>
      )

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
          {recentLeads && recentLeads.length > 0 && (
            <SectionCard
              className="mb-8"
              title="My Recent Leads"
              icon={<Users className="w-5 h-5 text-success" />}
            >
              <RecentLeadsList leads={recentLeads} navigate={navigate as NavigateFunction} profile={profile} />
            </SectionCard>
          )}
        </>
      )
  }
}

// System Analytics Chart Component
function SystemAnalyticsChart({ data, loading }: { data?: Array<{ month: string; organizations: number; managers: number; agents: number; leads: number }>, loading?: boolean }) {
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

  return (
    <div className="h-full flex flex-col">
      <style>
        {`
          .recharts-legend-item {
            margin-right: 2rem !important;
          }
          .recharts-legend-item:last-child {
            margin-right: 0 !important;
          }
        `}
      </style>
      <div className="flex-1 min-h-[350px] overflow-x-auto">
        <div className="min-w-[600px] h-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
              <XAxis
                dataKey="month"
                stroke="var(--color-gray-500)"
                style={{ fontSize: '0.75rem', fontWeight: 500 }}
                angle={-45}
                textAnchor="end"
                height={80}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '0.75rem' }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-white)',
                  border: '1px solid var(--color-gray-200)',
                  borderRadius: '0.5rem',
                  boxShadow: '0 0.25rem 0.375rem -0.0625rem var(--color-gray-900) / 0.1',
                }}
                labelStyle={{ fontWeight: 600, marginBottom: '0.5rem' }}
              />
              <Legend
                wrapperStyle={{
                  paddingTop: '10px',
                  paddingLeft: '5px',
                  paddingRight: '5px',
                  paddingBottom: '10px'
                }}
                iconType="circle"
                verticalAlign="bottom"
                height={60}
              />
              <Line
                type="monotone"
                dataKey="organizations"
                stroke="var(--color-chart-green-light)"
                strokeWidth={3}
                dot={{ fill: 'var(--color-chart-green-light)', strokeWidth: 2, r: 5, stroke: 'var(--color-white)' }}
                activeDot={{ r: 7 }}
                name="Organizations"
              />
              <Line
                type="monotone"
                dataKey="managers"
                stroke="var(--color-error)"
                strokeWidth={3}
                dot={{ fill: 'var(--color-error)', strokeWidth: 2, r: 5, stroke: 'var(--color-white)' }}
                activeDot={{ r: 7 }}
                name="Managers"
              />
              <Line
                type="monotone"
                dataKey="agents"
                stroke="var(--color-warning)"
                strokeWidth={3}
                dot={{ fill: 'var(--color-warning)', strokeWidth: 2, r: 5, stroke: 'var(--color-white)' }}
                activeDot={{ r: 7 }}
                name="Agents"
              />
              <Line
                type="monotone"
                dataKey="leads"
                stroke="var(--color-chart-purple)"
                strokeWidth={3}
                dot={{ fill: 'var(--color-chart-purple)', strokeWidth: 2, r: 5, stroke: 'var(--color-white)' }}
                activeDot={{ r: 7 }}
                name="Leads"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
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
    <div className="flex w-full max-w-full flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-neutral-600 sm:text-sm">From:</span>
        <select
          value={dateRange.startYear}
          onChange={(e) => handleStartYearChange(Number(e.target.value))}
          disabled={loading}
          className="min-w-0 rounded-md border border-neutral-300 bg-background-secondary px-2 py-1.5 text-xs disabled:opacity-50 sm:text-sm"
        >
          {years.map(year => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>
        <select
          value={dateRange.startMonth}
          onChange={(e) => handleStartMonthChange(Number(e.target.value))}
          disabled={loading}
          className="min-w-0 rounded-md border border-neutral-300 bg-background-secondary px-2 py-1.5 text-xs disabled:opacity-50 sm:text-sm"
        >
          {months.map((month, index) => (
            <option key={index} value={index}>{month}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-neutral-600 sm:text-sm">To:</span>
        <select
          value={dateRange.endYear}
          onChange={(e) => handleEndYearChange(Number(e.target.value))}
          disabled={loading}
          className="min-w-0 rounded-md border border-neutral-300 bg-background-secondary px-2 py-1.5 text-xs disabled:opacity-50 sm:text-sm"
        >
          {endYears.map(year => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>
        <select
          value={dateRange.endMonth}
          onChange={(e) => handleEndMonthChange(Number(e.target.value))}
          disabled={loading}
          className="min-w-0 rounded-md border border-neutral-300 bg-background-secondary px-2 py-1.5 text-xs disabled:opacity-50 sm:text-sm"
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
    <div className="flex w-full max-w-full flex-wrap items-center gap-x-3 gap-y-2 text-xs sm:text-sm">
      <span className="font-medium text-neutral-600">From:</span>
      <select
        value={dateRange.startYear}
        onChange={(e) => handleStartYearChange(Number(e.target.value))}
        disabled={loading}
        className="min-w-0 rounded-md border border-neutral-300 px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 sm:text-sm"
      >
        {years.map(year => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
      <select
        value={dateRange.startMonth}
        onChange={(e) => handleStartMonthChange(Number(e.target.value))}
        disabled={loading}
        className="min-w-0 rounded-md border border-neutral-300 px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 sm:text-sm"
      >
        {months.map(month => (
          <option key={month.value} value={month.value}>{month.label}</option>
        ))}
      </select>

      <span className="font-medium text-neutral-600">To:</span>
      <select
        value={dateRange.endYear}
        onChange={(e) => handleEndYearChange(Number(e.target.value))}
        disabled={loading}
        className="min-w-0 rounded-md border border-neutral-300 px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 sm:text-sm"
      >
        {endYears.map(year => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
      <select
        value={dateRange.endMonth}
        onChange={(e) => handleEndMonthChange(Number(e.target.value))}
        disabled={loading}
        className="min-w-0 rounded-md border border-neutral-300 px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 sm:text-sm"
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
      icon: <Building2 className="w-6 h-6 text-success" />,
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
            <div className="flex-shrink-0">{action.icon}</div>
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
