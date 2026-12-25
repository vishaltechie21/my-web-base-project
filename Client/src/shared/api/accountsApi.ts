import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { fetchWithRetry } from '@core/http/fetchWithRetry';
import type {
  AccCostCenter,
  AccCrmCancellationRow,
  AccCrmProjectRow,
  AccCrmQuotationRow,
  AccCrmReraEscrowSummary,
  AccCrmVoucherRow,
  AccDashboardSummary,
  AccHmsCashCounterSummary,
  AccHmsDoctorPayoutRow,
  AccHmsInvoiceRow,
  AccHmsPharmacyMovementRow,
  AccHmsTpaClaimRow,
  AccHrmsAdjustmentRow,
  AccHrmsLoansResponse,
  AccHrmsPayrollRunRow,
  AccHrmsStatutoryDue,
  AccIntegrationEvent,
  AccLedger,
  AccPaginatedResult,
  AccTrialBalanceRow,
  AccVoucher,
  AccVoucherLineInput,
  AccVoucherType,
} from '@accounts/types';

const BASE = `${API_BASE_URL}/api/accounts`;

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
}

type QueryParams = Record<string, string | number | boolean | undefined | null>;

function toQueryString(query?: QueryParams): string {
  if (!query) return '';
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetchWithRetry(`${BASE}${path}`, {
    ...init,
    headers: { ...getAuthHeaders(), ...(init.headers || {}) },
  });

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    throw new Error(payload?.error || `Request failed (${response.status} ${response.statusText})`);
  }
  return payload.data as T;
}

