import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { useFeatures } from '@shared/hooks/useFeatures';
import { usePermissions } from '@core/auth/permissions-context';
import { useAuthorizationAccess } from '@core/auth/authorization-context';
import {
  canAccessHrmsModule,
  resolveCrmEntryRoute,
} from '@shared/utils/resolveHomeRoute';
import Loader from '@shared/components/Loader';

interface HrmsModuleGuardProps {
  children: ReactNode;
}

/** Phase 3: HRMS routes require explicit HRMS feature + permission (not role name). */
export function HrmsModuleGuard({ children }: HrmsModuleGuardProps) {
  const { data: profile, loading: profileLoading } = useProfile();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { can, isLoading: authLoading } = useAuthorizationAccess();

  if (!profile && (profileLoading || featuresLoading || permissionsLoading || authLoading)) {
    return <Loader label="Verifying HRMS access..." embedded />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccessHrmsModule(profile, hasPermission, hasFeature)) {
    const fallback = resolveCrmEntryRoute(
      profile ?? null,
      hasPermission,
      hasFeature,
      can
    );
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
