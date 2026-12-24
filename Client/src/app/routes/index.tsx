import { lazy, Suspense, useEffect, useState } from 'react';
import { matchPath, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import AppLayout from '@app/layout/AppLayout';
import { ProtectedRoute } from './guards/ProtectedRoute';
import SubscriptionGuard from './guards/SubscriptionGuard';
import { RoleBasedRedirect } from './guards/RoleBasedRedirect';
import { useProfile } from '@shared/hooks/useProfile';
import { usePermissions } from '@core/auth/permissions-context';
import { useFeatures } from '@shared/hooks/useFeatures';
import { useAuthorizationAccess } from '@core/auth/authorization-context';
import { useAuth } from '@core/auth/auth-context';
import { resolveHomeRoute, resolveDashboardRoute } from '@shared/utils/resolveHomeRoute';
import { getCanonicalRoute } from '@shared/utils/canonicalRoutes';
import { clearStoredSession } from '@core/auth/sessionPersistence';
import {
  ACCOUNTS_ROUTE_PATHS,
  ADMIN_ROUTE_PATHS,
  CRM_ROUTE_PATHS,
  HOSPITAL_ROUTE_PATHS,
  HRMS_ROUTE_PATHS,
} from './routePatterns';

const Login = lazy(() => import('@app/pages/auth/Login'));
const PrivacyPolicy = lazy(() => import('@app/pages/auth/PrivacyPolicy'));
const TermsOfService = lazy(() => import('@app/pages/auth/TermsOfService'));
const Support = lazy(() => import('@app/pages/auth/Support'));
const NoAccess = lazy(() => import('@app/pages/NoAccess'));
const Dashboard = lazy(() => import('@crm/dashboard/pages/Dashboard'));

const CrmRoutes = lazy(() => import('./crm.routes'));
const HrmsRoutes = lazy(() => import('./hrms.routes'));
const AccountsRoutes = lazy(() => import('./accounts.routes'));
const HospitalRoutes = lazy(() => import('./hospital.routes'));
const AdminRoutes = lazy(() => import('./admin.routes'));

const LOADING_TIMEOUT_MS = 15000;

function matchesAny(pathname: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => matchPath({ path: pattern, end: true }, pathname) !== null);
}

/** Becomes true when `isLoading` has stayed true for longer than `ms`. */
function useLoadingTimeout(isLoading: boolean, ms = LOADING_TIMEOUT_MS): boolean {
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setTimedOut(true), ms);
    return () => clearTimeout(timer);
  }, [isLoading, ms]);

  return timedOut;
}

function LoadError({ message }: { message?: string | null }) {
  const { signOut } = useAuth();

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      window.location.assign('/login');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: 24,
        textAlign: 'center',
      }}
    >
      <h2 style={{ margin: 0 }}>Unable to load your workspace</h2>
      <p style={{ margin: 0, maxWidth: 420, opacity: 0.75 }}>
        {message || 'The server took too long to respond. Please check your connection and try again.'}
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => window.location.reload()}>
          Retry
        </button>
        <button type="button" onClick={handleSignOut}>
          Sign out
        </button>
      </div>
    </div>
  );
}

function ProtectedModuleDispatcher() {
  const { pathname } = useLocation();

  if (matchesAny(pathname, ACCOUNTS_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader fullScreen />}>
        <AccountsRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, HOSPITAL_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader fullScreen />}>
        <HospitalRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, HRMS_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader fullScreen />}>
        <HrmsRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, ADMIN_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader fullScreen />}>
        <AdminRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, CRM_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader fullScreen />}>
        <CrmRoutes />
      </Suspense>
    );
  }
  return <RoleBasedRedirect />;
}

function RootRedirect() {
  const { isAuthenticated, loading: sessionLoading } = useAuth();
  const { data: profile, loading: profileLoading, error: profileError } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authzLoading } = useAuthorizationAccess();

  // 1. Wait ONLY for auth session check from storage / token
  if (sessionLoading) {
    return <Loader label="Loading..." fullScreen />;
  }

  // 2. Unauthenticated visitors go straight to /login immediately without waiting!
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // 3. Stale session where profile could not be loaded (e.g. 401 Unauthorized / expired token)
  if (!profileLoading && !profile) {
    console.warn('[RootRedirect] Session active but profile not found. Clearing stale session.', profileError);
    clearStoredSession();
    return <Navigate to="/login" replace />;
  }

  // 4. User is authenticated — now wait for profile & permissions to resolve target module route
  const isResolving = profileLoading || permissionsLoading || featuresLoading || authzLoading;
  const timedOut = useLoadingTimeout(isResolving, 8000);

  if (isResolving) {
    if (timedOut) {
      console.warn('[RootRedirect] resolution timed out', {
        profileLoading,
        permissionsLoading,
        featuresLoading,
        authzLoading,
      });
      // If profile is available, navigate to home even if background permissions timed out
      if (profile) {
        const home = resolveHomeRoute(profile, hasPermission, hasFeature, can);
        return <Navigate to={home} replace />;
      }
      console.warn('[RootRedirect] Resolution timed out without profile. Clearing stale session.');
      clearStoredSession();
      return <Navigate to="/login" replace />;
    }
    return <Loader label="Loading workspace..." fullScreen />;
  }

  // 4. Stale session where profile could not be loaded (e.g. 401 Unauthorized / expired token)
  if (!profile) {
    console.warn('[RootRedirect] Session active but profile not found. Clearing stale session.', profileError);
    clearStoredSession();
    return <Navigate to="/login" replace />;
  }

  const home = resolveHomeRoute(profile, hasPermission, hasFeature, can);
  return <Navigate to={home} replace />;
}

function DashboardRoute() {
  const { data: profile, loading: profileLoading, error: profileError } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authzLoading } = useAuthorizationAccess();

  const isLoading = profileLoading || permissionsLoading || featuresLoading || authzLoading;
  const timedOut = useLoadingTimeout(isLoading, 8000);

  if (isLoading) {
    if (timedOut) {
      console.warn('[DashboardRoute] loading timed out', {
        profileLoading,
        permissionsLoading,
        featuresLoading,
        authzLoading,
      });
      if (profile) {
        return <Dashboard />;
      }
      return <LoadError message={profileError} />;
    }
    return <Loader label="..." fullScreen />;
  }

  if (!profile) {
    clearStoredSession();
    return <Navigate to="/login" replace />;
  }

  const dashboardPath = getCanonicalRoute('/dashboard', profile.role);
  const home = resolveDashboardRoute(profile, hasPermission, hasFeature, can);

  if (home !== dashboardPath) {
    return <Navigate to={home} replace />;
  }

  return <Dashboard />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<Loader fullScreen />}>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<Login />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/support" element={<Support />} />
        <Route
          element={
            <ProtectedRoute>
              <SubscriptionGuard>
                <AppLayout />
              </SubscriptionGuard>
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardRoute />} />
          <Route path="/no-access" element={<NoAccess />} />
          <Route path="/agent/*" element={<RoleBasedRedirect />} />
          <Route path="/manager/*" element={<RoleBasedRedirect />} />
          <Route path="/other/*" element={<RoleBasedRedirect />} />
          <Route path="/*" element={<ProtectedModuleDispatcher />} />
        </Route>
        <Route path="*" element={<RoleBasedRedirect />} />
      </Routes>
    </Suspense>
  );
}