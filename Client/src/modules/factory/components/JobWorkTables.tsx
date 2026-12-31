/** What a job work paper is about: pieces by size, and materials. */
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { FactoryDocument, FactoryDocumentLine } from '../factoryTypes';
import { splitLines, valueSent } from '../jobWork';
import { producedRows, quantityBySize, sizesUsed, totalOf } from '../workOrder';
import MaterialTable from './MaterialTable';
import SizeTable, { type SizeRow } from './SizeTable';

/** What was sent, and how much of it is back. */
function sentRows(lines: FactoryDocumentLine[], isMade: boolean): SizeRow[] {
  const back = quantityBySize(lines, 'done');
  return [
    { key: 'qty', label: isMade ? 'To make' : 'Sent', bySize: quantityBySize(lines, 'qty'), isStrong: true },
    ...(totalOf(back) > 0 ? [{ key: 'done', label: 'Back so far', bySize: back }] : []),
  ];
}

export default function JobWorkTables({ document, hasRate, rateClass }: { document: FactoryDocument; hasRate: boolean; rateClass: string }) {
  const { items, kind, data } = document;
  const { pieces, materials } = splitLines(document);
  const isChallan = kind === 'jobwork_out';
  const isBack = isChallan && materials.some(({ done }) => done);
  const hsn = (id: string) => (items[id]?.hsn ? `HSN ${items[id].hsn}` : '');
  const rows = isChallan ? sentRows(pieces, Boolean(data.makes)) : producedRows(pieces);
  const hasPieceRate = hasRate && pieces.length > 0;
  const hasMaterialRate = hasRate && pieces.length === 0;
  const worth = isChallan ? valueSent(document) : undefined;
  return (
    <>
      {pieces.length > 0 && (
        <SizeTable
          heading={[items[pieces[0].item_id]?.name, hsn(pieces[0].item_id)].filter(Boolean).join(', ')}
          sizes={sizesUsed(pieces)}
          // The charge is for good pieces, so only the first row has one.
          rows={rows.map((row, index) => ({ ...row, extra: !hasPieceRate ? [] : index > 0 ? ['', ''] : [formatMoney(pieces[0].rate), formatMoney(totalOf(row.bySize) * (pieces[0].rate ?? 0))] }))}
          extraHeaders={hasPieceRate ? ['Job charge', 'Amount'] : []}
          extraClass={rateClass}
        />
      )}
      {materials.length > 0 && (
        <MaterialTable
          title="Material"
          headers={[...(isChallan ? ['Sent', ...(isBack ? ['Settled'] : [])] : ['Came back', 'Used or lost']), ...(hasMaterialRate ? ['Job charge', 'Amount'] : [])]}
          rows={materials.map(({ item_id, qty, done, used, lot, rate = 0 }) => ({
            item_id,
            name: items[item_id]?.name ?? '',
            unit: items[item_id]?.unit ?? '',
            note: [lot && `Lot ${lot}`, hsn(item_id)].filter(Boolean).join(', '),
            values: [
              formatCount(qty),
              ...(isChallan ? (isBack ? [formatCount(done)] : []) : [formatCount(used)]),
              ...(hasMaterialRate ? [formatMoney(rate), formatMoney(qty * rate)] : []),
            ],
          }))}
        />
      )}
      {isChallan && (
        <p className="mt-2 text-xs text-neutral-600">
          Sent for job work, not sold. To come back by {formatDate(document.due_date)}.
          {worth !== undefined && <span className={rateClass}> Value of the goods <strong className="text-neutral-900">{formatMoney(worth)}</strong>.</span>}
        </p>
      )}
    </>
  );
}
