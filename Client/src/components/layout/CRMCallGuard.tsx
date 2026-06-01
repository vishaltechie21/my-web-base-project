import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useFeatures } from "../../hooks/useFeatures";
import { usePermissions } from "./permissions-context";
import {
  canUserViewCallHistory,
  canUserViewCallerDesk,
  canUserViewIvrWale,
} from "../../utils/crmAccess";
import Loader from "../Loader";

interface CRMCallGuardProps {
  children: ReactNode;
  type: "history" | "caller-desk" | "ivrwale";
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
  redirectTo = "/dashboard",
}: CRMCallGuardProps) {
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const {
    hasPermission,
    isLoading: permissionsLoading,
    user,
  } = usePermissions();

  if (featuresLoading || permissionsLoading) {
    return <Loader label="Verifying Call access..." fullScreen />;
  }

  // Use the centralized utility to check access
  let hasAccess = false;
  if (type === "history") {
    hasAccess = canUserViewCallHistory(user, hasPermission, hasFeature);
  } else if (type === "caller-desk") {
    hasAccess = canUserViewCallerDesk(user, hasPermission, hasFeature);
  } else if (type === "ivrwale") {
    hasAccess = canUserViewIvrWale(user, hasPermission, hasFeature);
  }

  if (!hasAccess) {
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}
