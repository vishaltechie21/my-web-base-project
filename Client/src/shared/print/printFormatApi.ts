import { queryOptions } from '@tanstack/react-query'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { queryClient } from '@core/http/queryClient'
import {
  resolvePrintFormat,
  type OrganizationPrintFormats,
  type PrintDocumentKey,
  type PrintFormat,
  type PrintOverrides,
} from './printFormat'

const BASE = `${API_BASE_URL}/api/print-formats`

async function request(path: string, init: RequestInit = {}): Promise<OrganizationPrintFormats> {
  const response = await fetch(`${BASE}${path}`, { ...init, headers: getAuthHeaders() })
  const body = (await response.json().catch(() => ({}))) as {
    success?: boolean
    error?: string
    data?: OrganizationPrintFormats
  }
  if (!response.ok || !body.success || !body.data) {
    throw new Error(body.error || 'Could not load the print format')
  }
  return body.data
}

const forOrganization = (organizationId: string) =>
  `?organization_id=${encodeURIComponent(organizationId)}`

export const savePrintFormat = (
  organizationId: string,
  key: PrintDocumentKey,
  settings: PrintOverrides
) =>
  request(`/${key}${forOrganization(organizationId)}`, {
    method: 'PUT',
    body: JSON.stringify({ settings }),
  })

export const resetPrintFormat = (organizationId: string, key: PrintDocumentKey) =>
  request(`/${key}${forOrganization(organizationId)}`, { method: 'DELETE' })

/**
 * One organization's formats, fetched once and shared by every document.
 * Only administrators choose the organization; the server ignores it otherwise.
 */
export function printFormatsQuery(organizationId: string) {
  return queryOptions({
    queryKey: ['print-formats', organizationId],
    queryFn: () => request(organizationId ? forOrganization(organizationId) : ''),
    staleTime: 5 * 60 * 1000,
  })
}

/** The organization an administrator is working in; everyone else has just their own. */
export function currentPrintOrganizationId(): string {
  return localStorage.getItem('hrms_selected_organization_id') ?? ''
}

/** For documents drawn outside React, such as PDFs. Never fails: a PDF is still wanted. */
export async function getPrintFormat(key: PrintDocumentKey): Promise<PrintFormat> {
  const data = await queryClient
    .fetchQuery(printFormatsQuery(currentPrintOrganizationId()))
    .catch(() => undefined)
  return resolvePrintFormat(key, data)
}
