/** A paper as a short WhatsApp message. The person sends it themselves, from their own WhatsApp. */

import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { DocumentKindKey, FactoryDocument, FactorySetup } from './factoryTypes';

const OPENINGS: Partial<Record<DocumentKindKey, string>> = {
  purchase_order: 'Please send us this order',
  sales_order: 'We have your order',
  dispatch: 'Your goods are sent',
  jobwork_out: 'Sent to you for job work',
};
/** Papers that somebody outside the factory waits for. */
export const canBeSent = ({ kind, status }: FactoryDocument) => kind in OPENINGS && status !== 'cancelled';

const TRANSPORT = [['cartons', 'Cartons'], ['transporter', 'Transporter'], ['vehicle_no', 'Vehicle'], ['lr_no', 'LR no.'], ['eway_no', 'E-way bill']] as const;

/** One line for each product or material, with its sizes. */
function goodsOf({ lines, items }: FactoryDocument): string[] {
  const groups = new Map<string, typeof lines>();
  for (const line of lines) groups.set(line.item_id, [...(groups.get(line.item_id) ?? []), line]);
  return [...groups].map(([id, group]) => {
    const total = group.reduce((sum, { qty }) => sum + qty, 0);
    const sizes = group.filter(({ size }) => size).map(({ size, qty }) => `${size}: ${formatCount(qty)}`).join(', ');
    return `- ${items[id]?.name ?? 'Item'}, ${formatCount(total)} ${items[id]?.unit ?? ''}${sizes ? ` (${sizes})` : ''}`.trimEnd();
  });
}

export function paperMessage(document: FactoryDocument, label: string, dueLabel: string | undefined, factory: string): string {
  const { kind, doc_no, doc_date, due_date, bill, total_amount, data } = document;
  return [
    factory && `*${factory}*`,
    OPENINGS[kind],
    `${label} ${doc_no}, ${formatDate(doc_date)}`,
    kind === 'jobwork_out' && data.stage && `Work: ${data.stage}`,
    ...goodsOf(document),
    bill && `Bill ${bill.no}: ${formatMoney(bill.total)}${bill.due_date ? `, pay by ${formatDate(bill.due_date)}` : ''}`,
    // A job worker is told the charge when the work is billed.
    !bill && kind !== 'jobwork_out' && Number(total_amount) > 0 && `Total before GST: ${formatMoney(total_amount)}`,
    ...TRANSPORT.map(([key, name]) => data[key] && `${name}: ${data[key]}`),
    dueLabel && due_date && `${dueLabel}: ${formatDate(due_date)}`,
  ].filter(Boolean).join('\n');
}

/** Their number, if it is known. Without one WhatsApp asks who to send it to. */
export function phoneFor(document: FactoryDocument, { suppliers, customers }: Pick<FactorySetup, 'suppliers' | 'customers'>): string | null {
  if (document.kind === 'jobwork_out') return document.job_worker?.phone ?? null;
  return [...suppliers, ...customers].find(({ id }) => id === document.party_ledger_id)?.phone ?? null;
}
