import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { fetchWithRetry } from '@core/http/fetchWithRetry';
import type {
  HrmsAsset,
  HrmsAssetActivity,
  HrmsAssetAssignment,
  HrmsAssetDashboard,
  HrmsAssetPaged,
} from '../types';

const BASE = `${API_BASE_URL}/api/hrms/assets`;
const ESS_BASE = `${API_BASE_URL}/api/ess/assets`;

function qs(params?: Record<string, string | number | undefined | null>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.append(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function req<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetchWithRetry(url, {
    ...init,
    headers: { ...getAuthHeaders(), ...(init.headers || {}) },
  });
  let payload: { success?: boolean; data?: T; error?: string } | null = null;
  try {
    payload = (await res.json()) as { success?: boolean; data?: T; error?: string };
  } catch {
    payload = null;
  }
  if (!res.ok || !payload?.success) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload.data as T;
}

export const hrmsAssetApi = {
  dashboard: (organizationId?: string | null) =>
    req<HrmsAssetDashboard>(`${BASE}/dashboard${qs({ organizationId })}`),

  listAssets: (params?: Record<string, string | number | undefined | null>) =>
    req<HrmsAssetPaged<HrmsAsset>>(`${BASE}${qs(params)}`),
  getAsset: (id: string, organizationId?: string | null) =>
    req<HrmsAsset>(`${BASE}/${id}${qs({ organizationId })}`),
  createAsset: (body: Partial<HrmsAsset>, organizationId?: string | null) =>
    req<HrmsAsset>(`${BASE}${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify(body) }),
  updateAsset: (id: string, body: Partial<HrmsAsset>, organizationId?: string | null) =>
    req<HrmsAsset>(`${BASE}/${id}${qs({ organizationId })}`, { method: 'PUT', body: JSON.stringify(body) }),
  retireAsset: (id: string, reason?: string, organizationId?: string | null) =>
    req<HrmsAsset>(`${BASE}/${id}${qs({ organizationId })}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),
  bulkImport: (items: Array<Record<string, unknown>>, organizationId?: string | null) =>
    req<{ imported: number; failed: number; errors: Array<{ row: number; error: string }> }>(
      `${BASE}/import${qs({ organizationId })}`,
      { method: 'POST', body: JSON.stringify({ items }) },
    ),

  listAssignments: (params?: Record<string, string | number | undefined | null>) =>
    req<HrmsAssetPaged<HrmsAssetAssignment>>(`${BASE}/assignments${qs(params)}`),
  assignAsset: (id: string, body: Record<string, unknown>, organizationId?: string | null) =>
    req<HrmsAssetAssignment>(`${BASE}/${id}/assign${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify(body) }),
  returnAsset: (id: string, body: Record<string, unknown>, organizationId?: string | null) =>
    req<HrmsAssetAssignment>(`${BASE}/${id}/return${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify(body) }),
  updateRecovery: (assignmentId: string, body: Record<string, unknown>, organizationId?: string | null) =>
    req<HrmsAssetAssignment>(`${BASE}/assignments/${assignmentId}/recovery${qs({ organizationId })}`, { method: 'PATCH', body: JSON.stringify(body) }),

  listRequests: (params?: Record<string, string | number | undefined | null>) =>
    req<HrmsAssetPaged<HrmsAssetActivity>>(`${BASE}/requests${qs(params)}`),
  approveRequest: (id: string, notes?: string, organizationId?: string | null) =>
    req<HrmsAssetActivity>(`${BASE}/requests/${id}/approve${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify({ notes }) }),
  rejectRequest: (id: string, notes?: string, organizationId?: string | null) =>
    req<HrmsAssetActivity>(`${BASE}/requests/${id}/reject${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify({ notes }) }),
  fulfillRequest: (id: string, asset_id: string, notes?: string, organizationId?: string | null) =>
    req<HrmsAssetActivity>(`${BASE}/requests/${id}/fulfill${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify({ asset_id, notes }) }),

  listMaintenance: (params?: Record<string, string | number | undefined | null>) =>
    req<HrmsAssetPaged<HrmsAssetActivity>>(`${BASE}/maintenance${qs(params)}`),
  createMaintenance: (assetId: string, body: Record<string, unknown>, organizationId?: string | null) =>
    req<HrmsAssetActivity>(`${BASE}/${assetId}/maintenance${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify(body) }),
  updateMaintenance: (maintId: string, body: Record<string, unknown>, organizationId?: string | null) =>
    req<HrmsAssetActivity>(`${BASE}/maintenance/${maintId}${qs({ organizationId })}`, { method: 'PUT', body: JSON.stringify(body) }),

  listAudits: (params?: Record<string, string | number | undefined | null>) =>
    req<HrmsAssetPaged<HrmsAssetActivity>>(`${BASE}/audits${qs(params)}`),
  createAudit: (body: Record<string, unknown>, organizationId?: string | null) =>
    req<HrmsAssetActivity>(`${BASE}/audits${qs({ organizationId })}`, { method: 'POST', body: JSON.stringify(body) }),
  updateAudit: (auditId: string, body: Record<string, unknown>, organizationId?: string | null) =>
    req<HrmsAssetActivity>(`${BASE}/audits/${auditId}${qs({ organizationId })}`, { method: 'PATCH', body: JSON.stringify(body) }),

  report: (type: string, organizationId?: string | null) =>
    req<Array<Record<string, unknown>>>(`${BASE}/reports/${type}${qs({ organizationId })}`),

  // ESS
  getMyAssets: () => req<{ assignments: HrmsAssetAssignment[]; aup_text: string }>(`${ESS_BASE}/my`),
  acknowledge: (assignmentId: string, body: { disputed?: boolean; note?: string }) =>
    req<HrmsAssetAssignment>(`${ESS_BASE}/my/${assignmentId}/acknowledge`, { method: 'POST', body: JSON.stringify(body) }),
  getMyRequests: () => req<HrmsAssetActivity[]>(`${ESS_BASE}/requests`),
  createMyRequest: (body: Record<string, unknown>) =>
    req<HrmsAssetActivity>(`${ESS_BASE}/requests`, { method: 'POST', body: JSON.stringify(body) }),
};

export const ASSET_STATUS_META: Record<string, { label: string; tone: 'teal' | 'blue' | 'amber' | 'rose' | 'purple' | 'neutral' }> = {
  available: { label: 'Available', tone: 'teal' },
  pending_acknowledgement: { label: 'Pending Ack', tone: 'amber' },
  assigned: { label: 'Assigned', tone: 'blue' },
  in_maintenance: { label: 'In Maintenance', tone: 'purple' },
  reserved: { label: 'Reserved', tone: 'blue' },
  lost: { label: 'Lost', tone: 'rose' },
  retired: { label: 'Retired', tone: 'neutral' },
  disposed: { label: 'Disposed', tone: 'neutral' },
};

export const ASSET_CONDITIONS = ['new', 'good', 'fair', 'poor', 'damaged'] as const;
export const ASSET_KINDS = ['hardware', 'software', 'accessory', 'vehicle', 'furniture', 'access_card', 'other'] as const;
