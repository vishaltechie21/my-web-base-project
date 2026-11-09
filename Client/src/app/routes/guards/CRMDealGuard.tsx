import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useFeatures } from "@shared/hooks/useFeatures";
import { usePermissions } from "@core/auth/permissions-context";
import { useAuthorizationAccess } from "@core/auth/authorization-context";
import {
  canUserViewDeals,
  canUserViewWonDeals,
  canUserViewLostDeals,
  canUserViewReopenRequests
} from "@shared/utils/crmAccess";
import { useProfile } from "@shared/hooks/useProfile";
import { resolveDashboardRoute } from "@shared/utils/resolveHomeRoute";
import Loader from "@shared/components/Loader";

interface CRMDealGuardProps {
  children: ReactNode;
  type?: "all" | "won" | "lost" | "reopen";
  redirectTo?: string;
}

/**
 * A specialized route guard for Deal-related routes.
 * It uses the centralized crmAccess utility to determine if the user
 * has permission to view specific deal sections.
 */
export function CRMDealGuard({
  children,
  type = "all",
  redirectTo,
}: CRMDealGuardProps) {
  const { data: profile } = useProfile();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { hasPermission, isLoading: permissionsLoading, user } = usePermissions();
  const { can } = useAuthorizationAccess();
  const resolvedRedirect =
    redirectTo ?? resolveDashboardRoute(profile ?? null, hasPermission, hasFeature, can);

  if (!user && (featuresLoading || permissionsLoading)) {
    return <Loader label="Verifying Deal access..." embedded />;
  }

  let hasAccess = false;

  if (type === "all") {
    hasAccess = canUserViewDeals(user, hasPermission, hasFeature);
  } else if (type === "won") {
    hasAccess = canUserViewWonDeals(user, hasPermission, hasFeature);
  } else if (type === "lost") {
    hasAccess = canUserViewLostDeals(user, hasPermission, hasFeature);
  } else if (type === "reopen") {
    hasAccess = canUserViewReopenRequests(user, hasPermission, hasFeature);
  }

  if (!hasAccess) {
    return <Navigate to={resolvedRedirect} replace />;
  }

  return <>{children}</>;
}
