import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type {
  CreateAddonModuleInput,
  CreatePlanTemplateInput,
  CreateSubscriptionInput,
  CreateSubscriptionRequestInput,
  OrgSubscription,
  OrgSubscriptionRequest,
  ProcessSubscriptionRequestInput,
  SubscriptionAddonModule,
  SubscriptionDetailsResponse,
  SubscriptionPlanTemplate,
  SubscriptionRequestStatus,
  SubscriptionStatus,
  SubscriptionType,
  UpdateAddonModuleInput,
  UpdatePlanTemplateInput,
  UpdateSubscriptionInput,
} from '@shared/types/subscription'
import type { CRMFeature } from '@shared/types/user'

type ApiEnvelope<T> = {
  success: boolean
  data?: T
  total?: number
  error?: string
  message?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function parseJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) {
    return null
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

function envelopeError(json: unknown): string | null {
  if (!isRecord(json)) {
    return null
  }
  const error = json.error
  const message = json.message
  if (typeof error === 'string' && error.length > 0) {
    return error
  }
  if (typeof message === 'string' && message.length > 0) {
    return message
  }
  return null
}

function buildHeaders(headers?: HeadersInit): Headers {
  const mergedHeaders = new Headers(getAuthHeaders())
  if (headers) {
    new Headers(headers).forEach((value, key) => mergedHeaders.set(key, value))
  }
  return mergedHeaders
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: buildHeaders(init?.headers),
  })
  const json = await parseJson(response)

  if (!response.ok) {
    throw new Error(envelopeError(json) ?? `Request failed with status ${response.status}`)
  }

  if (isRecord(json) && json.success === true && 'data' in json) {
    return json.data as T
  }

  return json as T
}

async function requestEnvelope<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: buildHeaders(init?.headers),
  })
  const json = await parseJson(response)

  if (!response.ok) {
    throw new Error(envelopeError(json) ?? `Request failed with status ${response.status}`)
  }

  if (!isRecord(json)) {
    throw new Error('Invalid server response')
  }

  return json as ApiEnvelope<T>
}

function body(data: unknown): RequestInit {
  return {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }
}

let cachedMySubscription: { data: SubscriptionDetailsResponse; timestamp: number } | null = null
let inFlightMySubscriptionPromise: Promise<SubscriptionDetailsResponse> | null = null
const MY_SUB_TTL_MS = 60000

export class SubscriptionService {
  static async getPlanTemplates(includeInactive = false): Promise<SubscriptionPlanTemplate[]> {
    const query = includeInactive ? '?includeInactive=true' : ''
    return request<SubscriptionPlanTemplate[]>(`/api/subscriptions/plans${query}`)
  }

  static async createPlanTemplate(data: CreatePlanTemplateInput): Promise<SubscriptionPlanTemplate> {
    return request<SubscriptionPlanTemplate>('/api/subscriptions/plans', {
      method: 'POST',
      ...body(data),
    })
  }

  static async updatePlanTemplate(id: string, data: UpdatePlanTemplateInput): Promise<SubscriptionPlanTemplate> {
    return request<SubscriptionPlanTemplate>(`/api/subscriptions/plans/${encodeURIComponent(id)}`, {
      method: 'PUT',
      ...body(data),
    })
  }

