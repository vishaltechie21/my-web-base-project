import { Navigate, useLocation } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'

/**
 * Component that redirects old routes to new role-based routes
 */
export function RoleBasedRedirect() {
  const { data: profile } = useProfile()
  const location = useLocation()
  
  // Get the old path and redirect to role-based path
  const newPath = getRoleBasedRoute(location.pathname, profile?.role)
  
  // Preserve query parameters
  const search = location.search
  
  return <Navigate to={`${newPath}${search}`} replace />
}

