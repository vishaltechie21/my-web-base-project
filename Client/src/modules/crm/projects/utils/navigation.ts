import type { CrmUserProfile } from '@shared/types/user'
import type { ProjectWithPlots } from '@shared/types/project'

/**
 * Get back navigation URL with organization parameter preserved
 * Used for maintaining organization filter context when navigating between pages
 */
export const getBackNavigationUrl = (
  searchParams: URLSearchParams,
  profile: CrmUserProfile | null | undefined,
  project: ProjectWithPlots | null | undefined
): string => {
  // Check if organization param exists in current URL
  const organizationParam = searchParams.get('organization')
  
  // If we're an administrator and have organization param, preserve it
  if (profile?.role === 'administrator') {
    if (organizationParam) {
      return `/projects?organization=${organizationParam}`
    }
    // Fallback: use project's organization_id if available
    if (project?.organization_id) {
      return `/projects?organization=${project.organization_id}`
    }
  }
  
  // For non-administrators, just go back to projects
  return '/projects'
}

