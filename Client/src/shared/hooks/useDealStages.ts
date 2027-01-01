import { useQuery } from '@tanstack/react-query'
import { dealStageApi } from '@shared/api/dealStageApi'
import { DEFAULT_STAGES, type DealStageSettings } from '@shared/utils/dealStages'
import { useProfile } from './useProfile'

const USUAL: DealStageSettings = { stages: DEFAULT_STAGES, updatedAt: null }

export const dealStagesKey = (organizationId: string | null | undefined) => ['deal-stages', organizationId]

/**
 * The deal stages of a company: the caller's own, or the one that is named.
 * The usual stages are given while it loads and when it cannot be read, so no screen waits for it.
 */
export function useDealStages(organizationId?: string | null) {
  const { data: profile } = useProfile()
  const company = organizationId || profile?.organization_id || (profile?.role === 'organization' ? profile.id : null)
  const query = useQuery({
    queryKey: dealStagesKey(company),
    queryFn: () => dealStageApi.get(company!),
    enabled: Boolean(company),
    staleTime: 5 * 60_000,
  })
  return { ...(query.data ?? USUAL), company, isLoaded: query.isSuccess, error: query.error }
}
