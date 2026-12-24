/**
 * Type-ahead patient lookup. Patient lists get long, so this searches the
 * server rather than loading everyone into a `<select>`.
 */
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { hospitalPatientApi } from '@shared/api/hospitalApi';
import type { HmsPatient } from '@hospital/types';
import { errorMessage } from './labFormat';

const DEBOUNCE_MS = 300;

export interface PatientPickerProps {
  value: HmsPatient | null;
  onChange: (patient: HmsPatient | null) => void;
  placeholder?: string;
  disabled?: boolean;
  inputId?: string;
}

export default function PatientPicker({
  value,
  onChange,
  placeholder = 'Search by name, UHID or mobile...',
  disabled = false,
  inputId,
}: PatientPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HmsPatient[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (value) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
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
  }, [query, value]);

  if (value) {
    return (
      <div className="flex items-center gap-2.5 rounded-lg border border-primary-200 bg-primary-50/60 px-3 py-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-primary">
          <i className="fa-solid fa-user text-xs" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-neutral-900">{value.full_name}</p>
          <p className="truncate text-[11px] text-neutral-600">
            {value.uhid}
            {value.mobile ? ` · ${value.mobile}` : ''}
            {value.gender ? ` · ${value.gender}` : ''}
          </p>
        </div>
        {!disabled && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setQuery('');
              setResults([]);
            }}
            className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-neutral-600 transition-colors hover:bg-white hover:text-rose-600"
          >
            Change
          </button>
        )}
      </div>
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
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-8 pr-8 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-neutral-100"
      />
      {searching && (
        <i
          className="fa-solid fa-circle-notch fa-spin absolute right-3 top-1/2 -translate-y-1/2 text-xs text-primary"
          aria-hidden
        />
      )}

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-xl">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-neutral-500">
              {searching ? 'Searching...' : 'No patients matched that search.'}
            </p>
          ) : (
            results.map((patient) => (
              <button
                key={patient.id}
                type="button"
                onClick={() => {
                  onChange(patient);
                  setOpen(false);
                  setQuery('');
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-primary-50"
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

      {query.trim().length > 0 && query.trim().length < 2 && (
        <p className="mt-1 text-[11px] text-neutral-400">Type at least 2 characters to search.</p>
      )}
    </div>
  );
}
