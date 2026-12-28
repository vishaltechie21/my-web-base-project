/** Finds a prescription by its number or the patient, and hands back the whole of it. */
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { Input } from '@shared/components/ui';
import { hospitalPrescriptionApi } from '@shared/api/hospitalApi';
import type { HmsPrescription } from '@hospital/types';
import { errorMessage, formatDate } from './pharmacyFormat';

const SEARCH_DEBOUNCE_MS = 350;

export default function PrescriptionPicker({
  inputId,
  onPick,
}: {
  inputId?: string;
  onPick: (prescription: HmsPrescription) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HmsPrescription[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const wanted = query.trim();
    if (wanted.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setBusy(true);
      hospitalPrescriptionApi
        .list({ search: wanted, limit: 8, sortBy: 'prescribed_on', sortOrder: 'desc' })
        .then((result) => {
          if (!cancelled) setResults(result?.data ?? []);
        })
        .catch((err: unknown) => {
          if (!cancelled) toast.error(errorMessage(err));
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const pick = async (id: string) => {
    setBusy(true);
    try {
      onPick(await hospitalPrescriptionApi.getById(id));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Input
        id={inputId}
        icon="fa-solid fa-magnifying-glass"
        trailing={busy ? <i className="fa-solid fa-circle-notch fa-spin text-primary" aria-label="Searching" /> : undefined}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Name, UHID, mobile or prescription no."
        autoComplete="off"
      />
      {results.length > 0 && (
        <ul className="mt-2 max-h-56 divide-y divide-neutral-100 overflow-y-auto rounded-lg border border-neutral-200">
          {results.map((result) => (
            <li key={result.id}>
              <button
                type="button"
                onClick={() => void pick(result.id)}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-primary-50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-neutral-900">
                    {result.prescription_no}
                    <span className="ml-2 font-normal text-neutral-600">{result.patient_name || ''}</span>
                  </span>
                  <span className="block truncate text-[11px] text-neutral-500">
                    {[result.doctor_name, formatDate(result.prescribed_on)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-600">
                  {result.status}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
