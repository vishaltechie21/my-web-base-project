import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { hospitalPatientApi } from '@shared/api/hospitalApi';
import type { HmsPatient } from '@hospital/types';

interface PatientPickerProps {
  value: string;
  /** Label for an already-chosen patient, so edit mode does not need a fetch. */
  initialLabel?: string | null;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  onChange: (patientId: string, patient: HmsPatient | null) => void;
}

function patientLabel(patient: HmsPatient): string {
  return `${patient.full_name} · ${patient.uhid}`;
}

/**
 * Type-ahead over the patient register. Patient lists can run to thousands of
 * rows, so this searches the server instead of loading everything into a select.
 */
export default function PatientPicker({
  value,
  initialLabel,
  placeholder = 'Search patient by name, UHID or mobile',
  disabled = false,
  compact = false,
  onChange,
}: PatientPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HmsPatient[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(initialLabel ?? null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedLabel(initialLabel ?? null);
  }, [initialLabel]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  useEffect(() => {
    const term = query.trim();
    if (!open || term.length < 2) {
      setResults([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      const search = async () => {
        setSearching(true);
        try {
          const result = await hospitalPatientApi.list({ search: term, limit: 20 });
          if (!cancelled) setResults(result.data);
        } catch (err) {
          if (!cancelled) {
            setResults([]);
            toast.error(err instanceof Error ? err.message : 'Something went wrong');
          }
        } finally {
          if (!cancelled) setSearching(false);
        }
      };
      void search();
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const inputClass = compact
    ? 'w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary'
    : 'w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

  if (value && selectedLabel) {
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-lg border border-primary-200 bg-primary-50 ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
        }`}
      >
        <span className={`min-w-0 truncate font-semibold text-neutral-900 ${compact ? 'text-xs' : 'text-sm'}`}>
          {selectedLabel}
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setSelectedLabel(null);
            setQuery('');
            setOpen(true);
            onChange('', null);
          }}
          className="shrink-0 px-2 py-0.5 rounded-md border border-primary-200 bg-white text-[11px] font-semibold text-primary hover:bg-primary-50 cursor-pointer disabled:opacity-50"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <input
        type="search"
        value={query}
        disabled={disabled}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className={inputClass}
      />

      {open && query.trim().length >= 2 && (
        <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-lg border border-neutral-200 bg-white shadow-lg divide-y divide-neutral-100">
          {searching ? (
            <p className="px-3 py-3 text-xs text-neutral-500">
              <i className="fa-solid fa-circle-notch fa-spin mr-1.5" aria-hidden="true" />
              Searching patients...
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-xs text-neutral-500">No patient matches that search.</p>
          ) : (
            results.map((patient) => (
              <button
                key={patient.id}
                type="button"
                onClick={() => {
                  setSelectedLabel(patientLabel(patient));
                  setOpen(false);
                  setQuery('');
                  onChange(patient.id, patient);
                }}
                className="w-full text-left px-3 py-2 hover:bg-primary-50 cursor-pointer"
              >
                <span className="block text-xs font-semibold text-neutral-900 truncate">
                  {patient.full_name}
                </span>
                <span className="block text-[11px] text-neutral-500 truncate">
                  {patient.uhid} · {patient.mobile}
                  {patient.computed_age ? ` · ${patient.computed_age} yrs` : ''}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
