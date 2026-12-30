/** Finds a material by name or code as it is typed. The server searches, so a long list costs nothing. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Input } from '@shared/components/ui';
import { useDebounce } from '@shared/hooks/useDebounce';
import { cn } from '@shared/utils/cn';
import { formatCount } from '@shared/utils/formatters';
import type { DraftItem } from '../documentDraft';
import { useFactoryAccess, useStock } from '../factoryQueries';
import FactoryMasterForm from './FactoryMasterForm';

export default function MaterialPicker({
  item,
  placeId,
  label,
  onChange,
}: {
  item: DraftItem | null;
  /** Shows how much is in this store, instead of everywhere. */
  placeId?: string;
  label: string;
  onChange: (item: DraftItem, inStock: number) => void;
}) {
  const { store } = useFactoryAccess();
  const [text, setText] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const search = useDebounce(text.trim(), 300);
  const { data, isFetching } = useStock({ search: search || undefined, place_id: placeId || undefined, limit: 8 }, isOpen);
  const rows = data?.data ?? [];
  const isCurrent = search === text.trim() && !isFetching;

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [isOpen]);

  const open = () => {
    setText('');
    setActive(0);
    setIsOpen(true);
  };

  const choose = (row: DraftItem, inStock: number) => {
    onChange({ id: row.id, name: row.name, code: row.code, unit: row.unit }, inStock);
    setIsOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      setIsOpen(false);
      return;
    }
    if (!isOpen) {
      if (event.key === 'ArrowDown') open();
      return;
    }
    if (event.key === 'ArrowDown') setActive((index) => Math.min(index + 1, rows.length - 1));
    else if (event.key === 'ArrowUp') setActive((index) => Math.max(index - 1, 0));
    else if (event.key === 'Escape') setIsOpen(false);
    else if (event.key === 'Enter') {
      if (isCurrent && rows[active]) choose(rows[active], rows[active].qty);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div ref={rootRef} className="relative">
      <Input
        role="combobox"
        aria-label={label}
        aria-expanded={isOpen}
        autoComplete="off"
        placeholder="Search material"
        value={isOpen ? text : (item?.name ?? '')}
        onFocus={open}
        onClick={() => !isOpen && open()}
        onChange={(event) => {
          setText(event.target.value);
          setActive(0);
          setIsOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {isOpen && (
        <div className="absolute left-0 z-50 mt-1 w-full min-w-64 overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-lg">
          <ul role="listbox" aria-label="Materials" className="max-h-64 overflow-y-auto">
            {rows.map((row, index) => (
              <li key={row.id} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  tabIndex={-1}
                  // Before the box loses focus, so one press is enough.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(row, row.qty);
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={cn('flex w-full cursor-pointer items-center justify-between gap-3 px-2.5 py-1.5 text-left text-xs', index === active && 'bg-primary-50')}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-neutral-900">{row.name}</span>
                    <span className="block text-[11px] text-neutral-500">{row.code}</span>
                  </span>
                  <span className={cn('shrink-0 tabular-nums', row.qty > 0 ? 'text-neutral-600' : 'text-rose-600')}>
                    {formatCount(row.qty)} {row.unit}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {isCurrent && rows.length === 0 && <p className="px-2.5 py-2 text-xs text-neutral-500">No material found</p>}
          {store && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(event) => {
                event.preventDefault();
                setIsOpen(false);
                setIsAdding(true);
              }}
              className="w-full cursor-pointer border-t border-neutral-100 px-2.5 py-2 text-left text-xs font-semibold text-primary hover:bg-primary-50"
            >
              <i className="fa-solid fa-plus mr-1.5" aria-hidden />
              {text.trim() ? `Add "${text.trim()}" as a new material` : 'Add a new material'}
            </button>
          )}
        </div>
      )}
      {isAdding && (
        <FactoryMasterForm
          kind="material"
          record={null}
          initialName={text.trim()}
          onClose={() => setIsAdding(false)}
          onSaved={(saved) => {
            setIsAdding(false);
            choose({ ...saved, unit: saved.unit ?? '' }, 0);
          }}
        />
      )}
    </div>
  );
}
