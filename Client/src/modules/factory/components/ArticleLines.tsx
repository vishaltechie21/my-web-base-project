/** Lines of products: one product in one colour, with a box for each size. */
import { Button, Input } from '@shared/components/ui';
import { formatCount, formatMoney } from '@shared/utils/formatters';
import { lineAmount, lineQuantity, newLine, type DraftLine } from '../documentDraft';
import MaterialPicker from './MaterialPicker';

export default function ArticleLines({
  lines,
  hasRate,
  isSingle,
  fromOrder,
  onChange,
}: {
  lines: DraftLine[];
  hasRate: boolean;
  /** A work order is for one product only. */
  isSingle: boolean;
  /** The product comes from an order, so only the quantities can change. */
  fromOrder: boolean;
  onChange: (change: (lines: DraftLine[]) => DraftLine[]) => void;
}) {
  const patch = (key: number, change: Partial<DraftLine>) =>
    onChange((current) => current.map((line) => (line.key === key ? { ...line, ...change } : line)));

  return (
    <div className="mt-3 rounded-lg border border-neutral-200">
      <ul>
        {lines.map((line, index) => {
          const { item, bySize = {}, values } = line;
          return (
            <li key={line.key} data-line={line.key} className="space-y-2 border-t border-neutral-100 p-2 first:border-t-0">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {fromOrder ? (
                    <p className="text-xs font-semibold text-neutral-900">{item?.name}</p>
                  ) : (
                    <MaterialPicker
                      kind="article"
                      item={item}
                      label={`Product on line ${index + 1}`}
                      onChange={(chosen) => patch(line.key, { item: chosen, bySize: {} })}
                    />
                  )}
                  {item && <span className="block text-[11px] text-neutral-500">{item.code} · {item.unit}</span>}
                </div>
                {!isSingle && (
                  <Button variant="ghost" size="xs" icon="fa-solid fa-trash" aria-label={`Remove line ${index + 1}`} onClick={() => onChange((current) => current.filter(({ key }) => key !== line.key))} />
                )}
              </div>
              {item && (
                <div className="flex flex-wrap items-end gap-1.5">
                  {(item.sizes ?? ['']).map((size) => (
                    <label key={size} className={size ? 'w-16' : 'w-28'}>
                      <span className="block text-center text-[11px] font-semibold text-neutral-600">{size || 'Quantity'}</span>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        inputMode="numeric"
                        className="text-center"
                        aria-label={`${size ? `Size ${size}` : 'Quantity'} on line ${index + 1}`}
                        value={bySize[size] ?? ''}
                        onChange={(event) => patch(line.key, { bySize: { ...bySize, [size]: event.target.value } })}
                      />
                    </label>
                  ))}
                  {hasRate && (
                    <label className="w-24">
                      <span className="block text-[11px] text-neutral-500">Rate</span>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        aria-label={`Rate on line ${index + 1}`}
                        value={values.rate ?? ''}
                        onChange={(event) => patch(line.key, { values: { ...values, rate: event.target.value } })}
                      />
                    </label>
                  )}
                  <p className="ml-auto pb-1.5 text-right text-xs font-semibold tabular-nums">
                    {formatCount(lineQuantity(line))} {item.unit}
                    {hasRate && <span className="ml-3">{formatMoney(lineAmount(line))}</span>}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!isSingle && !fromOrder && (
        <div className="border-t border-neutral-100 p-2">
          <Button variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={() => onChange((current) => [...current, newLine({ bySize: {} })])}>Add product</Button>
        </div>
      )}
    </div>
  );
}
