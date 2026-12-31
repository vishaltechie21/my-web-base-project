import { usePermissions } from '@core/auth/permissions-context'
import { useFeatures } from '@shared/hooks/useFeatures'
import { visibleReports, type ReportModule } from '@shared/utils/reportMenus'

/** The reports of a module this person may open. */
export function useVisibleReports(module: ReportModule) {
  const { user, hasPermission } = usePermissions()
  const { hasFeature } = useFeatures()
  return visibleReports(module, { user, hasPermission, hasFeature })
}
