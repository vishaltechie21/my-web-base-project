import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useActivityLog } from '../../hooks/useActivityLog'

/**
 * Component that tracks page views automatically based on location changes
 */
export const ActivityTracker = () => {
  const location = useLocation()
  const { logActivity } = useActivityLog()

  useEffect(() => {
    // Determine a readable name for the page based on the pathname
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
  }, [location.pathname, logActivity])

  return null // This component doesn't render anything
}
