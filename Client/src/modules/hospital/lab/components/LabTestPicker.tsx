/**
 * Search the lab's tests and tick them. Used by a new order, a prescription
 * and a package, so tests are found and explained the same way everywhere.
 */
import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Input } from '@shared/components/ui/Input';
import type { HmsLabTest } from '@hospital/types';
import { isPackage, useLabTests } from '../useLabTests';
import { errorMessage, formatMoney } from './labFormat';

/** More than this is quicker to search than to scroll. */
const SHOWN = 60;
const SHOWN_WHILE_TYPING = 8;

export interface LabTestPickerProps {
  id: string;
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  /** Leave packages out, for picking what goes into one. */
  singlesOnly?: boolean;
  /** Shows the whole list before anything is typed. */
  browse?: boolean;
}

export default function LabTestPicker({
  id,
  value,
  onChange,
  disabled = false,
  singlesOnly = false,
  browse = false,
}: LabTestPickerProps) {
  const { tests, byId, problemWith, isLoading, error } = useLabTests();
  const [query, setQuery] = useState('');

  const chosen = value.flatMap((testId) => byId.get(testId) ?? []);
  /** Tests that come with a chosen package, with its name. */
  const packed = new Map(chosen.flatMap((test) => (test.package_test_ids ?? []).map((testId) => [testId, test.name] as const)));

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return tests.filter((test) => {
      if (singlesOnly && isPackage(test)) return false;
      if (!test.is_active && !value.includes(test.id)) return false;
      const text = [test.name, test.code, test.category, test.sample_type].join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [tests, query, singlesOnly, value]);
  const shown = query.trim() || browse ? matches.slice(0, browse ? SHOWN : SHOWN_WHILE_TYPING) : [];

  const reasonNot = (test: HmsLabTest) =>
    packed.has(test.id) ? `In ${packed.get(test.id)}` : singlesOnly ? null : problemWith(test);

  const toggle = (test: HmsLabTest) => {
    if (value.includes(test.id)) {
      onChange(value.filter((testId) => testId !== test.id));
      return;
    }
    // Its own tests come with a package, so they are not ordered twice.
    onChange([...value.filter((testId) => !test.package_test_ids?.includes(testId)), test.id]);
  };

  /** Type, Enter, type, Enter: the search stays ready for the next test. */
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || !query.trim()) return;
    event.preventDefault();
    const first = matches.find((test) => !value.includes(test.id) && !reasonNot(test));
    if (!first) return;
    toggle(first);
    setQuery('');
  };

  return (
    <div className="space-y-2">
      <Input
        id={id}
        type="search"
        icon="fa-solid fa-magnifying-glass"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={singlesOnly ? 'Search a test, Enter to add' : 'Search a test or package, Enter to add'}
        autoComplete="off"
      />

      {(shown.length > 0 || query.trim() || browse) && (
        <ul className="max-h-64 divide-y divide-neutral-100 overflow-y-auto rounded-lg border border-neutral-200">
          {shown.length === 0 && (
            <li className="px-3 py-6 text-center text-xs text-neutral-500">
              {isLoading
                ? 'Loading tests...'
                : error
                  ? errorMessage(error)
                  : tests.length === 0
                    ? 'No tests yet. Add them in Lab Tests, or from its ready list.'
                    : 'No test matches that search.'}
            </li>
          )}
          {shown.map((test) => {
            const checked = value.includes(test.id);
            const reason = checked ? null : reasonNot(test);
            return (
              <li key={test.id}>
                <label
                  className={`flex items-center gap-3 px-3 py-2 ${
                    reason ? 'opacity-60' : checked ? 'cursor-pointer bg-primary-50/60' : 'cursor-pointer hover:bg-neutral-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked || packed.has(test.id)}
                    onChange={() => toggle(test)}
                    disabled={disabled || Boolean(reason)}
                    tabIndex={-1}
                    className="h-4 w-4 shrink-0 rounded border-neutral-300 text-primary focus:ring-primary/30"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-neutral-900">{test.name}</span>
                    <span className="block truncate text-[11px] text-neutral-500">
                      {reason ??
                        (isPackage(test)
                          ? `Package of ${test.package_test_ids.length} tests`
                          : [test.code, test.category, test.sample_type].filter(Boolean).join(' · '))}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-bold tabular-nums text-neutral-800">{formatMoney(test.price)}</span>
                </label>
              </li>
            );
          })}
          {matches.length > shown.length && shown.length > 0 && (
            <li className="px-3 py-2 text-center text-[11px] text-neutral-500">
              {matches.length - shown.length} more. Type to narrow them down.
            </li>
          )}
        </ul>
      )}

      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Chosen tests">
          {chosen.map((test) => (
            <li
              key={test.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 py-1 pl-3 pr-1 text-xs font-semibold text-neutral-800"
            >
              <span className="truncate">{test.name}</span>
              <button
                type="button"
                onClick={() => toggle(test)}
                disabled={disabled}
                aria-label={`Remove ${test.name}`}
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-rose-100 hover:text-rose-700"
              >
                <i className="fa-solid fa-xmark text-[10px]" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
