import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useFeatures } from "@shared/hooks/useFeatures";
import { usePermissions } from "@core/auth/permissions-context";
import { useAuthorizationAccess } from "@core/auth/authorization-context";
import {
  canUserViewCallHistory,
  canUserViewCallerDesk,
  canUserViewIvrWale,
  canUserViewLiveCalls,
} from "@shared/utils/crmAccess";
import { useProfile } from "@shared/hooks/useProfile";
import { resolveDashboardRoute } from "@shared/utils/resolveHomeRoute";
import Loader from "@shared/components/Loader";

interface CRMCallGuardProps {
  children: ReactNode;
  type: "history" | "caller-desk" | "ivrwale" | "live";
  redirectTo?: string;
}

/**
 * A specialized route guard for Call-related routes.
 * It uses the centralized crmAccess utility to determine if the user
 * has permission to view specific call sections.
 */
export function CRMCallGuard({
  children,
  type,
  redirectTo,
}: CRMCallGuardProps) {
  const { data: profile } = useProfile();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { hasPermission, isLoading: permissionsLoading, user } = usePermissions();
  const { can } = useAuthorizationAccess();
  const resolvedRedirect =
    redirectTo ?? resolveDashboardRoute(profile ?? null, hasPermission, hasFeature, can);

  if (!user && (featuresLoading || permissionsLoading)) {
    return <Loader label="Verifying Call access..." embedded />;
  }

  let hasAccess = false;
  if (type === "history") {
    hasAccess = canUserViewCallHistory(user, hasPermission, hasFeature);
  } else if (type === "caller-desk") {
    hasAccess = canUserViewCallerDesk(user, hasPermission, hasFeature);
  } else if (type === "ivrwale") {
    hasAccess = canUserViewIvrWale(user, hasPermission, hasFeature);
  } else if (type === "live") {
    hasAccess = canUserViewLiveCalls(user, hasPermission, hasFeature);
  }

  if (!hasAccess) {
    return <Navigate to={resolvedRedirect} replace />;
  }

  return <>{children}</>;
}
