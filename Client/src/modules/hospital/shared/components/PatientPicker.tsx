import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { hospitalPatientApi } from '@shared/api/hospitalApi';
import { Button } from '@shared/components/ui';
import { cn } from '@shared/utils/cn';
import { errorMessage } from '@shared/utils/errorMessage';
import type { HmsPatient } from '@hospital/types';
import { usePermissions } from '@core/auth/permissions-context';
import { FormSurfaceContext } from '@shared/components/ui/form-surface';
import PatientFormModal from '@hospital/patients/components/PatientFormModal';

/**
 * Type-ahead patient lookup — the one copy.
 *
 * This replaces three near-identical pickers (lab, pharmacy, prescriptions)
 * that had drifted apart: two took a patient object, the third took an id plus
 * a label so an edit form would not have to fetch. `value` accepts either, so
 * both callers keep working, and `onChange` always hands back the whole
 * patient — an id is one property away, a patient is not.
 *
 * Patient lists get long, so this searches the server rather than loading
 * everyone into a `<select>`.
 */

const DEBOUNCE_MS = 300;
const MIN_QUERY = 2;

export interface PatientPickerProps {
  /** The chosen patient, or just its id when that is all the caller holds. */
  value: HmsPatient | string | null;
  /** Shown when `value` is an id and the patient has not been fetched. */
  initialLabel?: string | null;
  onChange: (patient: HmsPatient | null) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Slimmer chip and input, for filter bars rather than forms. */
  compact?: boolean;
  inputId?: string;
}