  static async deletePlanTemplate(id: string): Promise<void> {
    await requestEnvelope<void>(`/api/subscriptions/plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  }

  static async getAddonModules(includeInactive = false): Promise<SubscriptionAddonModule[]> {
    const query = includeInactive ? '?includeInactive=true' : ''
    return request<SubscriptionAddonModule[]>(`/api/subscriptions/addons${query}`)
  }

  static async createAddonModule(data: CreateAddonModuleInput): Promise<SubscriptionAddonModule> {
    return request<SubscriptionAddonModule>('/api/subscriptions/addons', {
      method: 'POST',
      ...body(data),
    })
  }

  static async updateAddonModule(id: string, data: UpdateAddonModuleInput): Promise<SubscriptionAddonModule> {
    return request<SubscriptionAddonModule>(`/api/subscriptions/addons/${encodeURIComponent(id)}`, {
      method: 'PUT',
      ...body(data),
    })
  }

  static async getAllSubscriptions(filters: {
    status?: SubscriptionStatus | 'all'
    subscription_type?: SubscriptionType | 'all'
    search?: string
    page?: number
    page_size?: number
  } = {}): Promise<{ data: OrgSubscription[]; total: number }> {
    const params = new URLSearchParams()
    if (filters.status && filters.status !== 'all') params.set('status', filters.status)
    if (filters.subscription_type && filters.subscription_type !== 'all') params.set('subscription_type', filters.subscription_type)
    if (filters.search) params.set('search', filters.search)
    if (filters.page) params.set('page', String(filters.page))
    if (filters.page_size) params.set('page_size', String(filters.page_size))
    const query = params.toString() ? `?${params.toString()}` : ''
    const envelope = await requestEnvelope<OrgSubscription[]>(`/api/subscriptions/organizations${query}`)
    return {
      data: envelope.data ?? [],
      total: envelope.total ?? envelope.data?.length ?? 0,
    }
  }

  static async getOrgSubscription(orgId: string): Promise<SubscriptionDetailsResponse> {
    return request<SubscriptionDetailsResponse>(`/api/subscriptions/organizations/${encodeURIComponent(orgId)}`)
  }

  static async createSubscription(orgId: string, data: CreateSubscriptionInput): Promise<OrgSubscription> {
    return request<OrgSubscription>(`/api/subscriptions/organizations/${encodeURIComponent(orgId)}`, {
      method: 'POST',
      ...body(data),
    })
  }

  static async updateSubscription(orgId: string, data: UpdateSubscriptionInput): Promise<OrgSubscription> {
    return request<OrgSubscription>(`/api/subscriptions/organizations/${encodeURIComponent(orgId)}`, {
      method: 'PUT',
      ...body(data),
    })
  }

  static async addAddon(orgId: string, moduleKeys: CRMFeature[]): Promise<OrgSubscription> {
    return request<OrgSubscription>(`/api/subscriptions/organizations/${encodeURIComponent(orgId)}/addons`, {
      method: 'POST',
      ...body({ module_keys: moduleKeys }),
    })
  }

  static async removeAddon(orgId: string, moduleKeys: CRMFeature[]): Promise<OrgSubscription> {
    return request<OrgSubscription>(`/api/subscriptions/organizations/${encodeURIComponent(orgId)}/addons`, {
      method: 'DELETE',
      ...body({ module_keys: moduleKeys }),
    })
  }

  static async freezeOrg(orgId: string, notes?: string | null): Promise<void> {
    await requestEnvelope<void>(`/api/subscriptions/organizations/${encodeURIComponent(orgId)}/freeze`, {
      method: 'POST',
      ...body({ notes: notes ?? null }),
    })
  }

  static async reactivateOrg(orgId: string, notes?: string | null): Promise<OrgSubscription> {
    return request<OrgSubscription>(`/api/subscriptions/organizations/${encodeURIComponent(orgId)}/reactivate`, {
      method: 'POST',
      ...body({ notes: notes ?? null }),
    })
  }

  static async getRequests(filters: { status?: SubscriptionRequestStatus | 'all' } = {}): Promise<OrgSubscriptionRequest[]> {
    const params = new URLSearchParams()
    if (filters.status && filters.status !== 'all') params.set('status', filters.status)
    const query = params.toString() ? `?${params.toString()}` : ''
    return request<OrgSubscriptionRequest[]>(`/api/subscriptions/requests${query}`)
  }

  static async processRequest(id: string, decision: ProcessSubscriptionRequestInput): Promise<OrgSubscriptionRequest> {
    return request<OrgSubscriptionRequest>(`/api/subscriptions/requests/${encodeURIComponent(id)}`, {
      method: 'PUT',
      ...body(decision),
    })
  }

  static async getMySubscription(forceFresh = false): Promise<SubscriptionDetailsResponse> {
    if (!forceFresh && cachedMySubscription && Date.now() - cachedMySubscription.timestamp < MY_SUB_TTL_MS) {
      return cachedMySubscription.data
    }
    if (inFlightMySubscriptionPromise) {
      return inFlightMySubscriptionPromise
    }
    inFlightMySubscriptionPromise = (async () => {
      try {
        const res = await request<SubscriptionDetailsResponse>('/api/subscriptions/my-subscription')
        cachedMySubscription = { data: res, timestamp: Date.now() }
        return res
      } finally {
        inFlightMySubscriptionPromise = null
      }
    })()
    return inFlightMySubscriptionPromise
  }

  static async getMyRequests(): Promise<OrgSubscriptionRequest[]> {
    return request<OrgSubscriptionRequest[]>('/api/subscriptions/my-requests')
  }

  static async createRequest(data: CreateSubscriptionRequestInput): Promise<OrgSubscriptionRequest> {
    return request<OrgSubscriptionRequest>('/api/subscriptions/my-requests', {
      method: 'POST',
      ...body(data),
    })
  }
}

