import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { usePermissions } from '@core/auth/permissions-context';
import Loader from '@shared/components/Loader';
import { useProfile } from '@shared/hooks/useProfile';
import { canOpenAssets } from '../utils/assetAccess';

/** Sends people without asset access to their own assets. */
export default function AssetsGuard({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const { hasPermission, isLoading } = usePermissions();

  if (canOpenAssets(profile, hasPermission)) return <>{children}</>;
  if (!profile || isLoading) return <Loader label="Verifying access..." embedded />;
  return <Navigate to="/hrms/me/assets" replace />;
}
