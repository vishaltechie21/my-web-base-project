import { useProfile } from '../../../hooks/useProfile'
import { useFeatures } from '../../../hooks/useFeatures'
import { useAuthorizationAccess } from '../../../components/layout/authorization-context'
import OrganizationDashboard from './OrganizationDashboard'
import HrDashboard from './HrDashboard'
import OtherDashboard from './OtherDashboard'
import SupervisorDashboard from './SupervisorDashboard'
import Loader from '../../../components/Loader'
import { hasTeamVisibility } from '../../../utils/teamVisibility'
import { isHrmsTeamOnly } from '../../../utils/hrmsTeamOnly'

/**
 * HRMS dashboard variant picker. Access is enforced by HrmsModuleGuard on the /hrms route.
 */
export default function DashboardRouter() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { isLoading: featuresLoading } = useFeatures()
  const { isLoading: authLoading } = useAuthorizationAccess()

  if (!profile && (profileLoading || featuresLoading || authLoading)) {
    return <Loader />
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 text-neutral-600">
        Unable to determine your profile. Please sign in again.
      </div>
    )
  }

  if (profile.role === 'organization' || profile.role === 'administrator') {
    return <OrganizationDashboard />
  }

  if (isHrmsTeamOnly(profile)) {
    return <SupervisorDashboard profile={profile} />
  }

  if (profile.role === 'manager' || hasTeamVisibility(profile)) {
    return <OtherDashboard profile={profile} />
  }

  if (profile.role === 'hr') {
    return <HrDashboard />
  }

  return <OtherDashboard profile={profile} />
}
