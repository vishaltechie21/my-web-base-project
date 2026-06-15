import { useProfile } from '../../hooks/useProfile'
import Loader from '../Loader'
import AgentUnitReleaseRequests from '../../pages/deals/AgentUnitReleaseRequests'
import UnitReleaseRequests from '../../pages/manager/UnitReleaseRequests'

/**
 * Managers approve/reject requests; agents and partners see their own submissions.
 */
export default function UnitReleaseRequestsRouter() {
  const { data: profile, loading } = useProfile()

  if (loading) {
    return <Loader label="Loading..." />
  }

  if (profile?.role === 'manager') {
    return <UnitReleaseRequests />
  }

  return <AgentUnitReleaseRequests />
}
