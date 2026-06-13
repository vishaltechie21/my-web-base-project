import { Navigate } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { useFeatures } from '../../../hooks/useFeatures'
import { usePermissions } from '../../../components/layout/permissions-context'
import { useAuthorizationAccess } from '../../../components/layout/authorization-context'
import OrganizationDashboard from './OrganizationDashboard'
import HrDashboard from './HrDashboard'
import OtherDashboard from './OtherDashboard'
import Loader from '../../../components/Loader'
import {
  canAccessHrmsModule,
  resolveCrmEntryRoute,
} from '../../../utils/resolveHomeRoute'

export default function DashboardRouter() {
  const { data: profile, loading } = useProfile()
  const { hasFeature } = useFeatures()
  const { hasPermission } = usePermissions()
  const { can } = useAuthorizationAccess()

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

  if (!canAccessHrmsModule(profile, hasPermission, hasFeature)) {
    return (
      <Navigate
        to={resolveCrmEntryRoute(profile, hasPermission, hasFeature, can)}
        replace
      />
    )
  }

  if (profile.role === 'organization') {
    return <OrganizationDashboard />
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
