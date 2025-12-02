import { useProfile } from '../../../hooks/useProfile'
import OrganizationDashboard from './OrganizationDashboard'
import HrDashboard from './HrDashboard'
import ManagerDashboard from './ManagerDashboard'
import AgentDashboard from './AgentDashboard'
import OtherDashboard from './OtherDashboard'

export default function DashboardRouter() {
  const { data: profile, loading } = useProfile()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 text-neutral-600">
        Loading HRMS dashboard...
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 text-neutral-600">
        Unable to determine your profile. Please sign in again.
      </div>
    )
  }

  switch (profile.role) {
    case 'organization':
      return <OrganizationDashboard />
    case 'hr':
      return <HrDashboard />
    case 'manager':
      return <ManagerDashboard />
    case 'agent':
      return <AgentDashboard />
    case 'other':
      // "Other" role users see a custom HRMS dashboard
      return <OtherDashboard profile={profile} />
    default:
      return <OrganizationDashboard />
  }
}


