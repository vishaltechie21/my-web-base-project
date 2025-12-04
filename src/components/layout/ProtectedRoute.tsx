import { Navigate } from 'react-router-dom'
import { useAuth } from './auth-context'
import Loader from '../Loader'

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth()

  if (loading) {
    return <Loader label="Loading session..." fullScreen />
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}
