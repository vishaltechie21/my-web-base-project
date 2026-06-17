import { useProfile } from '../../../hooks/useProfile'
import { useFeatures } from '../../../hooks/useFeatures'
import { usePermissions } from '../../../components/layout/permissions-context'
import { useAuthorizationAccess } from '../../../components/layout/authorization-context'
import OrganizationDashboard from './OrganizationDashboard'
import HrDashboard from './HrDashboard'
import OtherDashboard from './OtherDashboard'
import Loader from '../../../components/Loader'

/**
 * HRMS dashboard variant picker. Access is enforced by HrmsModuleGuard on the /hrms route.
 */
export default function DashboardRouter() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { isLoading: featuresLoading } = useFeatures()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()
  const { isLoading: authLoading } = useAuthorizationAccess()

  if (profileLoading || featuresLoading || permissionsLoading || authLoading) {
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

  if (profile.role === 'manager' || profile.is_supervisor === true) {
    return <OtherDashboard profile={profile} />
  }

  if (
    profile.role === 'hr' ||
    hasPermission('module_access_hrms') ||
    hasPermission('view_employees')
  ) {
    return <HrDashboard />
  }

  return <OtherDashboard profile={profile} />
}
