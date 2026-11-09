import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  SaleWithItems,
  CreateSaleInput,
  UpdateSaleInput
} from '@crm/deals/sale.types'

async function readError(res: Response, body: { error?: string }): Promise<string> {
  return body.error || res.statusText || 'Request failed'
}

export class SaleService {
  /**
   * @param _profile retained for call-site compatibility; sale is authorized via JWT on the server.
   */
  static async createSale(input: CreateSaleInput, _profile: CrmUserProfile): Promise<SaleWithItems> {
    const res = await fetch(`${API_BASE_URL}/api/crm-sales`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(input)
    })
    const body = (await res.json()) as { success?: boolean; sale?: SaleWithItems; error?: string }
    if (!res.ok || !body.success || !body.sale) {
      throw new Error(await readError(res, body))
    }
    return body.sale
  }

  static async getSale(id: string): Promise<SaleWithItems | null> {
    const res = await fetch(`${API_BASE_URL}/api/crm-sales/${encodeURIComponent(id)}`, {
      headers: getAuthHeaders()
    })
    const body = (await res.json()) as { success?: boolean; sale?: SaleWithItems; error?: string }
    if (res.status === 404) return null
    if (!res.ok || !body.success) {
      throw new Error(await readError(res, body))
    }
    return body.sale ?? null
  }

  static async getLeadSale(leadId: string): Promise<SaleWithItems | null> {
    const res = await fetch(
      `${API_BASE_URL}/api/crm-sales/lead/${encodeURIComponent(leadId)}`,
      { headers: getAuthHeaders() }
    )
    const body = (await res.json()) as { success?: boolean; sale?: SaleWithItems | null; error?: string }
    if (!res.ok || !body.success) {
      throw new Error(await readError(res, body))
    }
    return body.sale ?? null
  }

  static async updateSale(id: string, input: UpdateSaleInput): Promise<SaleWithItems> {
    const res = await fetch(`${API_BASE_URL}/api/crm-sales/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(input)
    })
    const body = (await res.json()) as { success?: boolean; sale?: SaleWithItems; error?: string }
    if (!res.ok || !body.success || !body.sale) {
      throw new Error(await readError(res, body))
    }
    return body.sale
  }
}