export default function PatientPicker({
  value,
  initialLabel,
  onChange,
  placeholder = 'Search by name, UHID or mobile...',
  disabled = false,
  compact = false,
  inputId,
}: PatientPickerProps) {
  // Filter bars only look patients up; forms can also register and correct them.
  const canManage = usePermissions().hasPermission('manage_hospital_patients') && !compact;
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HmsPatient[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  /** In a filter bar the list is wider than the box, so it opens towards the middle of the page. */
  const [alignRight, setAlignRight] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useRef(`patient-picker-${Math.random().toString(36).slice(2, 9)}`);

  // `value` is either the patient, an id, or nothing.
  const selected = typeof value === 'object' && value !== null ? value : null;
  const selectedId = selected?.id ?? (typeof value === 'string' ? value : '');
  const hasSelection = Boolean(selectedId);

  const close = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [close]);

  useEffect(() => {
    if (hasSelection) return;
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY) {
      setResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      hospitalPatientApi
        .list({ search: trimmed, limit: 8 })
        .then((result) => {
          if (cancelled) return;
          setResults(result?.data ?? []);
          setActiveIndex(-1);
          setAlignRight((containerRef.current?.getBoundingClientRect().left ?? 0) > window.innerWidth / 2);
          setOpen(true);
        })
        .catch((err: unknown) => {
          if (!cancelled) toast.error(errorMessage(err));
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, hasSelection]);

  const choose = (patient: HmsPatient) => {
    onChange(patient);
    setQuery('');
    close();
  };

  const clear = () => {
    onChange(null);
    setQuery('');
    setResults([]);
    close();
  };

  /** Arrow keys, Enter and Escape — a type-ahead that needs the mouse is broken. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (!open || results.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1));
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      const patient = results[activeIndex];
      if (patient) {
        event.preventDefault();
        choose(patient);
      }
    }
  };

  const modal = editing && (
    // Keeps the modal's submit out of the form this picker sits in.
    <div className="contents" onSubmit={(event) => event.stopPropagation()}>
      <FormSurfaceContext.Provider value="dialog">
        <PatientFormModal
          patientId={editing.id}
          onClose={() => setEditing(null)}
          onSaved={(patient) => {
            setEditing(null);
            choose(patient);
          }}
        />
      </FormSurfaceContext.Provider>
    </div>
  );

  if (hasSelection) {
    const label = selected
      ? selected.full_name
      : (initialLabel ?? 'Selected patient');
    const detail = selected
      ? [selected.uhid, selected.mobile, selected.gender].filter(Boolean).join(' · ')
      : null;

    return (
      <div
        className={cn(
          'flex items-center rounded-lg border border-primary-200 bg-primary-50/60',
          compact
            ? 'h-9 gap-1.5 pl-2 pr-1 max-sm:h-11 pointer-coarse:h-11'
            : 'flex-wrap gap-x-2.5 gap-y-1 px-3 py-2'
        )}
      >
        <div
          className={cn(
            'flex shrink-0 items-center justify-center rounded-full bg-white text-primary',
            compact ? 'hidden' : 'h-8 w-8'
          )}
        >
          <i className="fa-solid fa-user text-[10px]" aria-hidden />
        </div>
        {/* The basis makes the buttons wrap below before the name gets squeezed. */}
        <div
          className={cn('min-w-0', compact ? 'flex-1' : 'flex-[1_1_11rem]')}
          title={compact ? [label, detail].filter(Boolean).join(' · ') : undefined}
        >
          <p
            className={cn(
              'font-bold text-neutral-900',
              compact ? 'truncate text-xs' : 'break-words text-sm'
            )}
          >
            {label}
          </p>
          {detail && !compact && <p className="break-words text-[11px] text-neutral-600">{detail}</p>}
        </div>
        {!disabled && (
          <div className="ml-auto flex shrink-0 items-center">
            {canManage && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setEditing({ id: selectedId })}
              >
                Edit
              </Button>
            )}
            {compact ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                iconOnly
                icon="fa-solid fa-xmark"
                aria-label="Clear patient"
                onClick={clear}
              />
            ) : (
              <Button type="button" variant="ghost" size="xs" onClick={clear}>
                Change
              </Button>
            )}
          </div>
        )}
        {modal}
      </div>
    );
  }

  const tooShort = query.trim().length > 0 && query.trim().length < MIN_QUERY;

  return (
    <div ref={containerRef}>
      <div className="relative">
        <i
          className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400"
          aria-hidden
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId.current}
          aria-autocomplete="list"
          aria-activedescendant={
            activeIndex >= 0 ? `${listboxId.current}-${activeIndex}` : undefined
          }
          value={query}
          disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className={cn(
            'w-full rounded-lg border border-neutral-300 bg-white pl-8 text-neutral-800 placeholder-neutral-400 transition-colors',
            'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
            'disabled:cursor-not-allowed disabled:bg-neutral-100',
            compact ? 'h-9 pr-2 text-xs' : 'h-10 pr-8 text-sm'
          )}
        />
        {searching && (
          <i
            className="fa-solid fa-circle-notch fa-spin absolute right-3 top-1/2 -translate-y-1/2 text-xs text-primary"
            aria-hidden
          />
        )}

        {open && (
          <div
            id={listboxId.current}
            role="listbox"
            className={cn(
              'absolute top-full z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-xl',
              compact && 'min-w-64',
              alignRight ? 'right-0' : 'left-0'
            )}
          >
            {results.length === 0 ? (
              <p className="px-3 py-2.5 text-xs text-neutral-500">
                {searching ? 'Searching…' : 'No patients matched that search.'}
              </p>
            ) : (
              results.map((patient, index) => (
                <button
                  key={patient.id}
                  id={`${listboxId.current}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(patient)}
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors',
                    index === activeIndex ? 'bg-primary-50' : 'hover:bg-primary-50'
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[11px] font-bold text-neutral-600">
                    {patient.full_name?.charAt(0).toUpperCase() || '?'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-neutral-900">
                      {patient.full_name}
                    </span>
                    <span className="block truncate text-[11px] text-neutral-500">
                      {patient.uhid}
                      {patient.mobile ? ` · ${patient.mobile}` : ''}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {tooShort && !compact && (
        <p className="mt-1 text-[11px] text-neutral-400">
          Type at least {MIN_QUERY} characters to search.
        </p>
      )}
      {!disabled && canManage && (
        <button
          type="button"
          onClick={() => setEditing({ id: null })}
          className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-primary-700 hover:bg-primary/10"
        >
          <i className="fa-solid fa-plus text-[10px]" aria-hidden />
          New patient
        </button>
      )}
      {modal}
    </div>
  );
}
