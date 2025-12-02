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
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading employees...</p>
        </div>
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


