import { useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import type { HmsDoctorAvailability } from '@hospital/types';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import FormField from '@shared/components/ui/FormField';
import { formatDate, formatTimeOfDay, todayInputValue, toTimeInputValue } from './doctorFormat';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { leaveSchema } from '@hospital/shared/validation/schemas';

interface LeaveBlocksPanelProps {
  doctorId: string;
  leaves: HmsDoctorAvailability[];
  onChanged: () => Promise<void> | void;
}

interface LeaveDraft {
  start_date: string;
  end_date: string;
  half_day: boolean;
  start_time: string;
  end_time: string;
  reason: string;
}

const INPUT_CLASS =
  'w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

function emptyDraft(): LeaveDraft {
  const today = todayInputValue();
  return {
    start_date: today,
    end_date: today,
    half_day: false,
    start_time: '09:00',
    end_time: '13:00',
    reason: '',
  };
}

/** Leave and ad-hoc blocks: whole days, or a time range for a half day. */
export default function LeaveBlocksPanel({ doctorId, leaves, onChanged }: LeaveBlocksPanelProps) {
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<LeaveDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<HmsDoctorAvailability | null>(null);
  const [deleting, setDeleting] = useState(false);

  const validation = useFormValidation(leaveSchema, {
    'leave-start': draft.start_date,
    'leave-end': draft.end_date,
    halfDay: draft.half_day,
    'leave-start-time': draft.start_time,
    'leave-end-time': draft.end_time,
  }, showForm);

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!validation.validate()) return;
    const endDate = draft.end_date || draft.start_date;

    setSaving(true);
    try {
      await hospitalDoctorApi.addAvailability(doctorId, {
        record_type: 'leave',
        start_date: draft.start_date,
        end_date: endDate,
        start_time: draft.half_day ? draft.start_time : null,
        end_time: draft.half_day ? draft.end_time : null,
        status: 'blocked',
        reason: draft.reason.trim() || null,
      });
      toast.success('Leave block added');
      setDraft(emptyDraft());
      setShowForm(false);
      validation.reset();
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
      toast.success('Leave block removed');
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
      <header className="px-4 py-3 border-b border-neutral-100 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900">
            <i className="fa-solid fa-plane-departure text-[11px] text-primary" aria-hidden="true" />
            <span>Leave &amp; blocks</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Dates the weekly template does not apply. Leave a time range empty to block whole days.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDraft(emptyDraft());
            setShowForm(!showForm);
          }}
          className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 cursor-pointer"
        >
          <i
            className={`fa-solid ${showForm ? 'fa-xmark' : 'fa-plus'} text-[9px]`}
            aria-hidden="true"
          />
          <span>{showForm ? 'Cancel' : 'Add leave'}</span>
        </button>
      </header>

      {showForm && (
        <Form unstyled errors={validation.errors} onSubmit={(event) => void handleAdd(event)} className="px-4 py-3 bg-neutral-50/60 border-b border-neutral-100">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <FormField label="From" htmlFor="leave-start" required>
              <input
                id="leave-start"
                type="date"
                required
                value={draft.start_date}
                onChange={(e) => setDraft({ ...draft, start_date: e.target.value })}
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="To" htmlFor="leave-end" hint="Same day for a single date">
              <input
                id="leave-end"
                type="date"
                value={draft.end_date}
                min={draft.start_date}
                onChange={(e) => setDraft({ ...draft, end_date: e.target.value })}
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Reason" htmlFor="leave-reason" className="col-span-2">
              <input
                id="leave-reason"
                type="text"
                value={draft.reason}
                onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
                placeholder="e.g. Conference, personal leave"
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={draft.half_day}
              onChange={(e) => setDraft({ ...draft, half_day: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-neutral-300 text-primary focus:ring-primary/40"
            />
            <span>Half day — block only part of the day</span>
          </label>

          {draft.half_day && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-2.5">
              <FormField label="Block from" htmlFor="leave-start-time">
                <input
                  id="leave-start-time"
                  type="time"
                  value={draft.start_time}
                  onChange={(e) => setDraft({ ...draft, start_time: e.target.value })}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="Block to" htmlFor="leave-end-time">
                <input
                  id="leave-end-time"
                  type="time"
                  value={draft.end_time}
                  onChange={(e) => setDraft({ ...draft, end_time: e.target.value })}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
          )}

          <div className="flex justify-end mt-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving && <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />}
              <span>Add leave block</span>
            </button>
          </div>
        </Form>
      )}

      {leaves.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-neutral-500">
          No leave or blocks recorded. The weekly template applies on every date.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {leaves.map((leave) => {
            const isHalfDay = Boolean(leave.start_time && leave.end_time);
            return (
              <li key={leave.id} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-900">
                    {formatDate(leave.start_date)}
                    {leave.end_date && leave.end_date !== leave.start_date
                      ? ` – ${formatDate(leave.end_date)}`
                      : ''}
                    <span className="ml-2 inline-flex items-center rounded-full border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">
                      {isHalfDay ? 'Half day' : 'Full day'}
                    </span>
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {isHalfDay
                      ? `${formatTimeOfDay(toTimeInputValue(leave.start_time))} – ${formatTimeOfDay(
                          toTimeInputValue(leave.end_time)
                        )} · `
                      : ''}
                    {leave.reason || 'No reason recorded'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDelete(leave)}
                  aria-label="Remove leave block"
                  className="shrink-0 h-7 w-7 rounded-md border border-neutral-200 bg-white text-neutral-500 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                >
                  <i className="fa-solid fa-trash-can text-[10px]" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Remove this leave block?"
        message="The doctor becomes bookable again on those dates, as far as the weekly template allows."
        confirmLabel="Remove"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
