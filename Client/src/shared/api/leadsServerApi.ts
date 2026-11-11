import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

async function readError(res: Response, body: { error?: string }): Promise<string> {
  return body.error || res.statusText || 'Request failed'
}

export async function fetchLeadsPageList(agentId?: string | null): Promise<{
  leads: unknown[]
  organizations: { id: string; name: string }[]
}> {
  const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : ''
  const res = await fetch(`${API_BASE_URL}/api/leads/page-list${qs}`, { headers: getAuthHeaders() })
  const body = (await res.json()) as { success?: boolean; error?: string; leads?: unknown[]; organizations?: { id: string; name: string }[] }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return { leads: body.leads || [], organizations: body.organizations || [] }
}

export async function fetchLeadsTotalCount(agentId?: string | null): Promise<number> {
  const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : ''
  const res = await fetch(`${API_BASE_URL}/api/leads/metrics/total-count${qs}`, { headers: getAuthHeaders() })
  const body = (await res.json()) as { success?: boolean; count?: number; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.count ?? 0
}

export async function fetchLeadsStatusCounts(agentId?: string | null): Promise<{
  notContacted: number
  contacted: number
  other: number
}> {
  const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : ''
  const res = await fetch(`${API_BASE_URL}/api/leads/metrics/status-counts${qs}`, { headers: getAuthHeaders() })
  const body = (await res.json()) as {
    success?: boolean
    notContacted?: number
    contacted?: number
    other?: number
    error?: string
  }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return {
    notContacted: body.notContacted ?? 0,
    contacted: body.contacted ?? 0,
    other: body.other ?? 0
  }
}

export async function fetchLeadsFilteredCount(params: {
  agentId?: string | null
  statusFilter: string
  organizationFilter: string
  leadSourceFilter: string
}): Promise<number> {
  const qs = new URLSearchParams()
  if (params.agentId) qs.set('agentId', params.agentId)
  qs.set('statusFilter', params.statusFilter)
  qs.set('organizationFilter', params.organizationFilter)
  qs.set('leadSourceFilter', params.leadSourceFilter)
  const res = await fetch(`${API_BASE_URL}/api/leads/metrics/filtered-count?${qs}`, { headers: getAuthHeaders() })
  const body = (await res.json()) as { success?: boolean; count?: number; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.count ?? 0
}

export async function fetchAssignableUsersForLeads(
  forOrganizationId?: string | null,
  allOrgUsers?: boolean
): Promise<
  { id: string; name: string; email: string; role: string; organization_id: string | null; phone?: string | null }[]
> {
  const params = new URLSearchParams()
  if (forOrganizationId != null && forOrganizationId !== '') {
    params.append('forOrganizationId', forOrganizationId)
  }
  if (allOrgUsers) {
    params.append('allOrgUsers', 'true')
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  const res = await fetch(`${API_BASE_URL}/api/leads/assignable-users${qs}`, { headers: getAuthHeaders() })
  const body = (await res.json()) as {
    success?: boolean
    users?: { id: string; name: string; email: string; role: string; organization_id: string | null; phone?: string | null }[]
    error?: string
  }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.users || []
}

export async function fetchAgentForLeadsView(agentId: string): Promise<{
  id: string
  name: string
  email: string
  role: string
} | null> {
  const res = await fetch(
    `${API_BASE_URL}/api/leads/context/agent?agentId=${encodeURIComponent(agentId)}`,
    { headers: getAuthHeaders() }
  )
  const body = (await res.json()) as {
    success?: boolean
    agent?: { id: string; name: string; email: string; role: string }
    error?: string
  }
  if (res.status === 404) return null
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.agent || null
}

export async function fetchManagerAgentIds(): Promise<string[]> {
  const res = await fetch(`${API_BASE_URL}/api/leads/context/manager-agent-ids`, { headers: getAuthHeaders() })
  const body = (await res.json()) as { success?: boolean; agentIds?: string[]; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.agentIds || []
}

export async function fetchUserForAssignment(userId: string): Promise<{
  id: string
  name: string
  email: string
  role: string
  organization_id: string | null
  phone?: string | null
  profile_type?: string | null
  agent_type?: string | null
  preferences?: Record<string, unknown> | null
}> {
  const res = await fetch(
    `${API_BASE_URL}/api/leads/context/user-for-assignment?userId=${encodeURIComponent(userId)}`,
    { headers: getAuthHeaders() }
  )
  const body = (await res.json()) as {
    success?: boolean
    user?: { id: string; name: string; email: string; role: string; organization_id: string | null; phone?: string | null }
    error?: string
  }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  if (!body.user) throw new Error('User not found')
  return body.user
}

export async function checkDuplicatePhonesApi(
  organizationId: string,
  phones: string[]
): Promise<Map<string, unknown>> {
  const res = await fetch(`${API_BASE_URL}/api/leads/check-duplicate-phones`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ organizationId, phones })
  })
  const body = (await res.json()) as { success?: boolean; duplicates?: Record<string, unknown>; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return new Map(Object.entries(body.duplicates || {}))
}

export async function bulkAssignLeadsApi(leadIds: string[], assigneeId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/leads/bulk-assign`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ leadIds, assigneeId })
  })
  const body = (await res.json()) as { success?: boolean; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
}

export async function bulkDeleteLeadsApi(leadIds: string[]): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/leads/bulk-delete`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ leadIds })
  })
  const body = (await res.json()) as { success?: boolean; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
}

