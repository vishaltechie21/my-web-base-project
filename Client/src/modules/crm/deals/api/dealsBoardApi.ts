import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

async function readError(res: Response, body: { error?: string }): Promise<string> {
  return body.error || res.statusText || 'Request failed'
}

export type DealsViewType = 'all' | 'won' | 'lost' | 'reopen'

export async function fetchDealsBoardRows(params: {
  viewType: DealsViewType
  stageFilter: string
  stageFilterValue: string | null
}): Promise<unknown[]> {
  const qs = new URLSearchParams()
  qs.set('viewType', params.viewType)
  qs.set('stageFilter', params.stageFilter)
  if (params.stageFilterValue) {
    qs.set('stageFilterValue', params.stageFilterValue)
  }
  const res = await fetch(`${API_BASE_URL}/api/deals?${qs}`, { headers: getAuthHeaders() })
  const body = (await res.json()) as { success?: boolean; rows?: unknown[]; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.rows || []
}

export interface DealsStageCounts {
  totalDealsCount: number
  otherDealsCount: number
  /** Every open stage of the company, by its key. */
  stageCounts: Record<string, number>
}

export async function fetchDealsStageCounts(): Promise<DealsStageCounts> {
  const res = await fetch(`${API_BASE_URL}/api/deals/stage-counts`, { headers: getAuthHeaders() })
  const body = (await res.json()) as Partial<DealsStageCounts> & { success?: boolean; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return { totalDealsCount: body.totalDealsCount ?? 0, otherDealsCount: body.otherDealsCount ?? 0, stageCounts: body.stageCounts ?? {} }
}

export async function bulkDeleteDeals(ids: string[]): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/deals/bulk-delete`, {
    method: 'POST',
    headers: {
      ...getAuthHeaders(),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ ids })
  })
  const body = (await res.json()) as { success?: boolean; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
}
