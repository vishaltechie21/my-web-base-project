/** The box at the top of the counter: type a name or salt, or scan a barcode. */
import { useMemo, useState, type Ref } from 'react';
import { Button, Input } from '@shared/components/ui';
import type { HmsCounterItem } from '@hospital/types';
import { formatCount, formatMoney } from '../components/pharmacyFormat';
import { RackBadge, ScheduleBadge } from '../components/PharmacyChips';
import { findByCode, searchItems, sellableBatches, stockOf } from './cart';

export default function MedicineSearch({
  items,
  loading,
  inputRef,
  onPick,
  onCamera,
}: {
  items: HmsCounterItem[];
  loading: boolean;
  inputRef: Ref<HTMLInputElement>;
  onPick: (item: HmsCounterItem, batchId?: string) => void;
  onCamera: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const results = useMemo(() => searchItems(items, query), [items, query]);

  const pick = (item: HmsCounterItem, batchId?: string) => {
    setQuery('');
    setActiveIndex(0);
    onPick(item, batchId);
  };

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Input
            ref={inputRef}
            autoFocus
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="counter-results"
            aria-label="Search or scan a medicine"
            icon="fa-solid fa-barcode"
            placeholder={loading ? 'Loading medicines...' : 'Scan, or type a name or salt (F2)'}
            autoComplete="off"
            className="h-11 text-base sm:text-sm"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setActiveIndex((index) => Math.max(0, Math.min(results.length - 1, index + step)));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                // A code typed by hand counts as a scan.
                const exact = findByCode(items, query);
                if (exact) pick(exact.item, exact.batchId);
                else if (results[activeIndex]) pick(results[activeIndex]);
              } else if (event.key === 'Escape') {
                setQuery('');
              }
            }}
          />
        </div>
        <Button variant="secondary" size="lg" iconOnly icon="fa-solid fa-camera" aria-label="Scan with camera" onClick={onCamera} />
      </div>

      {query.trim() && (
        <ul
          id="counter-results"
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-lg border border-neutral-200 bg-white shadow-xl"
        >
          {results.length === 0 && (
            <li className="px-3 py-4 text-center text-xs text-neutral-500">
              {loading ? 'Loading medicines...' : `No medicine matches "${query.trim()}"`}
            </li>
          )}
          {results.map((item, index) => {
            const stock = stockOf(item);
            return (
              <li key={item.id} role="option" aria-selected={index === activeIndex}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => pick(item)}
                  className={`flex w-full items-center gap-3 border-b border-neutral-100 px-3 py-2 text-left ${index === activeIndex ? 'bg-primary-50' : ''}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-neutral-900">{item.name}</span>
                      <RackBadge rack={item.rack_location} />
                      <ScheduleBadge schedule={item.schedule_type} />
                    </span>
                    <span className="block truncate text-[11px] text-neutral-500">
                      {[item.composition, item.manufacturer].filter(Boolean).join(' · ') || 'No composition entered'}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs font-bold tabular-nums text-neutral-900">
                      {formatMoney(sellableBatches(item)[0]?.mrp)}
                    </span>
                    <span className={`block text-[11px] font-semibold ${stock > 0 ? 'text-neutral-500' : 'text-rose-600'}`}>
                      {stock > 0 ? `${formatCount(stock)} ${item.unit}` : 'Out of stock'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
