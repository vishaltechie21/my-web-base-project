import type { DealStageSettings, DraftStage } from '@shared/utils/dealStages'
import { createApiClient } from './apiClient'

const { request, send } = createApiClient('deal-stages')

export interface DealStageChange {
  stages: DraftStage[]
  /** Where the deals of a stage go that is switched off: from key to key. */
  moves: Record<string, string>
  updatedAt: string | null
}

export const dealStageApi = {
  get: (organizationId: string) => request<DealStageSettings>(`/${encodeURIComponent(organizationId)}`),
  save: (organizationId: string, change: DealStageChange) => send<DealStageSettings>('PUT', `/${encodeURIComponent(organizationId)}`, change),
}
