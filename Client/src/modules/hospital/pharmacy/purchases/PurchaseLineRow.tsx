/** One medicine on a supplier's bill. A table row on a computer, a card on a phone. */
import type { ReactNode } from 'react';
import { Button, Input } from '@shared/components/ui';
import { selectOnFocus } from '@shared/utils/selectOnFocus';
import InventoryItemSelect from '@hospital/shared/components/selects/InventoryItemSelect';
import type { HmsInventoryItem } from '@hospital/types';
import { formatMoney } from '../components/pharmacyFormat';
import { itemDefaults, type PricedPurchaseLine, type PurchaseLine } from './purchaseLines';
import { LINE_GRID, LINE_HEADINGS } from './lineLayout';

function Cell({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? 'col-span-full @min-[54rem]:col-span-1' : ''}`}>
      <span className="mb-0.5 block text-[11px] font-medium text-neutral-500 @min-[54rem]:hidden">{label}</span>
      {children}
    </div>
  );
}

export default function PurchaseLineRow({
  priced,
  item,
  showProblem,
  onChange,
  onRemove,
  onLastField,
}: {
  priced: PricedPurchaseLine;
  item: HmsInventoryItem | undefined;
  showProblem: boolean;
  onChange: (changes: Partial<PurchaseLine>) => void;
  onRemove: () => void;
  /** Enter in the last box: on to the next line. */
  onLastField: () => void;
}) {
  const { line, problem } = priced;
  const strip = item?.units_per_strip ?? 0;
  const name = item?.name ?? 'this line';
  const box = (key: 'batch' | 'expiry' | 'quantity' | 'free' | 'rate' | 'mrp' | 'discount' | 'gst', label: string, numeric = true) => (
    <Cell label={label}>
      <Input
        {...(numeric ? { type: 'number', min: 0, step: 'any', inputMode: 'decimal' as const } : { type: 'text', maxLength: 40 })}
        aria-label={`${label} of ${name}`}
        placeholder={key === 'expiry' ? 'MM/YY' : undefined}
        className={numeric ? 'text-right' : undefined}
        value={line[key]}
        onFocus={selectOnFocus}
        onChange={(event) => onChange({ [key]: event.target.value })}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          if (key === 'gst') return onLastField();
          const boxes = [...(event.currentTarget.closest('li')?.querySelectorAll('input') ?? [])];
          boxes[boxes.indexOf(event.currentTarget) + 1]?.focus();
        }}
      />
    </Cell>
  );

  return (
    <li data-line={line.key} className={`border-b border-neutral-200 p-2.5 @min-[54rem]:px-2 @min-[54rem]:py-1.5 ${showProblem && problem ? 'bg-rose-50/60' : ''}`}>
      <div className={`grid grid-cols-4 items-end gap-1.5 @min-[54rem]:gap-1 @min-[54rem]:items-center ${LINE_GRID}`}>
        <Cell label={LINE_HEADINGS[0]} wide>
          <InventoryItemSelect
            aria-label="Medicine"
            value={line.itemId}
            placeholder={line.importedName ? `Choose: ${line.importedName}` : undefined}
            onChange={(_id, chosen) => chosen && onChange({ ...itemDefaults(chosen), ...(line.importedName && line.gst && { gst: line.gst }) })}
          />
        </Cell>
        {box('batch', 'Batch', false)}
        {box('expiry', 'Expiry', false)}
        {box('quantity', 'Quantity')}
        <Cell label="Counted in">
          <Button
            variant={line.byStrip ? 'soft' : 'secondary'}
            size="sm"
            fullWidth
            disabled={strip <= 1}
            aria-pressed={line.byStrip}
            title={strip > 1 ? `One strip is ${strip} ${item?.unit}. Quantity, rate and MRP follow this.` : undefined}
            onClick={() => onChange({ byStrip: !line.byStrip })}
          >
            {line.byStrip ? `x${strip}` : item?.unit ?? 'unit'}
          </Button>
        </Cell>
        {box('free', 'Free')}
        {box('rate', 'Rate')}
        {box('mrp', 'MRP')}
        {box('discount', 'Disc. %')}
        {box('gst', 'GST %')}
        <Cell label="Amount">
          <p className="py-1.5 text-right text-sm font-bold tabular-nums text-neutral-900">{formatMoney(priced.taxable + priced.tax)}</p>
        </Cell>
        <Button variant="ghost" size="sm" iconOnly icon="fa-solid fa-trash" aria-label={`Remove ${name}`} onClick={onRemove} />
      </div>
      {showProblem && problem && <p role="alert" className="mt-1 text-[11px] font-bold text-rose-700">{problem}</p>}
      {!problem && Number(line.rate) > Number(line.mrp) && (
        <p className="mt-1 text-[11px] font-semibold text-amber-700">The rate is higher than the MRP. Check that both are for the same pack.</p>
      )}
    </li>
  );
}
