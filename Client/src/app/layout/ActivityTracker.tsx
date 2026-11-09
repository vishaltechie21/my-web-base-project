import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useActivityLog } from '@shared/hooks/useActivityLog'

/**
 * Component that tracks page views AND API actions automatically.
 * - Page views are tracked via route changes.
 * - API mutations (POST/PUT/DELETE/PATCH) are tracked via the global fetch interceptor.
 */
export const ActivityTracker = () => {
  const location = useLocation()
  const { logActivity } = useActivityLog()

  // Track page views
  useEffect(() => {
    const getPageName = (path: string) => {
      const parts = path.split('/').filter(Boolean)
      if (parts.length === 0) return 'Dashboard'
      
      return parts.map(part => part.charAt(0).toUpperCase() + part.slice(1).replace(/-/g, ' ')).join(' > ')
    }

    const pageName = getPageName(location.pathname)
    
    logActivity(`Viewed ${pageName}`, 'page_view', {
      pathname: location.pathname,
      search: location.search
    })
  }, [location.pathname, location.search, logActivity])

  // Track API mutations via the global interceptor
  useEffect(() => {
    const handleApiActivity = (event: Event) => {
      const detail = (event as CustomEvent).detail
      if (detail?.activity_name) {
        logActivity(detail.activity_name, detail.activity_type || 'action', detail.details || {})
      }
    }

    window.addEventListener('api-activity', handleApiActivity)
    return () => window.removeEventListener('api-activity', handleApiActivity)
  }, [logActivity])

  return null // This component doesn't render anything
}
