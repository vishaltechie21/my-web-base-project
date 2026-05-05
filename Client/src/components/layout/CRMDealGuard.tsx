import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useFeatures } from "../../hooks/useFeatures";
import { usePermissions } from "./permissions-context";
import {
  canUserViewDeals,
  canUserViewWonDeals,
  canUserViewLostDeals,
  canUserViewReopenRequests
} from "../../utils/crmAccess";
import Loader from "../Loader";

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
  redirectTo = "/dashboard",
}: CRMDealGuardProps) {
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const {
    hasPermission,
    isLoading: permissionsLoading,
    user,
  } = usePermissions();

  if (featuresLoading || permissionsLoading) {
    return <Loader label="Verifying Deal access..." fullScreen />;
  }

  // Use the centralized utility to check access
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
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}
