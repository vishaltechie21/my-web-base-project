import { useDashboardData } from '../../hooks/useDashboardData'
import { formatRoleLabel } from '../../utils/permissions'
import type { CrmUserProfile } from '../../types/user'
import type { DashboardMetrics, SystemAnalyticsData, PipelineAnalyticsData, DashboardTask, PipelineStage } from '../../services/dashboardService'
import type { Database } from '../../../supabase/types/database.types'
import { useNavigate, type NavigateFunction } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import type { Props as LegendContentProps } from 'recharts/types/component/DefaultLegendContent'
import { useState, useEffect, useCallback } from 'react'
import { DashboardService } from '../../services/dashboardService'
import { ManagerService } from '../../services/managerService'
import { sendUserApprovalNotification } from '../../utils/notifications'
import MissedCallNotifications from '../../components/MissedCallNotifications'
import LeadSourceStats from '../../components/LeadSourceStats'
import { supabase } from '../../../supabase/lib/supabase'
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

  // Helper to navigate with role-based routes
  const navigateTo = (path: string) => {
    navigate(getRoleBasedRoute(path, profile?.role))
  }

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
  const [managerConversionRate, setManagerConversionRate] = useState<number>(0)
  const [agentCount, setAgentCount] = useState<number>(0)

  // State for active card highlighting
  const [activeCard, setActiveCard] = useState<string | null>(null)

  // State for non-contacted leads count
  const [nonContactedLeadsCount, setNonContactedLeadsCount] = useState<number>(0)
  // State for contacted leads count
  const [contactedLeadsCount, setContactedLeadsCount] = useState<number>(0)
  // State for other leads count (status other than Contacted and Not Contacted)
  const [otherLeadsCount, setOtherLeadsCount] = useState<number>(0)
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
      setManagerConversionRate(performanceMetrics?.conversionRate || 0)
    } catch (error) {
      console.error('Failed to load manager data:', error)
    }
  }, [user])

  // Load analytics data with custom date range
  const loadAnalyticsData = async () => {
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
  }

  // Load pipeline analytics data with custom date range
  const loadPipelineAnalyticsData = async () => {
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
  }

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
        setOtherLeadsCount(0)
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
        const { data: allLeadsData, error: allLeadsError } = await supabase
          .from('leads')
          .select('id, status, is_deal')
          .or('is_deal.is.null,is_deal.eq.false')
          .eq('assigned_to', profile.id)

        let otherCount = 0
        if (!allLeadsError && allLeadsData) {
          // Filter in memory: exclude "Contacted" and "Not Contacted" statuses
          otherCount = allLeadsData.filter(lead =>
            lead.status !== 'Contacted' && lead.status !== 'Not Contacted'
          ).length
        }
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
          setOtherLeadsCount(0)
        } else {
          setOtherLeadsCount(otherCount || 0)
        }
      } catch (error) {
        console.error('Error fetching lead counts:', error)
        if (isMounted) {
          setNonContactedLeadsCount(0)
          setContactedLeadsCount(0)
          setOtherLeadsCount(0)
        }
      }
    }

    fetchLeadCounts()

    return () => {
      isMounted = false
    }
  }, [profile?.id, profile?.role])

  // Update analytics data when date range changes
  useEffect(() => {
    if (user?.role === 'administrator' || user?.role === 'agent') {
      loadAnalyticsData()
    }
    if (user?.role === 'agent' || user?.role === 'manager' || user?.role === 'organization') {
      loadPipelineAnalyticsData()
    }
  }, [dateRange, pipelineDateRange, user])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          {/* Header Skeleton */}
          <div className="mb-8">
            <div className="bg-neutral-200 rounded-lg p-6 h-24"></div>
          </div>

          {/* Metrics Cards Skeleton */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4 mb-8">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-background-secondary rounded-2xl shadow-lg overflow-hidden">
                <div className="bg-gradient-to-r from-neutral-200 to-neutral-300 p-6 h-32"></div>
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

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-chart-line text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Dashboard</h1>
            <p className="text-neutral-600 text-lg">
              Welcome back, <span className="font-medium">{user?.name}</span> - {formatRoleLabel(user?.role || null)}
              {metrics && (
                <span className="ml-4 text-neutral-500">
                  | Total  Leads: <span className="font-semibold text-neutral-700">{(metrics.leads.total + metrics.deals.total).toLocaleString()}</span>
                  {' '}| Leads Converted in Deal: <span className="font-semibold text-neutral-700">{metrics.deals.total.toLocaleString()}</span>
                  {' '}| Remaining Lead: <span className="font-semibold text-neutral-700">{metrics.leads.total.toLocaleString()}</span>
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className={`grid grid-cols-1 gap-6 mb-8 ${user?.role === 'administrator'
        ? 'sm:grid-cols-2 lg:grid-cols-4'
        : user?.role === 'agent'
          ? 'sm:grid-cols-2 lg:grid-cols-4'
          : user?.role === 'manager'
            ? 'sm:grid-cols-1 lg:grid-cols-3'
            : user?.role === 'organization'
              ? 'sm:grid-cols-2 lg:grid-cols-4'
              : 'sm:grid-cols-1 lg:grid-cols-2'
        }`}>
        {getMetricsCards({
          userRole: user?.role,
          metrics,
          navigate,
          recentTasks,
          recentLeads,
          managerTeamMembers,
          managerConversionRate,
          pipelineAnalyticsData,
          teamMembers,
          activeCard,
          setActiveCard,
          agentCount,
          profile,
          nonContactedLeadsCount,
          contactedLeadsCount,
          otherLeadsCount
        })}
      </div>

      {/* Main Content Grid */}
      {user?.role === 'administrator' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
          {/* System Analytics */}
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

          {/* Quick Actions */}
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
          {/* Pipeline Overview - Only for Organization and Agent roles */}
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
                  <PipelineAnalyticsChart data={pipelineAnalyticsData} loading={pipelineLoading} dateRange={pipelineDateRange} userRole={user?.role} />
                </div>
              </div>
            </div>
          )}
          {/* Missed Call Notifications - Only for Organization and Agent roles (not for Manager) */}
          {(user?.role === 'organization' || user?.role === 'agent') && (
            <div className="h-full min-w-0">
              <MissedCallNotifications />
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
      {getRoleSpecificSections(user?.role, teamMembers, recentLeads, recentTasks, pipelineStages, metrics, navigate, user, pipelineDateRange, setPipelineDateRange, pipelineLoading, pipelineAnalyticsData, managerTeamMembers, loadManagerData, profile)}
    </div>
  )
}

function StatCard({ title, value, icon, onClick, isActive }: {
  title: string
  value: string
  icon: string
  onClick?: () => void
  isActive?: boolean
}) {

  // Check if icon is an image path (starts with / or contains .svg/.png/.jpg)
  const isImageIcon = icon.startsWith('/') || icon.includes('.svg') || icon.includes('.png') || icon.includes('.jpg')

  return (
    <div
      className={`bg-background-secondary p-6 rounded-lg shadow-lg border transition-all duration-200 ${isActive
        ? 'border-primary ring-2 ring-primary-200 shadow-xl'
        : onClick
          ? 'cursor-pointer hover:shadow-xl hover:border-primary-200'
          : ''
        }`}
      onClick={onClick}
    >
      <div className="flex items-center">
        <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
          {isImageIcon ? (
            <img
              src={icon.startsWith('/') ? icon : `/${icon}`}
              alt={title}
              className="w-6 h-6 object-contain"
            />
          ) : (
            <i className={`${icon} text-xl text-primary`}></i>
          )}
        </div>
        <div>
          <p className="text-sm font-medium text-neutral-600">{title}</p>
          <p className="text-2xl font-bold text-neutral-900">{value}</p>
        </div>
      </div>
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
function PipelineAnalyticsChart({ data, loading, dateRange, userRole }: {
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
  dateRange?: { startYear: number; startMonth: number; endYear: number; endMonth: number },
  userRole?: string | null
}) {

  if (loading) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-6 border border-neutral-200 rounded-lg min-h-[350px] flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-neutral-600 font-medium">Loading pipeline data...</p>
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

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 min-h-[350px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
            <XAxis
              dataKey="month"
              stroke="var(--color-gray-500)"
              style={{ fontSize: '12px', fontWeight: 500 }}
              angle={-45}
              textAnchor="end"
              height={80}
            />
            <YAxis
              stroke="var(--color-gray-500)"
              style={{ fontSize: '12px' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--color-white)',
                border: '1px solid var(--color-gray-200)',
                borderRadius: '8px',
                boxShadow: '0 4px 6px -1px var(--color-gray-900) / 0.1',
              }}
              labelStyle={{ fontWeight: 600, marginBottom: '8px' }}
            />
            <Legend content={renderPipelineLegend} />

            {/* Render different lines based on user role */}
            {userRole === 'agent' ? (
              // Agent dashboard: Show lead status lines
              <>
                <Line
                  type="monotone"
                  dataKey="notContacted"
                  stroke="var(--color-neutral-400)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-neutral-400)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Not Contacted"
                />
                <Line
                  type="monotone"
                  dataKey="attemptedToContact"
                  stroke="var(--color-warning)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-warning)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Attempted to Contact"
                />
                <Line
                  type="monotone"
                  dataKey="contacted"
                  stroke="var(--color-info)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-info)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Contacted"
                />
                <Line
                  type="monotone"
                  dataKey="qualified"
                  stroke="var(--color-success)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-success)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Qualified"
                />
                <Line
                  type="monotone"
                  dataKey="unqualified"
                  stroke="var(--color-error)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-error)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Unqualified"
                />
                <Line
                  type="monotone"
                  dataKey="junkLead"
                  stroke="var(--color-neutral-500)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-neutral-500)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Junk Lead"
                />
                <Line
                  type="monotone"
                  dataKey="lostLead"
                  stroke="var(--color-chart-purple)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-chart-purple)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Lost Lead"
                />
              </>
            ) : (
              // Manager/Organization dashboard: Show user count lines
              <>
                {/* Only show managers line if user is not a manager */}
                {userRole !== 'manager' && (
                  <Line
                    type="monotone"
                    dataKey="managers"
                    stroke="var(--color-error)"
                    strokeWidth={2}
                    dot={{ fill: 'var(--color-error)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                    activeDot={{ r: 6 }}
                    name="Managers"
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="agents"
                  stroke="var(--color-warning)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-warning)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Agents"
                />
                <Line
                  type="monotone"
                  dataKey="totalLeads"
                  stroke="var(--color-chart-purple)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-chart-purple)', strokeWidth: 2, r: 4, stroke: 'var(--color-white)' }}
                  activeDot={{ r: 6 }}
                  name="Total Leads"
                />
              </>
            )}
          </LineChart>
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

  const handleManagerClick = (managerId: string) => {
    if (navigate) {
      navigate(`/my-organization`)
    }
  }

  const handleAgentClick = (agentId: string) => {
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
            onClick={() => handleAgentClick(member.id)}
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
            {/* Manager Card */}
            <div
              className="bg-gradient-to-r from-primary/10 to-primary/5 p-5 border-b border-neutral-200 cursor-pointer hover:from-primary/15 hover:to-primary/10 transition-all duration-200 group"
              onClick={() => handleManagerClick(manager.id)}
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

            {/* Agents under this manager */}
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
                    onClick={() => handleAgentClick(agent.id)}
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
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-neutral-200">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Name</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Source</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Subsource</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Assigned Agent</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">Created</th>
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
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-3 shadow-sm">
                          <span className="text-white text-xs font-bold">
                            {(lead.full_name || 'N/A').split(' ').map((n: string) => n[0]).join('').toUpperCase()}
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
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex px-2.5 py-1 text-xs font-medium rounded-md bg-info-light text-info-dark border border-info">
                        {lead.lead_source || 'N/A'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-neutral-600 font-medium">
                        {lead.subsource || 'N/A'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {lead.assigned_user ? (
                        <div className="flex items-center">
                          <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-2">
                            <span className="text-primary text-xs font-bold">
                              {lead.assigned_user.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                            </span>
                          </div>
                          <div>
                            <div className="text-sm font-medium text-neutral-800">{lead.assigned_user.name}</div>
                            <div className="text-xs text-neutral-500">{lead.assigned_user.email}</div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-neutral-400 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full ${lead.status === 'Qualified' ? 'bg-success-light text-success-dark border border-success/20' :
                        lead.status === 'Contacted' ? 'bg-info-light text-info border border-info/20' :
                          lead.status === 'Unqualified' ? 'bg-error-light text-error-dark border border-error/20' :
                            lead.status === 'Lost Lead' ? 'bg-neutral-100 text-neutral-800 border border-neutral-200' :
                              'bg-neutral-100 text-neutral-800 border border-neutral-200'
                        }`}>
                        {lead.status || 'Not Contacted'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                      {formatDate(lead.created_at)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-neutral-500">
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

function getMetricsCards({
  userRole,
  metrics,
  navigate,
  recentTasks,
  recentLeads,
  managerTeamMembers,
  managerConversionRate,
  pipelineAnalyticsData,
  teamMembers,
  activeCard,
  setActiveCard,
  agentCount,
  profile,
  nonContactedLeadsCount,
  contactedLeadsCount,
  otherLeadsCount
}: {
  userRole: string | null | undefined;
  metrics: DashboardMetrics;
  navigate: (path: string) => void;
  recentTasks?: DashboardTask[];
  recentLeads?: LeadRow[];
  managerTeamMembers?: TeamMemberWithPerformance[];
  managerConversionRate?: number;
  pipelineAnalyticsData?: PipelineAnalyticsData[];
  teamMembers?: UserRow[];
  activeCard?: string | null;
  setActiveCard?: (card: string | null) => void;
  agentCount?: number;
  profile?: CrmUserProfile | null;
  nonContactedLeadsCount?: number;
  contactedLeadsCount?: number;
  otherLeadsCount?: number;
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
            icon="fas fa-building"
            onClick={() => {
              setActiveCard?.('organizations')
              navigateTo('/organizations')
            }}
            isActive={activeCard === 'organizations'}
          />
          <StatCard
            title="Total Deals"
            value={metrics.deals.total.toLocaleString()}
            icon="fas fa-handshake"
            onClick={() => {
              setActiveCard?.('deals')
              navigateTo('/deals')
            }}
            isActive={activeCard === 'deals'}
          />
          <StatCard
            title="Total Users"
            value={(metrics.revenue.total + metrics.activities.total).toLocaleString()}
            icon="fas fa-users"
            onClick={() => {
              setActiveCard?.('users')
              navigateTo('/users')
            }}
            isActive={activeCard === 'users'}
          />
          <StatCard
            title="Total Leads"
            value={metrics.leads.total.toLocaleString()}
            icon="fas fa-chart-bar"
            onClick={() => {
              setActiveCard?.('leads')
              navigateTo('/leads')
            }}
            isActive={activeCard === 'leads'}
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
        </>
      )

    case 'manager':
      return (
        <>
          <StatCard
            title="Team Leads"
            value={metrics.leads.total.toLocaleString()}
            icon="fas fa-chart-bar"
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
            onClick={() => {
              setActiveCard?.('deals')
              navigateTo('/deals')
            }}
            isActive={activeCard === 'deals'}
          />
          <StatCard
            title="Total Agents"
            value={(managerTeamMembers?.length || agentCount || 0).toLocaleString()}
            icon="/total-agents.svg"
            onClick={() => {
              setActiveCard?.('agents')
              navigate('/organization/team')
            }}
            isActive={activeCard === 'agents'}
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
            icon="fas fa-chart-bar"
            onClick={() => {
              setActiveCard?.('all-leads')
              navigateTo('/leads?status=all')
            }}
            isActive={activeCard === 'all-leads'}
          />
          <StatCard
            title="Contacted Leads"
            value={(contactedLeadsCount || 0).toLocaleString()}
            icon="fas fa-phone"
            onClick={() => {
              setActiveCard?.('contacted-leads')
              navigateTo('/leads?status=Contacted')
            }}
            isActive={activeCard === 'contacted-leads'}
          />
          <StatCard
            title="Non Contacted"
            value={(nonContactedLeadsCount || 0).toLocaleString()}
            icon="fas fa-user-clock"
            onClick={() => {
              setActiveCard?.('uncontacted-leads')
              navigateTo('/leads?status=Not Contacted')
            }}
            isActive={activeCard === 'uncontacted-leads'}
          />
          <StatCard
            title="All Deals"
            value={metrics.deals.total.toLocaleString()}
            icon="fas fa-handshake"
            onClick={() => {
              setActiveCard?.('deals')
              navigateTo('/deals')
            }}
            isActive={activeCard === 'deals'}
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
  profile?: CrmUserProfile | null
) {
  switch (userRole) {
    case 'administrator':
      return null

    case 'organization':
      return (
        <>
          {/* Team Overview for Organization */}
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

          {/* Recent Leads for Organization */}
          {recentLeads && recentLeads.length > 0 && (
            <div className="mb-8">
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                    <i className="fas fa-users w-5 h-5 mr-2 text-neutral-600"></i>
                    Recent Leads
                  </h2>
                  <p className="text-sm text-neutral-600 mt-1">Latest 10 leads from your organization</p>
                </div>
                <div>
                  <RecentLeadsList
                    leads={recentLeads.map(lead => ({
                      id: lead.id,
                      full_name: lead.full_name,
                      email: lead.email,
                      status: lead.status,
                      created_at: lead.created_at,
                      lead_source: lead.lead_source,
                      subsource: lead.subsource,
                      assigned_user: (lead as any).assigned_user || null
                    }))}
                    navigate={navigate as NavigateFunction}
                    showMoreButton={true}
                    profile={profile}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )

    case 'manager':
      return (
        <>
          {/* Manager-specific sections grid */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 mb-8">
            {/* Pipeline Overview */}
            {pipelineDateRange && setPipelineDateRange && pipelineLoading !== undefined && (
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
                    <PipelineAnalyticsChart data={pipelineAnalyticsData} loading={pipelineLoading} dateRange={pipelineDateRange} userRole={user?.role} />
                  </div>
                </div>
              </div>
            )}

            {/* Missed Call Notifications */}
            <div className="h-full min-w-0">
              <MissedCallNotifications />
            </div>
          </div>


          {/* Recent Leads for Manager */}
          {recentLeads && recentLeads.length > 0 && (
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
                  <TeamLeadsList leads={recentLeads as LeadRow[]} navigate={navigate} />
                </div>
              </div>
            </div>
          )}
        </>
      )

    case 'agent':
    default:
      return (
        <>
          {/* Recent Leads for Agent */}
          {recentLeads && recentLeads.length > 0 && (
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
                  <RecentLeadsList leads={recentLeads} navigate={navigate as NavigateFunction} profile={profile} />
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
            margin-right: 32px !important;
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
                style={{ fontSize: '12px', fontWeight: 500 }}
                angle={-45}
                textAnchor="end"
                height={80}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '12px' }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-white)',
                  border: '1px solid var(--color-gray-200)',
                  borderRadius: '8px',
                  boxShadow: '0 4px 6px -1px var(--color-gray-900) / 0.1',
                }}
                labelStyle={{ fontWeight: 600, marginBottom: '8px' }}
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

// Recent System Activity Component
function RecentSystemActivity({ data }: { data?: Array<{ id: string; message: string; timestamp: string; icon: string; color: string }> }) {
  // Use real data if available, otherwise show empty state
  if (!data || data.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <p className="text-neutral-600 font-medium">No recent activity</p>
        <p className="text-neutral-400 text-sm mt-1">Activity will appear as leads are imported</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {data.map((activity) => (
        <div key={activity.id} className="flex items-start space-x-3 p-3 bg-neutral-50 rounded-lg">
          <div className={`text-lg ${activity.color}`}>
            <i className={activity.icon}></i>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-neutral-800">{activity.message}</p>
            <p className="text-xs text-neutral-500">{activity.timestamp}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

// Manager Dashboard Components

// Assigned Leads Section Component
function AssignedLeadsSection({ user }: { user: CrmUserProfile | null }) {
  const [assignedLeads, setAssignedLeads] = useState<(LeadRow & { assigned_user?: { name: string; email: string } | null })[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const { data: profile } = useProfile()

  useEffect(() => {
    const fetchAssignedLeads = async () => {
      if (!user || user.role !== 'manager') return

      setLoading(true)
      try {
        const managerService = new ManagerService(user)
        const leads = await managerService.getAssignedLeads()
        setAssignedLeads(leads)
      } catch (error) {
        console.error('Error fetching assigned leads:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchAssignedLeads()
  }, [user])

  if (loading) {
    return (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-neutral-600">Loading assigned leads...</p>
      </div>
    )
  }

  if (assignedLeads.length === 0) {
    return (
      <div className="text-center py-8">
        <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-eye text-neutral-400 text-lg"></i>
        </div>
        <p className="text-neutral-600 font-medium">No assigned leads</p>
        <p className="text-neutral-400 text-sm mt-1">Leads will appear here when assigned by Organization</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {assignedLeads.slice(0, 5).map((lead) => (
        <div
          key={lead.id}
          className="flex items-center justify-between p-3 bg-neutral-50 rounded-lg cursor-pointer hover:bg-primary-50 transition-colors duration-200"
          onClick={() => {
            const basePath = getRoleBasedRoute('/leads', profile?.role)
            navigate(`${basePath}/profile/${lead.id}`)
          }}
        >
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
              <span className="text-white text-xs font-bold">
                {(lead.full_name || 'N/A').split(' ').map((n: string) => n[0]).join('').toUpperCase()}
              </span>
            </div>
            <div>
              <div className="text-sm font-semibold text-neutral-800">{lead.full_name || 'N/A'}</div>
              <div className="text-xs text-neutral-500">{lead.company || 'No Company'}</div>
              {lead.assigned_user && (
                <div className="text-xs text-primary">Assigned to: {lead.assigned_user.name}</div>
              )}
            </div>
          </div>
          <div className="text-right">
            <div className={`text-xs px-2 py-1 rounded-full ${lead.status === 'Qualified' ? 'bg-success-light text-success-dark' :
              lead.status === 'Contacted' ? 'bg-info-light text-info' :
                lead.status === 'Unqualified' ? 'bg-error-light text-error-dark' :
                  'bg-neutral-100 text-neutral-800'
              }`}>
              {lead.status || 'Not Contacted'}
            </div>
          </div>
        </div>
      ))}
      {assignedLeads.length > 5 && (
        <div className="text-center pt-2">
          <button
            onClick={() => navigate(getRoleBasedRoute('/leads', profile?.role))}
            className="text-sm text-primary hover:text-primary-dark font-medium"
          >
            View all {assignedLeads.length} assigned leads
          </button>
        </div>
      )}
    </div>
  )
}

// User Management Section Component
function UserManagementSection({ user }: { user: CrmUserProfile | null }) {
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [formData, setFormData] = useState({ name: '', email: '' })
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleCreateAgent = async () => {
    if (!user || user.role !== 'manager') return

    setLoading(true)
    try {
      const managerService = new ManagerService(user)
      const success = await managerService.createAgent({
        name: formData.name,
        email: formData.email,
        role: 'agent',
        parentId: user.id,
        organizationId: user.organization_id || user.id
      })

      if (success) {
        alert('Agent created successfully! The agent can now access the system.')
        setFormData({ name: '', email: '' })
        setShowCreateForm(false)
      } else {
        alert('Failed to create agent. Please try again.')
      }
    } catch (error) {
      console.error('Error creating agent:', error)
      alert('Error creating agent request. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (showCreateForm) {
    return (
      <div className="space-y-4">
        <div className="text-center py-2">
          <h3 className="text-md font-semibold text-neutral-800 mb-2">Create New Agent</h3>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1">Agent Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="Enter agent name"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1">Email Address</label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="Enter email address"
            />
          </div>
        </div>

        <div className="flex space-x-2">
          <button
            onClick={handleCreateAgent}
            disabled={loading || !formData.name || !formData.email}
            className="flex-1 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Creating...' : 'Create Agent'}
          </button>
          <button
            onClick={() => setShowCreateForm(false)}
            className="px-4 py-2 bg-neutral-200 text-neutral-700 rounded-lg hover:bg-neutral-300"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="text-center py-4">
        <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-user-plus text-primary text-lg"></i>
        </div>
        <p className="text-neutral-600 font-medium mb-2">Manage Team Members</p>
        <p className="text-neutral-400 text-sm mb-4">Create and manage agents in your team</p>
      </div>

      <div className="space-y-3">
        <button
          onClick={() => setShowCreateForm(true)}
          className="w-full p-3 bg-primary-50 hover:bg-primary-100 border border-primary-200 rounded-lg transition-colors duration-200 text-left"
        >
          <div className="flex items-center space-x-3">
            <i className="fas fa-plus text-primary"></i>
            <div>
              <div className="font-semibold text-neutral-800">Create New Agent</div>
              <div className="text-sm text-neutral-600">Add a new team member</div>
            </div>
          </div>
        </button>

        <button
          onClick={() => navigate('/user-management/agents')}
          className="w-full p-3 bg-success-light hover:bg-success border border-success rounded-lg transition-colors duration-200 text-left"
        >
          <div className="flex items-center space-x-3">
            <i className="fas fa-users text-success"></i>
            <div>
              <div className="font-semibold text-neutral-800">Manage Agents</div>
              <div className="text-sm text-neutral-600">View and edit team members</div>
            </div>
          </div>
        </button>
      </div>

      <div className="mt-4 p-3 bg-info-light border border-info rounded-lg">
        <div className="flex items-start space-x-2">
          <i className="fas fa-info-circle text-info mt-0.5"></i>
          <div className="text-sm text-info-dark">
            <p className="font-medium">Agent Creation</p>
            <p className="text-xs mt-1">New agents will be created with active status and can access the system immediately</p>
          </div>
        </div>
      </div>
    </div>
  )
}

// Team Performance Section Component
function TeamPerformanceSection({ user }: { user: CrmUserProfile | null }) {
  const [performanceMetrics, setPerformanceMetrics] = useState<any>(null)
  const [teamMembers, setTeamMembers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchPerformanceData = async () => {
      if (!user || user.role !== 'manager') return

      setLoading(true)
      try {
        const managerService = new ManagerService(user)
        const [metrics, members] = await Promise.all([
          managerService.getTeamPerformanceMetrics(),
          managerService.getTeamMembers()
        ])
        setPerformanceMetrics(metrics)
        setTeamMembers(members)
      } catch (error) {
        console.error('Error fetching performance data:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchPerformanceData()
  }, [user])

  if (loading) {
    return (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-neutral-600">Loading performance data...</p>
      </div>
    )
  }

  if (!teamMembers || teamMembers.length === 0) {
    return (
      <div className="text-center py-8">
        <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-chart-line text-neutral-400 text-lg"></i>
        </div>
        <p className="text-neutral-600 font-medium">No team data</p>
        <p className="text-neutral-400 text-sm mt-1">Performance metrics will appear when you have team members</p>
      </div>
    )
  }

  const performanceData = [
    { label: 'Total Leads', value: performanceMetrics?.totalLeads || 0, icon: 'fas fa-chart-bar', color: 'text-primary' },
    { label: 'Qualified Leads', value: performanceMetrics?.qualifiedLeads || 0, icon: 'fas fa-handshake', color: 'text-success' },
    { label: 'Conversion Rate', value: `${performanceMetrics?.conversionRate?.toFixed(1) || 0}%`, icon: 'fas fa-percentage', color: 'text-info' },
    { label: 'Team Size', value: teamMembers.length, icon: 'fas fa-user-tie', color: 'text-warning' }
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {performanceData.map((item, index) => (
          <div key={index} className="p-3 bg-neutral-50 rounded-lg text-center">
            <div className={`text-lg mb-1 ${item.color}`}>
              <i className={item.icon}></i>
            </div>
            <div className="text-lg font-bold text-neutral-800">{item.value}</div>
            <div className="text-xs text-neutral-600">{item.label}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 p-3 bg-success-light border border-success rounded-lg">
        <div className="flex items-center space-x-2">
          <i className="fas fa-trophy text-success"></i>
          <div className="text-sm text-success-dark">
            <p className="font-medium">Top Performer</p>
            <p className="text-xs mt-1">{performanceMetrics?.topPerformer || 'N/A'}</p>
          </div>
        </div>
      </div>

      <div className="mt-2 p-3 bg-info-light border border-info rounded-lg">
        <div className="flex items-center space-x-2">
          <i className="fas fa-clock text-info"></i>
          <div className="text-sm text-info-dark">
            <p className="font-medium">Avg Response Time</p>
            <p className="text-xs mt-1">{performanceMetrics?.averageResponseTime || 0} hours</p>
          </div>
        </div>
      </div>
    </div>
  )
}

// Individual Agent Sections Component for Manager Dashboard
function IndividualAgentSections({ user }: { user: CrmUserProfile | null }) {
  const [agents, setAgents] = useState<TeamMemberWithPerformance[]>([])
  const [loading, setLoading] = useState(true)
  const [editingAgent, setEditingAgent] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ name: '', email: '' })

  useEffect(() => {
    const fetchAgents = async () => {
      if (!user || user.role !== 'manager') return

      setLoading(true)
      try {
        const managerService = new ManagerService(user)
        const agentsData = await managerService.getTeamMembers()
        // Map ManagerTeamMember to TeamMemberWithPerformance
        const mappedAgents: TeamMemberWithPerformance[] = agentsData.map(member => ({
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
        setAgents(mappedAgents)
      } catch (error) {
        console.error('Error fetching agents:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchAgents()
  }, [user])

  const handleToggleStatus = async (agentId: string, currentStatus: string) => {
    if (!user || user.role !== 'manager') return

    const isBlocked = currentStatus === 'active'
    const newStatus: 'active' | 'inactive' | 'suspended' = isBlocked ? 'suspended' : 'active'

    try {
      const managerService = new ManagerService(user)
      const success = await managerService.toggleAgentStatus(agentId, isBlocked)

      if (success) {
        // Get agent details for notification
        const agent = agents.find(a => a.id === agentId)

        // Send notification for status change
        if (agent && user) {
          try {
            await sendUserApprovalNotification({
              userId: agentId,
              userName: agent.name,
              userEmail: agent.email,
              userRole: 'agent',
              organizationId: user.organization_id || user.id,
              organizationName: user.name,
              approvedByUserId: user.id,
              approvedByUserName: user.name,
              previousStatus: currentStatus,
              newStatus: newStatus
            })
          } catch (notificationError) {
            console.error('❌ Notification failed but status change succeeded:', notificationError)
            // Don't throw - status change was successful
          }
        }

        setAgents(prev =>
          prev.map(agent =>
            agent.id === agentId
              ? { ...agent, status: newStatus }
              : agent
          )
        )
        alert(`Agent ${isBlocked ? 'blocked' : 'unblocked'} successfully!`)
      } else {
        alert('Failed to update agent status. Please try again.')
      }
    } catch (error) {
      console.error('Error updating agent status:', error)
      alert('Error updating agent status. Please try again.')
    }
  }

  const handleEditAgent = (agent: TeamMemberWithPerformance) => {
    setEditingAgent(agent.id)
    setEditForm({ name: agent.name, email: agent.email })
  }

  const handleSaveEdit = async (agentId: string) => {
    if (!user || user.role !== 'manager') return

    try {
      const managerService = new ManagerService(user)
      const success = await managerService.updateAgentDetails(agentId, editForm)

      if (success) {
        setAgents(prev =>
          prev.map(agent =>
            agent.id === agentId
              ? { ...agent, name: editForm.name, email: editForm.email }
              : agent
          )
        )
        setEditingAgent(null)
        alert('Agent details updated successfully!')
      } else {
        alert('Failed to update agent details. Please try again.')
      }
    } catch (error) {
      console.error('Error updating agent details:', error)
      alert('Error updating agent details. Please try again.')
    }
  }

  if (loading) {
    return (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-neutral-600">Loading team members...</p>
      </div>
    )
  }

  if (agents.length === 0) {
    return (
      <div className="text-center py-8">
        <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-users text-neutral-400 text-lg"></i>
        </div>
        <p className="text-neutral-600 font-medium">No team members</p>
        <p className="text-neutral-400 text-sm mt-1">Agents will appear here when added to your team</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {agents.map((agent) => (
        <div key={agent.id} className="bg-neutral-50 rounded-lg p-6 border border-neutral-200">
          {/* Agent Header */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                <span className="text-white font-bold text-lg">
                  {agent.name.split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                </span>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-neutral-800">{agent.name}</h3>
                <p className="text-sm text-neutral-600">{agent.email}</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <div className={`px-3 py-1 rounded-full text-xs font-medium ${agent.status === 'active' ? 'bg-success-light text-success-dark' :
                agent.status === 'suspended' ? 'bg-error-light text-error-dark' :
                  agent.status === 'inactive' ? 'bg-warning-light text-warning-dark' :
                    'bg-neutral-100 text-neutral-800'
                }`}>
                {agent.status || 'Unknown'}
              </div>
              <button
                onClick={() => handleEditAgent(agent)}
                className="p-2 text-neutral-600 hover:text-primary hover:bg-primary-50 rounded-lg transition-colors duration-200"
                title="Edit Agent"
              >
                <i className="fas fa-edit"></i>
              </button>
            </div>
          </div>

          {/* Agent Performance Metrics */}
          <div className="grid grid-cols-2 gap-4 mb-4 sm:grid-cols-4">
            <div className="text-center p-3 bg-white rounded-lg border">
              <div className="text-2xl font-bold text-primary">{agent.performance?.totalLeads || 0}</div>
              <div className="text-xs text-neutral-600">Total Leads</div>
            </div>
            <div className="text-center p-3 bg-white rounded-lg border">
              <div className="text-2xl font-bold text-success">{agent.performance?.qualifiedLeads || 0}</div>
              <div className="text-xs text-neutral-600">Qualified</div>
            </div>
            <div className="text-center p-3 bg-white rounded-lg border">
              <div className="text-2xl font-bold text-info">{agent.performance?.conversionRate?.toFixed(1) || 0}%</div>
              <div className="text-xs text-neutral-600">Conversion</div>
            </div>
            <div className="text-center p-3 bg-white rounded-lg border">
              <div className="text-2xl font-bold text-warning">{agent.performance?.recentActivity || 0}</div>
              <div className="text-xs text-neutral-600">Recent Activity</div>
            </div>
          </div>

          {/* Agent Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-neutral-200">
            <div className="text-sm text-neutral-500">
              Avg Response Time: {agent.performance?.averageResponseTime || 0} hours
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => handleToggleStatus(agent.id, agent.status)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200 ${agent.status === 'active'
                  ? 'bg-error text-white hover:bg-error-dark'
                  : 'bg-success text-white hover:bg-success-dark'
                  }`}
              >
                {agent.status === 'active' ? (
                  <>
                    <i className="fas fa-ban mr-2"></i>
                    Block Agent
                  </>
                ) : (
                  <>
                    <i className="fas fa-check mr-2"></i>
                    Unblock Agent
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Edit Form Modal */}
          {editingAgent === agent.id && (
            <div className="mt-4 p-4 bg-white rounded-lg border border-neutral-200">
              <h4 className="text-md font-semibold text-neutral-800 mb-3">Edit Agent Details</h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Agent Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={() => handleSaveEdit(agent.id)}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200"
                  >
                    Save Changes
                  </button>
                  <button
                    onClick={() => setEditingAgent(null)}
                    className="px-4 py-2 bg-neutral-200 text-neutral-700 rounded-lg hover:bg-neutral-300 transition-colors duration-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}