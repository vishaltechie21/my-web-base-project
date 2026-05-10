import { Navigate, useLocation } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'

/**
 * Component that redirects old routes to new role-based routes
 */
export function RoleBasedRedirect() {
  const { data: profile } = useProfile()
  const location = useLocation()
  
  // If path already starts with a role prefix, don't redirect (avoid infinite loops)
  const pathname = location.pathname
  if (pathname.startsWith('/agent/') || 
      pathname.startsWith('/manager/') || 
      pathname.startsWith('/channel-partner/') ||
      pathname.startsWith('/organization/') || 
      pathname.startsWith('/superadmin/')) {
    // Already a role-based route, redirect to dashboard instead
    const dashboardRoute = getRoleBasedRoute('/dashboard', profile?.role)
    return <Navigate to={dashboardRoute} replace />
  }
  
  // Get the old path and redirect to role-based path
  const newPath = getRoleBasedRoute(location.pathname, profile?.role)
  
  // Preserve query parameters
  const search = location.search
  
  // Prevent infinite loops: if new path is same as current, redirect to dashboard
  if (newPath === pathname) {
    const dashboardRoute = getRoleBasedRoute('/dashboard', profile?.role)
    return <Navigate to={dashboardRoute} replace />
  }
  
  return <Navigate to={`${newPath}${search}`} replace />
}

