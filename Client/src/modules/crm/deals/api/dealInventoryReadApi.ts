import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

async function readError(res: Response, body: { error?: string }): Promise<string> {
  return body.error || res.statusText || 'Request failed'
}

export async function fetchPlotsByIdsForDeal(ids: string[]): Promise<
  { id: string; status: string; hold_by: unknown; plot_number: string; project_id: string; block_id: string | null }[]
> {
  const res = await fetch(`${API_BASE_URL}/api/deal-inventory/plots/by-ids`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ ids })
  })
  const body = (await res.json()) as { success?: boolean; plots?: unknown[]; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return (body.plots || []) as {
    id: string
    status: string
    hold_by: unknown
    plot_number: string
    project_id: string
    block_id: string | null
  }[]
}

export async function fetchMyAssignedLeadPlotIds(): Promise<string[]> {
  const res = await fetch(`${API_BASE_URL}/api/deal-inventory/leads/my-plot-ids`, {
    headers: getAuthHeaders()
  })
  const body = (await res.json()) as { success?: boolean; plotIds?: string[]; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.plotIds || []
}

export async function fetchLeadsLinkedToPlot(plotId: string, excludeLeadId: string): Promise<
  { id: string; full_name: string | null; deal_stage: string | null }[]
> {
  const qs = new URLSearchParams({ plotId, excludeLeadId })
  const res = await fetch(`${API_BASE_URL}/api/deal-inventory/leads/linked-to-plot?${qs}`, {
    headers: getAuthHeaders()
  })
  const body = (await res.json()) as {
    success?: boolean
    leads?: { id: string; full_name: string | null; deal_stage: string | null }[]
    error?: string
  }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.leads || []
}

export async function fetchProjectNameForDeal(projectId: string): Promise<string | null> {
  const res = await fetch(
    `${API_BASE_URL}/api/deal-inventory/project/${encodeURIComponent(projectId)}/name`,
    { headers: getAuthHeaders() }
  )
  const body = (await res.json()) as { success?: boolean; name?: string | null; error?: string }
  if (!res.ok || !body.success) return null
  return body.name ?? null
}

export async function fetchBlockNameForDeal(blockId: string): Promise<string | null> {
  const res = await fetch(
    `${API_BASE_URL}/api/deal-inventory/block/${encodeURIComponent(blockId)}/name`,
    { headers: getAuthHeaders() }
  )
  const body = (await res.json()) as { success?: boolean; name?: string | null; error?: string }
  if (!res.ok || !body.success) return null
  return body.name ?? null
}

export type PendingReleaseInfo = { id: string; plot_number: string; reason: string; requestedBy: string }

export async function fetchPendingReleaseRequestsForPlots(
  plotIds: string[]
): Promise<Map<string, PendingReleaseInfo>> {
  const map = new Map<string, PendingReleaseInfo>()
  if (!plotIds.length) return map

  const res = await fetch(`${API_BASE_URL}/api/deal-inventory/release-requests/pending`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ plotIds })
  })
  const body = (await res.json()) as {
    success?: boolean
    pending?: { plotId: string; id: string; plot_number: string; reason: string; requestedBy: string }[]
    error?: string
  }
  if (!res.ok || !body.success) {
    console.error(await readError(res, body))
    return map
  }
  for (const e of body.pending || []) {
    map.set(e.plotId, {
      id: e.id,
      plot_number: e.plot_number,
      reason: e.reason,
      requestedBy: e.requestedBy
    })
  }
  return map
}
