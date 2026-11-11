import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import { useProfile } from '@shared/hooks/useProfile';
import { usePermissions } from '@core/auth/permissions-context';
import { useFeatures } from '@shared/hooks/useFeatures';
import { useAuthorizationAccess } from '@core/auth/authorization-context';
import { resolveDashboardRoute } from '@shared/utils/resolveHomeRoute';
import type { CrmRole } from '@shared/types/user';

export function RoleOnlyRoute({ roles, children }: { roles: CrmRole[]; children: ReactNode }) {
  const { data: profile, loading: profileLoading } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authzLoading } = useAuthorizationAccess();

  if (profileLoading || permissionsLoading || featuresLoading || authzLoading) {
    return <Loader label="Loading access..." fullScreen />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (!roles.includes(profile.role)) {
    return <Navigate to={resolveDashboardRoute(profile, hasPermission, hasFeature, can)} replace />;
  }

  return <>{children}</>;
}
