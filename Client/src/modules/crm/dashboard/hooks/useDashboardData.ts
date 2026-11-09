import { useEffect, useState, useRef } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { DashboardService, type CrmDashboardApiPayload } from '@crm/dashboard/api/dashboardService'

// Module-level cache for instant dashboard rendering across route transitions
const dashboardCache: Record<string, { data: CrmDashboardApiPayload; timestamp: number } | undefined> = {}
const inFlightPromises: Record<string, Promise<CrmDashboardApiPayload> | undefined> = {}
const DASHBOARD_CACHE_TTL_MS = 60000 // 1 minute

export function invalidateDashboardCache(userId?: string) {
  if (userId) {
    delete dashboardCache[userId]
    delete inFlightPromises[userId]
  } else {
    Object.keys(dashboardCache).forEach(k => delete dashboardCache[k])
    Object.keys(inFlightPromises).forEach(k => delete inFlightPromises[k])
  }
}

export function useDashboardData() {
  const { data: user, loading: profileLoading } = useProfile()
  const userId = user?.id

  const getCachedData = () => {
    if (!userId) return null
    return dashboardCache[userId]?.data ?? null
  }

  const [dashboardData, setDashboardData] = useState<CrmDashboardApiPayload | null>(getCachedData)
  const [loading, setLoading] = useState<boolean>(() => !getCachedData())
  const [error, setError] = useState<string | null>(null)
  const isInitialMount = useRef(true)

  useEffect(() => {
    if (!user || !userId) {
      if (!profileLoading) {
        setDashboardData(null)
        setLoading(false)
      }
      return
    }

    const cached = dashboardCache[userId]
    const isFresh = cached && Date.now() - cached.timestamp < DASHBOARD_CACHE_TTL_MS

    if (cached) {
      setDashboardData(cached.data)
      setLoading(false)
      if (isFresh && !isInitialMount.current) {
        return
      }
    } else {
      setLoading(true)
    }

    isInitialMount.current = false
    let mounted = true

    const fetchDashboardData = async () => {
      try {
        setError(null)

        if (!inFlightPromises[userId]) {
          const service = new DashboardService(user)
          inFlightPromises[userId] = service.getCrmDashboardFull()
        }

        const data = await inFlightPromises[userId]

        dashboardCache[userId] = {
          data,
          timestamp: Date.now(),
        }

        if (mounted) {
          setDashboardData(data)
        }
      } catch (err) {
        console.error('Dashboard data fetch error:', err)
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard data')
        }
      } finally {
        delete inFlightPromises[userId]
        if (mounted) {
          setLoading(false)
        }
      }
    }

    fetchDashboardData()

    return () => {
      mounted = false
    }
  }, [user, userId, profileLoading])

  return {
    data: dashboardData,
    loading: loading && !dashboardData,
    error,
    user
  }
}
