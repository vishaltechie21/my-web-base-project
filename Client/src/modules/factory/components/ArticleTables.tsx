/** The lines of a paper about products: one row for each product, one column for each size. */
import { formatCount, formatMoney } from '@shared/utils/formatters';
import type { FactoryDocument, FactoryDocumentLine } from '../factoryTypes';
import { sizesUsed, usedMaterials } from '../workOrder';
import MaterialTable from './MaterialTable';
import SizeTable, { type SizeRow } from './SizeTable';

type QuantityKey = 'qty' | 'planned' | 'rework' | 'rejected';
const bySize = (lines: FactoryDocumentLine[], key: QuantityKey) => {
  const sum: Record<string, number> = {};
  for (const line of lines) sum[line.size ?? ''] = (sum[line.size ?? ''] ?? 0) + (line[key] ?? 0);
  return sum;
};

/** Good, to do again and rejected of one production entry. */
function producedRows(lines: FactoryDocumentLine[]): SizeRow[] {
  const reasons = [...new Set(lines.map(({ reject_reason }) => reject_reason).filter(Boolean))].join(', ');
  const rows: SizeRow[] = [
    { key: 'qty', label: 'Good', bySize: bySize(lines, 'qty'), isStrong: true },
    { key: 'rework', label: 'Do again', note: reasons, bySize: bySize(lines, 'rework') },
    { key: 'rejected', label: 'Rejected', note: reasons, bySize: bySize(lines, 'rejected') },
  ];
  return rows.filter(({ key }) => key === 'qty' || lines.some((line) => line[key as QuantityKey]));
}

export default function ArticleTables({ document, hasRate, rateClass }: { document: FactoryDocument; hasRate: boolean; rateClass: string }) {
  const { lines, items, kind } = document;
  const sizes = sizesUsed(lines);
  if (kind === 'production') {
    const materials = usedMaterials(document);
    return (
      <>
        <SizeTable heading={items[lines[0]?.item_id]?.name ?? 'Product'} sizes={sizes} rows={producedRows(lines)} />
        {materials.length > 0 && (
          <MaterialTable
            title="Material used"
            headers={['By recipe', 'Used']}
            rows={materials.map(({ standard, qty, ...item }) => ({ ...item, values: [formatCount(standard), formatCount(qty)], isWarning: qty > standard }))}
          />
        )}
      </>
    );
  }

  // The same product at another rate is a row of its own.
  const groups = new Map<string, FactoryDocumentLine[]>();
  for (const line of lines) {
    const key = `${line.item_id}|${line.rate ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  const rows = [...groups].map(([key, group]): SizeRow => {
    const total = group.reduce((sum, { qty }) => sum + qty, 0);
    const planned = group.reduce((sum, line) => sum + (line.planned ?? 0), 0);
    const { rate = 0, item_id } = group[0];
    return {
      key,
      label: items[item_id]?.name,
      note: kind === 'sales_order' && planned > 0 ? `${formatCount(planned)} on work orders` : items[item_id]?.code,
      bySize: bySize(group, 'qty'),
      extra: hasRate ? [formatMoney(rate), formatMoney(total * rate)] : [],
    };
  });
  return <SizeTable heading="Product" sizes={sizes} rows={rows} extraHeaders={hasRate ? ['Rate', 'Amount'] : []} extraClass={rateClass} />;
}
