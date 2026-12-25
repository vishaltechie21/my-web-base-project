import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import EmptyState from '@shared/components/ui/EmptyState';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import { errorMessage } from '@shared/utils/formatters';
import type { HmsDoctor, HmsDoctorAvailability } from '@hospital/types';
import LeaveBlocksPanel from './LeaveBlocksPanel';
import SlotPreviewPanel from './SlotPreviewPanel';
import WeeklyTemplatePanel from './WeeklyTemplatePanel';

/** A doctor's weekly hours, leave and the bookable slots they add up to. */
export default function DoctorScheduleEditor({ doctor }: { doctor: HmsDoctor }) {
  const [availability, setAvailability] = useState<HmsDoctorAvailability[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** Bumped whenever the schedule changes so the slot preview refetches. */
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    try {
      setAvailability(await hospitalDoctorApi.availability(doctor.id));
      setFailed(false);
      setRefreshKey((key) => key + 1);
    } catch (err) {
      setFailed(true);
      toast.error(errorMessage(err));
    }
  }, [doctor.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const recurring = useMemo(
    () => (availability ?? []).filter((row) => row.record_type === 'recurring'),
    [availability]
  );
  const leaves = useMemo(
    () =>
      (availability ?? [])
        .filter((row) => row.record_type === 'leave')
        .sort((a, b) => (b.start_date ?? '').localeCompare(a.start_date ?? '')),
    [availability]
  );

  if (!availability) {
    return failed ? (
      <EmptyState
        icon="fa-calendar-xmark"
        title="Could not load the schedule"
        actionLabel="Try again"
        onAction={() => void load()}
      />
    ) : (
      <Loader embedded label="Loading schedule..." />
    );
  }

  return (
    <div className="space-y-4">
      {!doctor.is_active && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
        >
          <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true" />
          <span>
            This doctor is inactive, so the slot preview stays empty no matter what the weekly
            template says. Reactivate the profile to make them bookable again.
          </span>
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <WeeklyTemplatePanel
          doctorId={doctor.id}
          windows={recurring}
          defaultSlotMinutes={doctor.default_slot_minutes}
          onChanged={load}
        />
        <LeaveBlocksPanel doctorId={doctor.id} leaves={leaves} onChanged={load} />
      </div>

      <SlotPreviewPanel doctorId={doctor.id} refreshKey={refreshKey} />
    </div>
  );
}
