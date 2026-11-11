import { useProfile } from '@shared/hooks/useProfile'
import Loader from '@shared/components/Loader'
import AgentUnitReleaseRequests from '@crm/deals/pages/AgentUnitReleaseRequests'
import UnitReleaseRequests from '@admin/manager/pages/UnitReleaseRequests'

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
