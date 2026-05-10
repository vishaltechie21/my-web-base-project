import { useProfile } from '../../../hooks/useProfile'
import OrganizationDashboard from './OrganizationDashboard'
import HrDashboard from './HrDashboard'
import OtherDashboard from './OtherDashboard'
import Loader from '../../../components/Loader'

export default function DashboardRouter() {
  const { data: profile, loading } = useProfile()

  if (loading) {
    return <Loader />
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
      // Managers now use the unified employee dashboard (with team stats)
      return <OtherDashboard profile={profile} />
    case 'agent':
      // Agents now use the unified employee dashboard
      return <OtherDashboard profile={profile} />
    case 'other':
      // Trainers and other roles use the unified employee dashboard
      return <OtherDashboard profile={profile} />
    default:
      return <OrganizationDashboard />
  }
}
