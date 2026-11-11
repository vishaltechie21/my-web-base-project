import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type {
  QuotationWithItems,
  CreateQuotationInput,
  UpdateQuotationInput
} from '@crm/deals/quotation.types'

async function readError(res: Response, body: { error?: string }): Promise<string> {
  return body.error || res.statusText || 'Request failed'
}

export class QuotationService {
  static async createQuotation(input: CreateQuotationInput): Promise<QuotationWithItems> {
    const res = await fetch(`${API_BASE_URL}/api/quotations`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(input)
    })
    const body = (await res.json()) as { success?: boolean; quotation?: QuotationWithItems; error?: string }
    if (!res.ok || !body.success || !body.quotation) {
      throw new Error(await readError(res, body))
    }
    return body.quotation
  }

  static async getQuotation(id: string): Promise<QuotationWithItems | null> {
    const res = await fetch(`${API_BASE_URL}/api/quotations/${encodeURIComponent(id)}`, {
      headers: getAuthHeaders()
    })
    const body = (await res.json()) as { success?: boolean; quotation?: QuotationWithItems; error?: string }
    if (res.status === 404) return null
    if (!res.ok || !body.success) {
      throw new Error(await readError(res, body))
    }
    return body.quotation ?? null
  }

  static async getLeadQuotations(leadId: string): Promise<QuotationWithItems[]> {
    const res = await fetch(
      `${API_BASE_URL}/api/quotations/lead/${encodeURIComponent(leadId)}`,
      { headers: getAuthHeaders() }
    )
    const body = (await res.json()) as { success?: boolean; quotations?: QuotationWithItems[]; error?: string }
    if (!res.ok || !body.success) {
      throw new Error(await readError(res, body))
    }
    return body.quotations || []
  }

  static async getLatestQuotation(leadId: string): Promise<QuotationWithItems | null> {
    const quotations = await this.getLeadQuotations(leadId)
    return quotations.length > 0 ? quotations[0] : null
  }

  static async updateQuotation(id: string, input: UpdateQuotationInput): Promise<QuotationWithItems> {
    const res = await fetch(`${API_BASE_URL}/api/quotations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(input)
    })
    const body = (await res.json()) as { success?: boolean; quotation?: QuotationWithItems; error?: string }
    if (!res.ok || !body.success || !body.quotation) {
      throw new Error(await readError(res, body))
    }
    return body.quotation
  }

  static async removeQuotationItem(quotationId: string, plotId: string): Promise<QuotationWithItems> {
    const res = await fetch(
      `${API_BASE_URL}/api/quotations/${encodeURIComponent(quotationId)}/items/plot/${encodeURIComponent(plotId)}`,
      { method: 'DELETE', headers: getAuthHeaders() }
    )
    const body = (await res.json()) as { success?: boolean; quotation?: QuotationWithItems; error?: string }
    if (!res.ok || !body.success || !body.quotation) {
      throw new Error(await readError(res, body))
    }
    return body.quotation
  }

  static async removeQuotationItemsByPlotIds(
    quotationId: string,
    plotIds: string[]
  ): Promise<QuotationWithItems> {
    const res = await fetch(
      `${API_BASE_URL}/api/quotations/${encodeURIComponent(quotationId)}/items/remove-by-plots`,
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ plotIds })
      }
    )
    const body = (await res.json()) as { success?: boolean; quotation?: QuotationWithItems; error?: string }
    if (!res.ok || !body.success || !body.quotation) {
      throw new Error(await readError(res, body))
    }
    return body.quotation
  }

  static async checkExpiry(leadId: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/quotations/check-expiry/${encodeURIComponent(leadId)}`, {
      method: 'POST',
      headers: getAuthHeaders()
    })
    const body = (await res.json()) as { success?: boolean; processed?: boolean; error?: string }
    if (!res.ok || !body.success) {
      throw new Error(await readError(res, body))
    }
    return !!body.processed
  }

  static async checkAllExpiry(): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/quotations/check-all-expiry`, {
      method: 'POST',
      headers: getAuthHeaders()
    })
    const body = (await res.json()) as { success?: boolean; error?: string }
    if (!res.ok || !body.success) {
      throw new Error(await readError(res, body))
    }
  }
}
