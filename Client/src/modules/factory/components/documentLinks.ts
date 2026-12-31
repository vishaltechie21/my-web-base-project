import type { DocumentKindKey, DocumentStatus } from '../factoryTypes';

export const DOCUMENT_PATHS: Record<DocumentKindKey, string> = {
  purchase_order: '/factory/purchase-orders',
  goods_receipt: '/factory/goods-receipts',
  material_issue: '/factory/material-issues',
  stock_count: '/factory/stock-counts',
  sales_order: '/factory/customer-orders',
  work_order: '/factory/work-orders',
  production: '/factory/production',
  jobwork_out: '/factory/job-work',
  jobwork_in: '/factory/job-work-receipts',
  wage_sheet: '/factory/wages',
  product_count: '/factory/product-counts',
  dispatch: '/factory/dispatches',
  sales_return: '/factory/sales-returns',
};

/** Opens one paper on the page of its kind. */
export const documentLink = (kind: DocumentKindKey, id: string) => `${DOCUMENT_PATHS[kind]}?open=${id}`;

/** Starts a paper from an order: goods from a purchase order, work from a work order. */
export const nextLink = (kind: DocumentKindKey, orderId: string) => `${DOCUMENT_PATHS[kind]}?mode=entry&order=${orderId}`;

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const PART_DONE: Partial<Record<DocumentKindKey, string>> = { work_order: 'Part finished', jobwork_out: 'Part back', sales_order: 'Part sent' };
/** Days before the last lawful day to call in what is with a job worker. */
const REMIND_DAYS = 7;

export function documentStatus(row: {
  kind?: DocumentKindKey;
  status: DocumentStatus;
  progress?: number;
  is_late?: boolean;
  is_unbilled?: boolean;
  due_date?: string | null;
}): { label: string; tone: Tone } {
  if (row.status === 'cancelled') return { label: 'Cancelled', tone: 'neutral' };
  // Buyers may enter supplier bills in Accounts instead, so only our own bills are asked for.
  if (row.is_unbilled && (row.kind === 'dispatch' || row.kind === 'sales_return')) return { label: row.kind === 'dispatch' ? 'Bill pending' : 'Credit note pending', tone: 'warning' };
  if (row.status === 'done') return { label: 'Done', tone: 'success' };
  if (row.is_late) return { label: 'Late', tone: 'danger' };
  if (row.kind === 'jobwork_out' && row.due_date && Date.parse(row.due_date) - Date.now() < REMIND_DAYS * 86_400_000) return { label: 'Due soon', tone: 'warning' };
  return row.progress ? { label: PART_DONE[row.kind ?? 'purchase_order'] ?? 'Part received', tone: 'warning' } : { label: 'Open', tone: 'info' };
}
