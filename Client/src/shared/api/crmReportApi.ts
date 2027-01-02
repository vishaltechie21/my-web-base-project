import { createApiClient, toQueryString } from './apiClient';

export interface CrmLeadRow {
  id: string;
  name: string;
  phone: string | null;
  source: string | null;
  status: string | null;
  project: string | null;
  person: string | null;
  is_deal: boolean;
  stage: string | null;
  /** How the company calls the stage. */
  stage_label?: string | null;
  value: number;
  deal_date: string | null;
  created_at: string;
}

export interface CrmSaleRow {
  id: string;
  date: string;
  customer: string;
  phone: string | null;
  person: string | null;
  amount: number;
}

export interface CrmCallRow {
  id: string;
  time: string;
  type: 'inbound' | 'outbound';
  status: string;
  seconds: number;
  number: string | null;
  person: string | null;
  lead: string | null;
}

type Period = { from: string; to: string };

const { request } = createApiClient('crm/reports');

export const crmReportApi = {
  leads: ({ from, to }: Period) => request<CrmLeadRow[]>(`/leads${toQueryString({ from, to })}`),
  deals: () => request<CrmLeadRow[]>('/deals'),
  sales: ({ from, to }: Period) => request<CrmSaleRow[]>(`/sales${toQueryString({ from, to })}`),
  calls: ({ from, to }: Period) => request<CrmCallRow[]>(`/calls${toQueryString({ from, to })}`),
};
