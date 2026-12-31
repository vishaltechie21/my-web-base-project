/** The lines of a paper about materials. Read only. */
import { DataTable, type DataTableColumn } from '@shared/components/ui';
import { formatCount, formatMoney } from '@shared/utils/formatters';
import type { DocumentKind, FactoryDocument, FactoryDocumentLine } from '../factoryTypes';

function lineColumns(document: FactoryDocument, isOrder: boolean, isCount: boolean, hasRate: boolean, rateClass: string): DataTableColumn<FactoryDocumentLine>[] {
  const { items, lines } = document;
  const has = (key: keyof FactoryDocumentLine) => lines.some((line) => line[key]);
  const changeOf = (line: FactoryDocumentLine) =>
    document.movements
      .filter((move) => !move.is_reversal && move.item_id === line.item_id && move.lot === (line.lot ?? ''))
      .reduce((sum, move) => sum + move.qty, 0);
  return [
    {
      key: 'item',
      header: 'Material',
      isTitle: true,
      cell: ({ item_id }) => <><strong>{items[item_id]?.name}</strong><span className="block text-[11px] text-neutral-500">{items[item_id]?.code}</span></>,
    },
    ...(has('lot') ? [{ key: 'lot', header: 'Lot', cell: ({ lot }: FactoryDocumentLine) => lot ?? '' }] : []),
    { key: 'qty', header: isCount ? 'Counted' : 'Quantity', align: 'right', cell: ({ item_id, qty }) => `${formatCount(qty)} ${items[item_id]?.unit ?? ''}` },
    ...(isCount ? [{ key: 'change', header: 'Change', align: 'right' as const, cell: (line: FactoryDocumentLine) => { const change = changeOf(line); return change === 0 ? 'Same' : `${change > 0 ? '+' : ''}${formatCount(change)}`; } }] : []),
    ...(isOrder ? [{ key: 'done', header: 'Received', align: 'right' as const, cell: ({ done }: FactoryDocumentLine) => formatCount(done) }] : []),
    ...(has('rejected') ? [{ key: 'rejected', header: 'Rejected', align: 'right' as const, cell: ({ rejected, reject_reason }: FactoryDocumentLine) => rejected ? <>{formatCount(rejected)}<span className="block text-[11px] text-neutral-500">{reject_reason}</span></> : '' }] : []),
    ...(hasRate
      ? [
          { key: 'rate', header: 'Rate', align: 'right' as const, className: rateClass, headerClassName: rateClass, cell: ({ rate }: FactoryDocumentLine) => formatMoney(rate) },
          { key: 'amount', header: 'Amount', align: 'right' as const, className: rateClass, headerClassName: rateClass, cell: ({ qty, rate = 0 }: FactoryDocumentLine) => formatMoney(qty * rate) },
        ]
      : []),
  ];
}

export default function MaterialLines({ document, definition, hasRate, rateClass }: { document: FactoryDocument; definition: DocumentKind; hasRate: boolean; rateClass: string }) {
  return (
    <DataTable<FactoryDocumentLine & { id: number }>
      data={document.lines.map((line) => ({ ...line, id: line.line }))}
      columns={lineColumns(document, definition.isOrder, definition.lineColumns.includes('counted'), hasRate, rateClass)}
      showHeader={false}
      showSearch={false}
      defaultItemsPerPage={500}
    />
  );
}
