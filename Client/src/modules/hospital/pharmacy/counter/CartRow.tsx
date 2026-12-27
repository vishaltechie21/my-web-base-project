/** One medicine on the bill. */
import { Button, Input, Menu, MenuItem, Select } from '@shared/components/ui';
import { selectOnFocus } from '@shared/utils/selectOnFocus';
import type { HmsCounterItem } from '@hospital/types';
import { expiryMeta, formatCount, formatDate, formatMoney, toNumber } from '../components/pharmacyFormat';
import { RackBadge, ScheduleBadge } from '../components/PharmacyChips';
import { sellableBatches, stockOf, type CartLine, type PricedLine } from './cart';

const NEAR_EXPIRY_DAYS = 60;

export default function CartRow({
  priced,
  substitutes,
  onChange,
  onRemove,
  onDone,
}: {
  priced: PricedLine;
  substitutes: HmsCounterItem[];
  onChange: (changes: Partial<CartLine>) => void;
  onRemove: () => void;
  /** Enter in the quantity box: ready for the next medicine. */
  onDone: () => void;
}) {
  const { line, item, taken, units } = priced;
  const batches = item ? sellableBatches(item) : [];
  const price = taken[0]?.batch.mrp ?? batches[0]?.mrp;
  const perStrip = item?.units_per_strip ?? 0;
  const nearExpiry = taken.find(({ batch }) => {
    const { days } = expiryMeta(batch.expiry_date);
    return days !== null && days <= NEAR_EXPIRY_DAYS;
  });
  const step = (by: number) => onChange({ quantity: String(Math.max(1, toNumber(line.quantity) + by)) });

  return (
    <li className={`px-3 py-2.5 ${priced.problem ? 'bg-rose-50/60' : ''}`}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-44">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-neutral-900">{item?.name ?? 'Unknown medicine'}</span>
            <RackBadge rack={item?.rack_location} />
            <ScheduleBadge schedule={item?.schedule_type} />
          </div>
          {item?.composition && <p className="truncate text-[11px] text-neutral-500">{item.composition}</p>}
          {line.prescribedAs && (
            <p className="mt-0.5 text-[11px] font-medium text-primary-800">
              <i className="fa-solid fa-file-prescription mr-1 text-[10px]" aria-hidden />
              Prescribed: {line.prescribedAs}
            </p>
          )}
          {priced.problem ? (
            <p role="alert" className="mt-0.5 text-[11px] font-bold text-rose-700">{priced.problem}</p>
          ) : (
            nearExpiry && (
              <p className="mt-0.5 text-[11px] font-semibold text-amber-700">
                Batch {nearExpiry.batch.batch_number} expires {formatDate(nearExpiry.batch.expiry_date)}
              </p>
            )
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button variant="secondary" size="sm" iconOnly icon="fa-solid fa-minus" aria-label="One less" onClick={() => step(-1)} />
          <Input
            type="number"
            min={1}
            step="any"
            inputMode="decimal"
            data-quantity
            data-item={`${line.itemId}:${line.batchId}`}
            aria-label={`Quantity of ${item?.name ?? 'medicine'}`}
            className="w-16! text-center font-bold"
            value={line.quantity}
            onFocus={selectOnFocus}
            onChange={(event) => onChange({ quantity: event.target.value })}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              onDone();
            }}
          />
          <Button variant="secondary" size="sm" iconOnly icon="fa-solid fa-plus" aria-label="One more" onClick={() => step(1)} />
          {perStrip > 1 ? (
            <Button
              variant={line.byStrip ? 'soft' : 'secondary'}
              size="sm"
              aria-pressed={line.byStrip}
              title={`One strip is ${perStrip} ${item?.unit}`}
              onClick={() => onChange({ byStrip: !line.byStrip })}
            >
              {line.byStrip ? `Strip x${perStrip}` : item?.unit}
            </Button>
          ) : (
            <span className="px-1 text-xs text-neutral-500">{item?.unit}</span>
          )}
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <Select
          aria-label="Batch"
          className="h-7! w-auto! max-w-64 py-0! text-[11px]"
          value={line.batchId}
          onChange={(event) => onChange({ batchId: event.target.value })}
        >
          <option value="">
            {taken.length > 0 ? `Auto: ${taken.map(({ batch }) => batch.batch_number).join(' + ')}` : 'Auto: first to expire'}
          </option>
          {batches.map((batch) => (
            <option key={batch.id} value={batch.id}>
              {batch.batch_number} · {batch.expiry_date ? formatDate(batch.expiry_date, 'MM/yy') : 'no expiry'} · {formatCount(batch.quantity)} left · {formatMoney(batch.mrp)}
            </option>
          ))}
        </Select>
        <Input
          type="number"
          min={0}
          max={100}
          step="any"
          aria-label="Discount percent"
          placeholder="Disc."
          trailing="%"
          className="h-7! w-20! py-0! text-[11px]"
          value={line.discount}
          onChange={(event) => onChange({ discount: event.target.value })}
        />
        {substitutes.length > 0 && (
          <Menu label={`${substitutes.length} same salt`} icon="fa-solid fa-right-left" size="xs" align="left" panelClassName="max-h-72 overflow-y-auto">
            {(close) =>
              substitutes.map((other) => (
                <MenuItem
                  key={other.id}
                  label={`${other.name} · ${formatMoney(sellableBatches(other)[0].mrp)} · ${formatCount(stockOf(other))} ${other.unit}`}
                  onClick={() => {
                    close();
                    onChange({ itemId: other.id, batchId: '', byStrip: line.byStrip && Boolean(other.units_per_strip) });
                  }}
                />
              ))
            }
          </Menu>
        )}
        <div className="ml-auto flex items-center gap-1">
          <div className="min-w-24 text-right">
            <p className="text-sm font-bold tabular-nums text-neutral-900">{formatMoney(priced.total)}</p>
            <p className="text-[11px] tabular-nums text-neutral-500">
              {line.byStrip ? `${formatCount(units)} x ` : ''}
              {formatMoney(price)}
            </p>
          </div>
          <Button variant="ghost" size="sm" iconOnly icon="fa-solid fa-trash" aria-label={`Remove ${item?.name ?? 'medicine'}`} onClick={onRemove} />
        </div>
      </div>
    </li>
  );
}