export async function importAssignRuleApi(
  organizationId: string,
  leadIds: string[],
  ruleId: string
): Promise<{ assignedCount: number; assignedLeadIds: string[] }> {
  const res = await fetch(`${API_BASE_URL}/api/leads/import/assign-rule`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ organizationId, leadIds, ruleId })
  })
  const body = (await res.json()) as {
    success?: boolean
    assignedCount?: number
    assignedLeadIds?: string[]
    error?: string
  }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return {
    assignedCount: body.assignedCount ?? 0,
    assignedLeadIds: body.assignedLeadIds ?? []
  }
}

export async function fetchLeadByIdApi(leadId: string): Promise<{
  lead: Record<string, unknown>
  assignedUser: Record<string, unknown> | null
}> {
  const res = await fetch(`${API_BASE_URL}/api/leads/${encodeURIComponent(leadId)}`, { headers: getAuthHeaders() })
  const body = (await res.json()) as {
    success?: boolean
    lead?: Record<string, unknown>
    assignedUser?: Record<string, unknown> | null
    error?: string
  }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  if (!body.lead) throw new Error('Lead not found')
  return { lead: body.lead, assignedUser: body.assignedUser ?? null }
}

export async function updateLeadApi(leadId: string, patch: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${API_BASE_URL}/api/leads/${encodeURIComponent(leadId)}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(patch)
  })
  const body = (await res.json()) as { success?: boolean; lead?: Record<string, unknown>; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  if (!body.lead) throw new Error('Update failed')
  return body.lead
}

export async function deleteLeadApi(leadId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/leads/${encodeURIComponent(leadId)}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  })
  const body = (await res.json()) as { success?: boolean; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
}

export async function fetchLeadPlotsApi(leadId: string): Promise<unknown[]> {
  const res = await fetch(`${API_BASE_URL}/api/leads/${encodeURIComponent(leadId)}/plots`, {
    headers: getAuthHeaders()
  })
  const body = (await res.json()) as { success?: boolean; plots?: unknown[]; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.plots || []
}

export async function assignLeadToRuleApi(
  lead: Record<string, unknown>,
  organizationId: string,
  ruleId?: string | null
): Promise<string | null> {
  const res = await fetch(`${API_BASE_URL}/api/leads/assignment/assign-to-rule`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ lead, organizationId, ruleId: ruleId || undefined })
  })
  const body = (await res.json()) as { success?: boolean; assignedAgentId?: string | null; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return body.assignedAgentId ?? null
}

export async function hasAssignmentRulesApi(organizationId: string): Promise<boolean> {
  const res = await fetch(
    `${API_BASE_URL}/api/leads/assignment/has-rules?organizationId=${encodeURIComponent(organizationId)}`,
    { headers: getAuthHeaders() }
  )
  const body = (await res.json()) as { success?: boolean; has?: boolean; error?: string }
  if (!res.ok || !body.success) throw new Error(await readError(res, body))
  return Boolean(body.has)
}
