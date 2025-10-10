import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { usePermissions } from '../../components/layout/PermissionProvider'
import { PermissionGuard, ActionButton } from '../../components/layout/PermissionGuard'

interface DashboardStats {
  totalLeads: number
  activeLeads: number
  qualifiedLeads: number
  wonLeads: number
  totalSubAdmins: number
  activeSubAdmins: number
  totalUsers: number
  activeUsers: number
}

export default function SuperAdminDashboard() {
  const { user } = usePermissions()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user || user.role !== 'super_admin') return

    async function loadDashboardData() {
      try {
        setLoading(true)
        
        // Load leads data
        const { data: leadsData, error: leadsError } = await supabase
          .from('leads')
          .select('status')
          .eq('organization_id', user!.organization_id)

        if (leadsError) throw leadsError

        // Load sub admins data
        const { data: subAdminsData, error: subAdminsError } = await supabase
          .from('users')
          .select('status')
          .eq('role', 'sub_admin')
          .eq('organization_id', user!.organization_id)

        if (subAdminsError) throw subAdminsError

        // Load users data
        const { data: usersData, error: usersError } = await supabase
          .from('users')
          .select('status')
          .eq('role', 'user')
          .eq('organization_id', user!.organization_id)

        if (usersError) throw usersError

        // Calculate stats
        const leads = leadsData || []
        const subAdmins = subAdminsData || []
        const users = usersData || []

        setStats({
          totalLeads: leads.length,
          activeLeads: leads.filter(l => l.status !== 'Lost Lead').length,
          qualifiedLeads: leads.filter(l => l.status === 'Qualified').length,
          wonLeads: leads.filter(l => l.status === 'Won').length,
          totalSubAdmins: subAdmins.length,
          activeSubAdmins: subAdmins.filter(s => s.status === 'active').length,
          totalUsers: users.length,
          activeUsers: users.filter(u => u.status === 'active').length,
        })
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load dashboard data')
      } finally {
        setLoading(false)
      }
    }

    loadDashboardData()
  }, [user])

  if (user?.role !== 'super_admin') {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center text-error">
          Access denied. Only Super Admins can access this dashboard.
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-8">Loading dashboard...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center text-error">{error}</div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-theme-primary">Super Admin Dashboard</h1>
        <p className="text-sm text-theme-secondary">Welcome back, {user.name}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <PermissionGuard permission="view_leads">
          <StatCard
            title="Total Leads"
            value={stats?.totalLeads || 0}
            icon="📊"
            color="blue"
          />
        </PermissionGuard>
        
        <PermissionGuard permission="view_leads">
          <StatCard
            title="Active Leads"
            value={stats?.activeLeads || 0}
            icon="🎯"
            color="green"
          />
        </PermissionGuard>
        
        <PermissionGuard permission="view_leads">
          <StatCard
            title="Qualified Leads"
            value={stats?.qualifiedLeads || 0}
            icon="✅"
            color="emerald"
          />
        </PermissionGuard>
        
        <PermissionGuard permission="view_leads">
          <StatCard
            title="Won Leads"
            value={stats?.wonLeads || 0}
            icon="🏆"
            color="purple"
          />
        </PermissionGuard>
      </div>

      {/* User Management Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <PermissionGuard permission="manage_sub_admins">
          <StatCard
            title="Sub Admins"
            value={stats?.totalSubAdmins || 0}
            icon="👥"
            color="indigo"
          />
        </PermissionGuard>
        
        <PermissionGuard permission="manage_sub_admins">
          <StatCard
            title="Active Sub Admins"
            value={stats?.activeSubAdmins || 0}
            icon="✅"
            color="green"
          />
        </PermissionGuard>
        
        <PermissionGuard permission="manage_users">
          <StatCard
            title="Users"
            value={stats?.totalUsers || 0}
            icon="👤"
            color="blue"
          />
        </PermissionGuard>
        
        <PermissionGuard permission="manage_users">
          <StatCard
            title="Active Users"
            value={stats?.activeUsers || 0}
            icon="✅"
            color="green"
          />
        </PermissionGuard>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-theme-primary mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <ActionButton
            permission="assign_leads"
            className="p-4 border border-neutral-200 rounded-lg hover:bg-theme text-left"
          >
            <div className="text-sm font-medium text-theme-primary">Assign Leads</div>
            <div className="text-xs text-neutral-500">Assign leads to Sub Admins</div>
          </ActionButton>
          
          <ActionButton
            permission="view_analytics"
            className="p-4 border border-neutral-200 rounded-lg hover:bg-theme text-left"
          >
            <div className="text-sm font-medium text-theme-primary">View Analytics</div>
            <div className="text-xs text-neutral-500">View organization analytics</div>
          </ActionButton>
          
          <ActionButton
            permission="export_data"
            className="p-4 border border-neutral-200 rounded-lg hover:bg-theme text-left"
          >
            <div className="text-sm font-medium text-theme-primary">Export Data</div>
            <div className="text-xs text-neutral-500">Export leads and reports</div>
          </ActionButton>
          
          <ActionButton
            permission="manage_sub_admins"
            className="p-4 border border-neutral-200 rounded-lg hover:bg-theme text-left"
          >
            <div className="text-sm font-medium text-theme-primary">Manage Sub Admins</div>
            <div className="text-xs text-neutral-500">Block/unblock Sub Admins</div>
          </ActionButton>
          
          <ActionButton
            permission="manage_users"
            className="p-4 border border-neutral-200 rounded-lg hover:bg-theme text-left"
          >
            <div className="text-sm font-medium text-theme-primary">Manage Users</div>
            <div className="text-xs text-neutral-500">Block/unblock Users</div>
          </ActionButton>
        </div>
      </div>

      {/* Permission Status */}
      <div className="mt-6 bg-theme rounded-lg p-4">
        <h3 className="text-sm font-medium text-theme-primary mb-2">Your Permissions</h3>
        <div className="text-xs text-theme-secondary">
          You have {user.permissions?.length || 0} permissions granted:
          <div className="mt-1">
            {user.permissions?.map(permission => 
              permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
            ).join(', ') || 'No permissions granted'}
          </div>
        </div>
      </div>
    </div>
  )
}

function StatCard({ title, value, icon, color }: { 
  title: string
  value: number
  icon: string
  color: string
}) {
  const colorClasses = {
    blue: 'bg-primary-100 text-primary',
    green: 'bg-success-light text-success',
    emerald: 'bg-success-light text-success',
    purple: 'bg-primary-100 text-primary',
    indigo: 'bg-primary-100 text-primary',
  }

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-medium text-theme-secondary">{title}</div>
          <div className="text-2xl font-bold text-theme-primary">{value}</div>
        </div>
        <div className={`p-2 rounded-lg ${colorClasses[color as keyof typeof colorClasses]}`}>
          <span className="text-lg">{icon}</span>
        </div>
      </div>
    </div>
  )
}
