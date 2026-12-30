import type { DocumentKindKey, DocumentStatus } from '../factoryTypes';

export const DOCUMENT_PATHS: Record<DocumentKindKey, string> = {
  purchase_order: '/factory/purchase-orders',
  goods_receipt: '/factory/goods-receipts',
  material_issue: '/factory/material-issues',
  stock_count: '/factory/stock-counts',
};

/** Opens one paper on the page of its kind. */
export const documentLink = (kind: DocumentKindKey, id: string) => `${DOCUMENT_PATHS[kind]}?open=${id}`;

export const receiveLink = (orderId: string) => `${DOCUMENT_PATHS.goods_receipt}?mode=entry&order=${orderId}`;

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

export function documentStatus(row: { status: DocumentStatus; progress?: number; is_late?: boolean }): { label: string; tone: Tone } {
  if (row.status === 'cancelled') return { label: 'Cancelled', tone: 'neutral' };
  if (row.status === 'done') return { label: 'Done', tone: 'success' };
  if (row.is_late) return { label: 'Late', tone: 'danger' };
  return row.progress ? { label: 'Part received', tone: 'warning' } : { label: 'Open', tone: 'info' };
}