export const accountsApi = {
  dashboard: () => request<AccDashboardSummary>('/dashboard/summary'),
  seedCoa: () => request<{ inserted: number; total: number }>('/setup/seed-coa', { method: 'POST' }),

  listLedgers: (query?: QueryParams) =>
    request<AccPaginatedResult<AccLedger>>(`/ledgers${toQueryString(query)}`),
  createLedger: (body: Partial<AccLedger>) =>
    request<AccLedger>('/ledgers', { method: 'POST', body: JSON.stringify(body) }),
  updateLedger: (id: string, body: Partial<AccLedger>) =>
    request<AccLedger>(`/ledgers/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  listCostCenters: (query?: QueryParams) =>
    request<AccCostCenter[]>(`/cost-centers${toQueryString(query)}`),
  createCostCenter: (body: Partial<AccCostCenter>) =>
    request<AccCostCenter>('/cost-centers', { method: 'POST', body: JSON.stringify(body) }),

  listVouchers: (query?: QueryParams) =>
    request<AccPaginatedResult<AccVoucher>>(`/vouchers${toQueryString(query)}`),
  getVoucher: (id: string) => request<AccVoucher>(`/vouchers/${id}`),
  postVoucher: (body: {
    voucher_type: AccVoucherType | string;
    voucher_no?: string;
    voucher_date?: string;
    reference_no?: string;
    narration?: string;
    party_ledger_id?: string | null;
    lines: AccVoucherLineInput[];
  }) => request<AccVoucher>('/vouchers', { method: 'POST', body: JSON.stringify(body) }),
  cancelVoucher: (id: string, reason?: string) =>
    request<{ id: string; status: string }>(`/vouchers/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  trialBalance: (query?: QueryParams) =>
    request<AccTrialBalanceRow[]>(`/reports/trial-balance${toQueryString(query)}`),

  listIntegrationEvents: (query?: QueryParams) =>
    request<AccPaginatedResult<AccIntegrationEvent>>(`/integrations/events${toQueryString(query)}`),
  listPostingRules: () =>
    request<Array<{ id: string; config_key: string; config_value: Record<string, unknown> }>>(
      '/integrations/posting-rules'
    ),

  // Phase 1: HRMS & Payroll Link
  hrmsPayrollRuns: () => request<AccHrmsPayrollRunRow[]>('/hrms/payroll-runs'),
  postHrmsPayrollRun: (runId: string) =>
    request<{ accrual_voucher: AccVoucher; contrib_voucher: AccVoucher | null }>(
      `/hrms/payroll-runs/${runId}/post`,
      { method: 'POST' }
    ),
  hrmsStatutoryDues: () => request<AccHrmsStatutoryDue[]>('/hrms/statutory-dues'),
  remitHrmsStatutoryDue: (body: {
    ledger_id: string;
    bank_ledger_id: string;
    amount: number;
    payment_date?: string;
    challan_ref?: string;
    narration?: string;
  }) =>
    request<AccVoucher>('/hrms/statutory-dues/remit', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  hrmsLoans: () => request<AccHrmsLoansResponse>('/hrms/loans'),
  disburseHrmsLoan: (
    loanId: string,
    body: { bank_ledger_id: string; payment_date?: string; reference_no?: string }
  ) =>
    request<AccVoucher>(`/hrms/loans/${loanId}/disburse`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  hrmsAdjustments: () => request<AccHrmsAdjustmentRow[]>('/hrms/adjustments'),

  // Phase 2: Hospital (HMS) Link
  hmsInvoices: (query?: QueryParams) =>
    request<AccHmsInvoiceRow[]>(`/hospital/invoices${toQueryString(query)}`),
  postHmsInvoice: (invoiceId: string, body?: { is_tpa?: boolean }) =>
    request<AccVoucher>(`/hospital/invoices/${invoiceId}/post`, {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),
  hmsCashCounter: (date?: string) =>
    request<AccHmsCashCounterSummary>(`/hospital/cash-counter${toQueryString({ date })}`),
  postHmsCashDeposit: (body: {
    date: string;
    bank_ledger_id: string;
    amount: number;
    reference_no?: string;
    notes?: string;
  }) =>
    request<AccVoucher>('/hospital/cash-counter/deposit', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  hmsTpaClaims: () => request<AccHmsTpaClaimRow[]>('/hospital/tpa-claims'),
  settleHmsTpaClaim: (
    invoiceId: string,
    body: {
      bank_ledger_id: string;
      received_amount: number;
      tds_amount?: number;
      disallowance_amount?: number;
      settlement_date?: string;
      reference_no?: string;
    }
  ) =>
    request<AccVoucher>(`/hospital/tpa-claims/${invoiceId}/settle`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  hmsDoctorPayouts: () => request<AccHmsDoctorPayoutRow[]>('/hospital/doctor-payouts'),
  payHmsDoctorFee: (
    doctorId: string,
    body: {
      bank_ledger_id: string;
      gross_fee: number;
      apply_tds_194j?: boolean;
      tds_rate?: number;
      payment_date?: string;
      reference_no?: string;
    }
  ) =>
    request<AccVoucher>(`/hospital/doctor-payouts/${doctorId}/pay`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  hmsPharmacyMovements: () => request<AccHmsPharmacyMovementRow[]>('/hospital/pharmacy-movements'),
  postHmsPharmacyMovement: (movementId: string) =>
    request<AccVoucher>(`/hospital/pharmacy-movements/${movementId}/post`, { method: 'POST' }),

  // Phase 3: CRM (Real Estate) Link
  crmProjects: () => request<AccCrmProjectRow[]>('/crm/projects'),
  crmQuotations: () => request<AccCrmQuotationRow[]>('/crm/quotations'),
  postCrmDemand: (body: {
    quotation_id?: string | null;
    customer_name: string;
    project_name?: string;
    base_amount: number;
    gst_rate: number;
    demand_date?: string;
    reference_no?: string;
    narration?: string;
  }) => request<AccVoucher>('/crm/demands/post', { method: 'POST', body: JSON.stringify(body) }),
  postCrmReraReceipt: (body: {
    customer_name: string;
    gross_amount: number;
    is_advance?: boolean;
    apply_tds_194ia?: boolean;
    receipt_date?: string;
    reference_no?: string;
  }) => request<AccVoucher>('/crm/receipts/post', { method: 'POST', body: JSON.stringify(body) }),
  crmReraEscrow: () => request<AccCrmReraEscrowSummary>('/crm/rera-escrow'),
  crmBrokerage: () => request<AccCrmVoucherRow[]>('/crm/brokerage'),
  postCrmBrokerage: (body: {
    partner_name: string;
    base_amount: number;
    gst_rate?: number;
    apply_tds_194h?: boolean;
    bill_date?: string;
    reference_no?: string;
  }) => request<AccVoucher>('/crm/brokerage/post', { method: 'POST', body: JSON.stringify(body) }),
  crmCancellations: () => request<AccCrmCancellationRow[]>('/crm/cancellations'),
  postCrmCancellationRefund: (
    requestId: string,
    body: {
      bank_ledger_id: string;
      advance_amount: number;
      forfeiture_amount?: number;
      refund_date?: string;
      reference_no?: string;
    }
  ) =>
    request<AccVoucher>(`/crm/cancellations/${requestId}/refund`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  crmMarketingSpend: () => request<AccCrmVoucherRow[]>('/crm/marketing-spend'),
  postCrmMarketingSpend: (body: {
    channel: string;
    project_name?: string;
    base_amount: number;
    gst_rate?: number;
    spend_date?: string;
    reference_no?: string;
  }) =>
    request<AccVoucher>('/crm/marketing-spend/post', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
