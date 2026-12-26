import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import type { HmsConsultationMode, HmsDoctorAvailability } from '@hospital/types';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import FormField from '@shared/components/ui/FormField';
import { DAY_NAMES, formatTimeOfDay, toTimeInputValue } from './doctorFormat';
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';

interface WeeklyTemplatePanelProps {
  doctorId: string;
  windows: HmsDoctorAvailability[];
  defaultSlotMinutes: number;
  onChanged: () => Promise<void> | void;
}

interface WindowDraft {
  start_time: string;
  end_time: string;
  slot_minutes: string;
  consultation_mode: HmsConsultationMode;
  max_patients: string;
  location: string;
}

const MODE_LABELS: Record<HmsConsultationMode, string> = {
  opd: 'In clinic (OPD)',
  online: 'Online',
  both: 'OPD + online',
};

const INPUT_CLASS =
  'w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

function makeDraft(defaultSlotMinutes: number): WindowDraft {
  return {
    start_time: '09:00',
    end_time: '13:00',
    slot_minutes: String(defaultSlotMinutes),
    consultation_mode: 'opd',
    max_patients: '1',
    location: '',
  };
}

function minutesOf(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * The recurring half of a doctor schedule: one row per weekday, each holding
 * any number of time windows that repeat every week.
 */
export default function WeeklyTemplatePanel({
  doctorId,
  windows,
  defaultSlotMinutes,
  onChanged,
}: WeeklyTemplatePanelProps) {
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [draft, setDraft] = useState<WindowDraft>(() => makeDraft(defaultSlotMinutes));
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<HmsDoctorAvailability | null>(null);
  const [deleting, setDeleting] = useState(false);

  const windowsByDay = useMemo(() => {
    const grouped = new Map<number, HmsDoctorAvailability[]>();
    for (let day = 0; day < 7; day += 1) grouped.set(day, []);
    for (const row of windows) {
      if (row.day_of_week === null) continue;
      const bucket = grouped.get(row.day_of_week);
      if (bucket) bucket.push(row);
    }
    for (const bucket of grouped.values()) {
      bucket.sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));
    }
    return grouped;
  }, [windows]);

  const openDayForm = (day: number) => {
    setDraft(makeDraft(defaultSlotMinutes));
    setOpenDay(day);
  };

  const handleAdd = async (event: FormEvent<HTMLFormElement>, day: number) => {
    event.preventDefault();

    const start = minutesOf(draft.start_time);
    const end = minutesOf(draft.end_time);
    if (start === null || end === null) {
      toast.error('Enter both a start and an end time');
      return;
    }
    if (end <= start) {
      toast.error('End time must be later than start time');
      return;
    }

    const slotMinutes = Number(draft.slot_minutes);
    if (!Number.isInteger(slotMinutes) || slotMinutes < 5 || slotMinutes > 240) {
      toast.error('Slot length must be a whole number between 5 and 240 minutes');
      return;
    }

    const maxPatients = Number(draft.max_patients);
    if (!Number.isInteger(maxPatients) || maxPatients < 1 || maxPatients > 1000) {
      toast.error('Patients per slot must be a whole number between 1 and 1000');
      return;
    }

    setSaving(true);
    try {
      await hospitalDoctorApi.addAvailability(doctorId, {
        record_type: 'recurring',
        day_of_week: day,
        start_time: draft.start_time,
        end_time: draft.end_time,
        slot_minutes: slotMinutes,
        consultation_mode: draft.consultation_mode,
        max_patients: maxPatients,
        location: draft.location.trim() || null,
      });
      toast.success(`${DAY_NAMES[day]} window added`);
      setOpenDay(null);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await hospitalDoctorApi.removeAvailability(pendingDelete.id);
      toast.success('Window removed');
      setPendingDelete(null);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs overflow-hidden">
      <header className="px-4 py-3 border-b border-neutral-100">
        <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900">
          <i className="fa-solid fa-repeat text-[11px] text-primary" aria-hidden="true" />
          <span>Weekly template</span>
        </h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Recurring consulting windows. These repeat every week until a leave block or a booking
          takes the time.
        </p>
      </header>

      <div className="divide-y divide-neutral-100">
        {DAY_NAMES.map((dayName, day) => {
          const dayWindows = windowsByDay.get(day) ?? [];
          const isFormOpen = openDay === day;

          return (
            <div key={dayName} className="px-4 py-3">
              <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                <div className="sm:w-28 shrink-0 flex items-center justify-between sm:block">
                  <p className="text-xs font-bold text-neutral-800">{dayName}</p>
                  <p className="text-[11px] text-neutral-400">
                    {dayWindows.length === 0
                      ? 'Not available'
                      : `${dayWindows.length} window${dayWindows.length === 1 ? '' : 's'}`}
                  </p>
                </div>

                <div className="flex-1 min-w-0">
                  {dayWindows.length === 0 ? (
                    <p className="text-xs text-neutral-400">No consulting hours set.</p>
                  ) : (
                    <ul className="flex flex-wrap gap-2">
                      {dayWindows.map((row) => (
                        <li
                          key={row.id}
                          className="group flex items-center gap-2 rounded-lg border border-primary-100 bg-primary-50/60 px-2.5 py-1.5"
                        >
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-neutral-900 tabular-nums whitespace-nowrap">
                              {formatTimeOfDay(toTimeInputValue(row.start_time))} –{' '}
                              {formatTimeOfDay(toTimeInputValue(row.end_time))}
                            </span>
                            <span className="block text-[10px] text-neutral-600">
                              {row.slot_minutes ?? defaultSlotMinutes} min ·{' '}
                              {MODE_LABELS[row.consultation_mode]} · {row.max_patients}/slot
                              {row.location ? ` · ${row.location}` : ''}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(row)}
                            aria-label={`Remove ${dayName} window`}
                            className="shrink-0 h-6 w-6 rounded-md text-neutral-400 hover:text-rose-600 hover:bg-white cursor-pointer"
                          >
                            <i className="fa-solid fa-xmark text-[11px]" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => (isFormOpen ? setOpenDay(null) : openDayForm(day))}
                  className="shrink-0 self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 cursor-pointer"
                >
                  <i
                    className={`fa-solid ${isFormOpen ? 'fa-xmark' : 'fa-plus'} text-[9px]`}
                    aria-hidden="true"
                  />
                  <span>{isFormOpen ? 'Cancel' : 'Add window'}</span>
                </button>
              </div>

              {isFormOpen && (
                <form
                  onSubmit={(event) => void handleAdd(event, day)}
                  className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50/60 p-3"
                >
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
                    <FormField label="From" htmlFor={`start-${day}`}>
                      <input
                        id={`start-${day}`}
                        type="time"
                        required
                        value={draft.start_time}
                        onChange={(e) => setDraft({ ...draft, start_time: e.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                    <FormField label="To" htmlFor={`end-${day}`}>
                      <input
                        id={`end-${day}`}
                        type="time"
                        required
                        value={draft.end_time}
                        onChange={(e) => setDraft({ ...draft, end_time: e.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                    <FormField label="Slot (min)" htmlFor={`slot-${day}`}>
                      <input
                        id={`slot-${day}`}
                        type="number"
                        min={5}
                        max={240}
                        required
                        value={draft.slot_minutes}
                        onChange={(e) => setDraft({ ...draft, slot_minutes: e.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                    <FormField label="Mode" htmlFor={`mode-${day}`}>
                      <CreatableSelect
                        id={`mode-${day}`}
                        size="md"
                        value={draft.consultation_mode}
                        onChange={(value) =>
                          setDraft({ ...draft, consultation_mode: value as HmsConsultationMode })
                        }
                        options={[
                          { value: 'opd', label: 'In clinic (OPD)' },
                          { value: 'online', label: 'Online' },
                          { value: 'both', label: 'OPD + online' },
                        ]}
                      />
                    </FormField>
                    <FormField label="Per slot" htmlFor={`max-${day}`}>
                      <input
                        id={`max-${day}`}
                        type="number"
                        min={1}
                        max={1000}
                        required
                        value={draft.max_patients}
                        onChange={(e) => setDraft({ ...draft, max_patients: e.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                    <FormField label="Room / location" htmlFor={`location-${day}`}>
                      <input
                        id={`location-${day}`}
                        type="text"
                        value={draft.location}
                        onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                        placeholder="Optional"
                        className={INPUT_CLASS}
                      />
                    </FormField>
                  </div>

                  <div className="flex justify-end mt-3">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {saving && (
                        <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
                      )}
                      <span>Add {dayName} window</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Remove this window?"
        message="Slots generated from this window stop appearing. Appointments already booked inside it are not cancelled."
        confirmLabel="Remove"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
