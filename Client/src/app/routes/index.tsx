import { lazy, Suspense, useEffect, useState } from 'react';
import { matchPath, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import AppLayout from '@app/layout/AppLayout';
import { ProtectedRoute } from './guards/ProtectedRoute';
import SubscriptionGuard from './guards/SubscriptionGuard';
import { RoleBasedRedirect } from './guards/RoleBasedRedirect';
import { HospitalOnlyGate } from './guards/HospitalOnlyGate';
import { useProfile } from '@shared/hooks/useProfile';
import { usePermissions } from '@core/auth/permissions-context';
import { useFeatures } from '@shared/hooks/useFeatures';
import { useAuthorizationAccess } from '@core/auth/authorization-context';
import { useAuth } from '@core/auth/auth-context';
import { resolveHomeRoute, resolveDashboardRoute } from '@shared/utils/resolveHomeRoute';
import { getCanonicalRoute } from '@shared/utils/canonicalRoutes';
import { clearActiveTabSession, getStoredSession, isStoredTokenExpired } from '@core/auth/sessionPersistence';
import {
  ACCOUNTS_ROUTE_PATHS,
  ADMIN_ROUTE_PATHS,
  CRM_ROUTE_PATHS,
  FACTORY_ROUTE_PATHS,
  HOSPITAL_ROUTE_PATHS,
  HRMS_ROUTE_PATHS,
} from './routePatterns';

const Login = lazy(() => import('@app/pages/auth/Login'));
const PrivacyPolicy = lazy(() => import('@app/pages/auth/PrivacyPolicy'));
const TermsOfService = lazy(() => import('@app/pages/auth/TermsOfService'));
const Support = lazy(() => import('@app/pages/auth/Support'));
const PublicDoctorProfilePage = lazy(
  () => import('@hospital/doctors/pages/PublicDoctorProfilePage')
);
const PublicLabReportPage = lazy(() => import('@hospital/lab/pages/PublicLabReportPage'));
const NoAccess = lazy(() => import('@app/pages/NoAccess'));
const Dashboard = lazy(() => import('@crm/dashboard/pages/Dashboard'));
const WhatsAppWebPage = lazy(() => import('../../modules/whatsapp/pages/WhatsAppWebPage'));

const CrmRoutes = lazy(() => import('./crm.routes'));
const HrmsRoutes = lazy(() => import('./hrms.routes'));
const AccountsRoutes = lazy(() => import('./accounts.routes'));
const HospitalRoutes = lazy(() => import('./hospital.routes'));
const FactoryRoutes = lazy(() => import('./factory.routes'));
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

  if (matchesAny(pathname, HOSPITAL_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader embedded />}>
        <HospitalRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, FACTORY_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader embedded />}>
        <FactoryRoutes />
      </Suspense>
    );
  }
  // Your own profile belongs to no module, so hospital-only logins open it too.
  if (pathname === '/profile') {
    return <OtherModules pathname={pathname} />;
  }
  // Shared in-app WhatsApp Web view (QR Linked Device, no API key required)
  // available from Hospital, HRMS, Accounts, and CRM without requiring full CRM.
  if (pathname === '/whatsapp') {
    return (
      <Suspense fallback={<Loader embedded />}>
        <WhatsAppWebPage />
      </Suspense>
    );
  }
  return (
    <HospitalOnlyGate>
      <OtherModules pathname={pathname} />
    </HospitalOnlyGate>
  );
}

function OtherModules({ pathname }: { pathname: string }) {
  if (matchesAny(pathname, ACCOUNTS_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader embedded />}>
        <AccountsRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, HRMS_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader embedded />}>
        <HrmsRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, ADMIN_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader embedded />}>
        <AdminRoutes />
      </Suspense>
    );
  }
  if (matchesAny(pathname, CRM_ROUTE_PATHS)) {
    return (
      <Suspense fallback={<Loader embedded />}>
        <CrmRoutes />
      </Suspense>
    );
  }
  return <RoleBasedRedirect />;
}

/**
 * Shown when we hold a session but could not load the profile behind it.
 *
 * Only an expired token means the session is really over, and that we can
 * decide locally from the token's own `exp` claim. Everything else — a 500, a
 * timeout, a dropped connection — leaves a valid token in place, so we keep it
 * and offer a retry instead of signing the user out behind their back.
 *
 * This replaced four separate `clearStoredSession()` calls that fired on any
 * missing profile, one of them on an 8-second resolution timeout: a slow
 * server was enough to end a session that had days left on it.
 */
function SessionFailure({ error }: { error?: string | null }) {
  const expired = isStoredTokenExpired();

  useEffect(() => {
    if (!expired) return;
    clearActiveTabSession(getStoredSession()?.storageType ?? null);
    // A full page load rather than <Navigate>: clearing storage does not reset
    // the in-memory auth state, and Login sends anything it still considers
    // authenticated straight back to "/", which would bounce forever.
    window.location.assign('/login');
  }, [expired]);

  if (expired) {
    return <Loader label="Signing you out..." fullScreen />;
  }

  return <LoadError message={error} />;
}

function RootRedirect() {
  const { isAuthenticated, loading: sessionLoading } = useAuth();
  const { data: profile, loading: profileLoading, error: profileError } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authzLoading } = useAuthorizationAccess();

  const isResolving = profileLoading || permissionsLoading || featuresLoading || authzLoading;

  // Called before any early return. This hook used to sit below the branches
  // that bail out on a missing profile, so React saw a different number of
  // hooks from one render to the next.
  const timedOut = useLoadingTimeout(isResolving, 8000);

  // 1. Wait only for the auth session check from storage / token
  if (sessionLoading) {
    return <Loader label="Loading..." fullScreen />;
  }

  // 2. Unauthenticated visitors go straight to /login without waiting
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // 3. Still resolving, still within budget — keep waiting
  if (isResolving && !timedOut) {
    return <Loader label="Loading workspace..." fullScreen />;
  }

  // 4. A profile is all that is needed to route, even if permissions timed out
  if (profile) {
    const home = resolveHomeRoute(profile, hasPermission, hasFeature, can);
    return <Navigate to={home} replace />;
  }

  // 5. No profile — resolution either finished empty or timed out. Whether
  //    that ends the session is decided by the token, not by this failure.
  console.warn('[RootRedirect] Session active but profile unavailable.', {
    timedOut,
    profileLoading,
    permissionsLoading,
    featuresLoading,
    authzLoading,
    profileError,
  });
  return <SessionFailure error={profileError} />;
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
    return <SessionFailure error={profileError} />;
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
        <Route path="/hospital/login" element={<Login variant="hospital" />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/support" element={<Support />} />
        <Route path="/dr/:id" element={<PublicDoctorProfilePage />} />
        <Route path="/lab-report/:token" element={<PublicLabReportPage />} />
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