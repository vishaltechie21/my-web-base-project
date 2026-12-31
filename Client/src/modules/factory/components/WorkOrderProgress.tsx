/** Where every piece of a work order is now, and whether there is material for the rest. */
import { formatCount } from '@shared/utils/formatters';
import type { FactoryDocument } from '../factoryTypes';
import { recipeOf, rejectedPieces, sizesUsed, totalOf, whereThePiecesAre } from '../workOrder';
import MaterialTable from './MaterialTable';
import SizeTable from './SizeTable';

export default function WorkOrderProgress({ order }: { order: FactoryDocument }) {
  const { route } = recipeOf(order);
  const { rejects = [], needs = [] } = order;
  const at = (key: 'rejected' | 'rework') =>
    route
      .map(({ stage_id, name }) => [name, rejects.filter((entry) => entry.stage_id === stage_id).reduce((sum, entry) => sum + entry[key], 0)] as const)
      .filter(([, qty]) => qty > 0)
      .map(([name, qty]) => `${name} ${formatCount(qty)}`)
      .join(', ');
  const rejected = rejectedPieces(order);
  const redone = at('rework');
  const isAway = needs.some(({ away }) => away > 0);
  return (
    <>
      <section className="print-hide mt-3">
        <h3 className="mb-1 text-xs font-semibold text-neutral-700">Where the pieces are now</h3>
        <SizeTable
          heading="Stage"
          sizes={sizesUsed(order.lines)}
          rows={whereThePiecesAre(order).map((row) => ({ ...row, isStrong: row.key === 'finished' }))}
        />
        {(totalOf(rejected) > 0 || redone) && (
          <p className="mt-1 text-xs text-neutral-600">
            {totalOf(rejected) > 0 && <span className="mr-4 text-rose-700">Rejected and to be started again: {at('rejected')}</span>}
            {redone && <span>Done again: {redone}</span>}
          </p>
        )}
      </section>
      {needs.length > 0 && (
        <MaterialTable
          title="Material"
          headers={['Needed', 'Used', ...(isAway ? ['With job workers'] : []), 'In the store']}
          rows={needs.map(({ needed, used, in_stock, away, ...item }) => ({
            ...item,
            values: [needed, used, ...(isAway ? [away] : []), in_stock].map((qty) => formatCount(qty)),
            // Only a warning while what there is cannot cover what is still to be used.
            isWarning: order.status === 'open' && in_stock + away < needed - used,
          }))}
        />
      )}
    </>
  );
}
