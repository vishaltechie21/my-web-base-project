import { useEffect, useState } from 'react'
import { useProfile } from '../hooks/useProfile'
import { DashboardService, type CrmDashboardApiPayload } from '../services/dashboardService'

export function useDashboardData() {
  const { data: user, loading: profileLoading } = useProfile()
  const [dashboardData, setDashboardData] = useState<CrmDashboardApiPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true

    const fetchDashboardData = async () => {
      if (!user) {
        setDashboardData(null)
        setLoading(false)
        return
      }

      try {
        setLoading(true)
        setError(null)

        const service = new DashboardService(user)
        const data = await service.getCrmDashboardFull()

        if (mounted) {
          setDashboardData(data)
        }
      } catch (err) {
        console.error('Dashboard data fetch error:', err)
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard data')
        }
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    }

    fetchDashboardData()

    return () => {
      mounted = false
    }
  }, [user])

  return {
    data: dashboardData,
    loading: loading || profileLoading,
    error,
    user
  }
}
