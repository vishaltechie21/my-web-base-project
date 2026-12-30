import type { DocumentKindKey, DocumentStatus } from '../factoryTypes';

export const DOCUMENT_PATHS: Record<DocumentKindKey, string> = {
  purchase_order: '/factory/purchase-orders',
  goods_receipt: '/factory/goods-receipts',
  material_issue: '/factory/material-issues',
  stock_count: '/factory/stock-counts',
  sales_order: '/factory/customer-orders',
  work_order: '/factory/work-orders',
  production: '/factory/production',
};

/** Opens one paper on the page of its kind. */
export const documentLink = (kind: DocumentKindKey, id: string) => `${DOCUMENT_PATHS[kind]}?open=${id}`;

/** Starts a paper from an order: goods from a purchase order, work from a work order. */
export const nextLink = (kind: DocumentKindKey, orderId: string) => `${DOCUMENT_PATHS[kind]}?mode=entry&order=${orderId}`;

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

export function documentStatus(row: { kind?: DocumentKindKey; status: DocumentStatus; progress?: number; is_late?: boolean }): { label: string; tone: Tone } {
  if (row.status === 'cancelled') return { label: 'Cancelled', tone: 'neutral' };
  if (row.status === 'done') return { label: 'Done', tone: 'success' };
  if (row.is_late) return { label: 'Late', tone: 'danger' };
  return row.progress ? { label: row.kind === 'work_order' ? 'Part finished' : 'Part received', tone: 'warning' } : { label: 'Open', tone: 'info' };
}
