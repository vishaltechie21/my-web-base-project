import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useFeatures } from '../../hooks/useFeatures';
import { usePermissions } from './permissions-context';
import { useAuthorizationAccess } from './authorization-context';
import {
  canAccessHrmsModule,
  resolveCrmEntryRoute,
} from '../../utils/resolveHomeRoute';
import Loader from '../Loader';

interface HrmsModuleGuardProps {
  children: ReactNode;
}

/** Phase 3: HRMS routes require explicit HRMS feature + permission (not role name). */
export function HrmsModuleGuard({ children }: HrmsModuleGuardProps) {
  const { data: profile } = useProfile();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { can } = useAuthorizationAccess();

  if (featuresLoading || permissionsLoading) {
    return <Loader label="Verifying HRMS access..." fullScreen />;
  }

  if (!canAccessHrmsModule(profile ?? null, hasPermission, hasFeature)) {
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
