import { Navigate } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';
import { usePermissions } from '../components/layout/permissions-context';
import { useFeatures } from '../hooks/useFeatures';
import { useAuthorizationAccess } from '../components/layout/authorization-context';
import { resolveHomeRoute } from '../utils/resolveHomeRoute';
import Loader from '../components/Loader';

export default function NoAccess() {
  const { data: profile, loading: profileLoading } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authLoading } = useAuthorizationAccess();

  if (profileLoading || permissionsLoading || featuresLoading || authLoading) {
    return <Loader label="Checking access..." fullScreen />;
  }

  const home = resolveHomeRoute(profile ?? null, hasPermission, hasFeature, can);
  if (home !== '/no-access' && home !== '/login') {
    return <Navigate to={home} replace />;
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <i className="fas fa-lock text-xl" aria-hidden />
        </div>
        <h1 className="text-xl font-semibold text-neutral-900">No module access</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Your account does not have any CRM or HRMS permissions enabled yet. Contact your
          organization administrator to grant the features and permissions you need.
        </p>
        <a
          href="/profile"
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          Go to profile
        </a>
      </div>
    </div>
  );
}
