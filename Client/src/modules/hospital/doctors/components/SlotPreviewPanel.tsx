import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import type { HmsConsultationMode, HmsSlot } from '@hospital/types';
import EmptyState from '@shared/components/ui/EmptyState';
import { formatDate, todayInputValue } from './doctorFormat';
import { format, isValid, parseISO } from 'date-fns';

interface SlotPreviewPanelProps {
  doctorId: string;
  /** Bumped by the parent after a template or leave change, to refetch. */
  refreshKey: number;
}

const MODE_SHORT: Record<HmsConsultationMode, string> = {
  opd: 'OPD',
  online: 'Online',
  both: 'OPD/Online',
};

function slotTime(value: string): string {
  const parsed = parseISO(value);
  return isValid(parsed) ? format(parsed, 'hh:mm a') : '—';
}

/**
 * Shows what the template and the leave blocks actually produce for one date,
 * which is the only honest way to check a schedule before patients book into it.
 */
export default function SlotPreviewPanel({ doctorId, refreshKey }: SlotPreviewPanelProps) {
  const [date, setDate] = useState(todayInputValue);
  const [slots, setSlots] = useState<HmsSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const loadSlots = useCallback(async () => {
    if (!doctorId || !date) return;
    setLoading(true);
    try {
      const result = await hospitalDoctorApi.slots(doctorId, date);
      setSlots(result);
      setLoaded(true);
    } catch (err) {
      setSlots([]);
      setLoaded(true);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [doctorId, date]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots, refreshKey]);

  const availableCount = slots.filter((slot) => slot.is_available).length;
  const bookedCount = slots.length - availableCount;

  return (
    <section className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs overflow-hidden">
      <header className="px-4 py-3 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900">
            <i className="fa-solid fa-table-cells text-[11px] text-primary" aria-hidden="true" />
            <span>Slot preview</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Bookable slots for {formatDate(date)} after leave blocks and existing appointments.
          </p>
        </div>

        <div className="flex items-end gap-2 shrink-0">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-neutral-700">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </label>
          <button
            type="button"
            onClick={() => void loadSlots()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 cursor-pointer disabled:opacity-50"
          >
            <i
              className={`fa-solid fa-rotate text-[10px] ${loading ? 'fa-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {slots.length > 0 && (
        <div className="px-4 py-2.5 flex flex-wrap items-center gap-4 border-b border-neutral-100 bg-neutral-50/60">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-700">
            <span
              className="h-2.5 w-2.5 rounded-sm border border-emerald-300 bg-emerald-50"
              aria-hidden="true"
            />
            <span>{availableCount} available</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-700">
            <span
              className="h-2.5 w-2.5 rounded-sm border border-neutral-300 bg-neutral-200"
              aria-hidden="true"
            />
            <span>{bookedCount} booked</span>
          </span>
        </div>
      )}

      <div className="p-4">
        {loading ? (
          <p className="py-6 text-center text-xs text-neutral-500">
            <i className="fa-solid fa-circle-notch fa-spin mr-1.5" aria-hidden="true" />
            Generating slots...
          </p>
        ) : slots.length === 0 ? (
          <EmptyState
            compact
            icon="fa-calendar-xmark"
            title={loaded ? 'No slots on this date' : 'Pick a date to preview slots'}
            description={
              loaded
                ? 'Either no weekly window covers this weekday, or the whole day is blocked by leave.'
                : undefined
            }
          />
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2">
            {slots.map((slot) => (
              <li
                key={`${slot.start_at}-${slot.availability_id ?? 'none'}`}
                className={`rounded-lg border px-2.5 py-2 text-center ${
                  slot.is_available
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-neutral-200 bg-neutral-100 text-neutral-500'
                }`}
              >
                <p
                  className={`text-xs font-bold tabular-nums ${
                    slot.is_available ? '' : 'line-through'
                  }`}
                >
                  {slotTime(slot.start_at)}
                </p>
                <p className="text-[10px] mt-0.5">
                  {slot.slot_minutes} min · {MODE_SHORT[slot.consultation_mode]}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wide mt-0.5">
                  {slot.is_available ? 'Available' : 'Booked'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
