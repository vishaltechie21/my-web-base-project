/**
 * Inventory item lookup for the dispense counter: filters the already-loaded
 * item list and shows what is actually on the shelf next to each name.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { HmsInventoryItem } from '@hospital/types';
import { categoryLabel, formatCount, resolveStockStatus, stockStatusMeta } from './pharmacyFormat';

export interface ItemPickerProps {
  items: HmsInventoryItem[];
  value: string;
  onChange: (itemId: string) => void;
  disabled?: boolean;
  placeholder?: string;
  inputId?: string;
}

export default function ItemPicker({
  items,
  value,
  onChange,
  disabled = false,
  placeholder = 'Search the shelf...',
  inputId,
}: ItemPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  /** The highlighted result, or -1 before anything is typed. */
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selected = useMemo(
    () => items.find((item) => item.id === value) ?? null,
    [items, value],
  );

  const matches = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const pool = trimmed
      ? items.filter((item) =>
          [item.name, item.composition, item.manufacturer, item.sku]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(trimmed)),
        )
      : items;
    return pool.slice(0, 50);
  }, [items, query]);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const close = () => {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  };

  const pick = (itemId: string) => {
    close();
    onChange(itemId);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setOpen(true);
      setActiveIndex((index) => Math.max(0, Math.min(matches.length - 1, index + step)));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = open ? matches[activeIndex] : undefined;
      if (item) pick(item.id);
    } else if (event.key === 'Escape') {
      close();
    }
  };

  if (selected && !open) {
    const status = resolveStockStatus(selected);
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setQuery('');
          setActiveIndex(-1);
          setOpen(true);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-left transition-colors hover:border-primary disabled:bg-neutral-100"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-neutral-900">
            {selected.name}
          </span>
          <span className="block truncate text-[11px] text-neutral-500">
            {[selected.composition, selected.manufacturer].filter(Boolean).join(' · ') ||
              categoryLabel(selected.category)}
          </span>
        </span>
        <span
          className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${
            status === 'out_of_stock'
              ? 'bg-rose-50 text-rose-700'
              : status === 'low_stock'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {formatCount(selected.total_quantity ?? 0)} {selected.unit}
        </span>
        <i className="fa-solid fa-chevron-down shrink-0 text-[10px] text-neutral-400" aria-hidden />
      </button>
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      <i
        className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400"
        aria-hidden
      />
      <input
        id={inputId}
        type="text"
        value={query}
        disabled={disabled}
        autoComplete="off"
        // Opened from the chosen item, so typing can start straight away.
        autoFocus={Boolean(selected)}
        role="combobox"
        aria-expanded={open}
        aria-label={placeholder}
        onChange={(e) => {
          setQuery(e.target.value);
          setActiveIndex(e.target.value.trim() ? 0 : -1);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-8 pr-3 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-neutral-100"
      />

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-xl">
          {matches.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-neutral-500">
              {items.length === 0 ? 'No items loaded yet.' : 'Nothing on the shelf matched that.'}
            </p>
          ) : (
            matches.map((item, index) => {
              const status = resolveStockStatus(item);
              const meta = stockStatusMeta(status);
              return (
                <button
                  key={item.id}
                  ref={index === activeIndex ? activeRef : undefined}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => pick(item.id)}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                    index === activeIndex ? 'bg-primary-50' : item.id === value ? 'bg-primary-50/70' : ''
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-neutral-900">
                      {item.name}
                    </span>
                    <span className="block truncate text-[11px] text-neutral-500">
                      {[item.composition, item.manufacturer].filter(Boolean).join(' · ') ||
                        categoryLabel(item.category)}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 whitespace-nowrap text-[10px] font-bold ${
                      status === 'out_of_stock'
                        ? 'text-rose-600'
                        : status === 'low_stock'
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                    }`}
                    title={meta.label}
                  >
                    {formatCount(item.total_quantity ?? 0)} {item.unit}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
