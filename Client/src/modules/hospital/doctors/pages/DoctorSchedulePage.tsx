import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import type { HmsDoctor, HmsDoctorAvailability } from '@hospital/types';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import LeaveBlocksPanel from '@hospital/doctors/components/LeaveBlocksPanel';
import SlotPreviewPanel from '@hospital/doctors/components/SlotPreviewPanel';
import WeeklyTemplatePanel from '@hospital/doctors/components/WeeklyTemplatePanel';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';

export default function DoctorSchedulePage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState<HmsDoctor | null>(null);
  const [availability, setAvailability] = useState<HmsDoctorAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  /** Bumped whenever the schedule changes so the slot preview refetches. */
  const [refreshKey, setRefreshKey] = useState(0);

  const loadSchedule = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [doctorResult, availabilityResult] = await Promise.all([
        hospitalDoctorApi.getById(id),
        hospitalDoctorApi.availability(id),
      ]);
      setDoctor(doctorResult);
      setAvailability(availabilityResult);
      setFailed(false);
    } catch (err) {
      setDoctor(null);
      setAvailability([]);
      setFailed(true);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const reloadAvailability = useCallback(async () => {
    if (!id) return;
    try {
      const result = await hospitalDoctorApi.availability(id);
      setAvailability(result);
      setRefreshKey((key) => key + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  }, [id]);

  const recurring = useMemo(
    () => availability.filter((row) => row.record_type === 'recurring'),
    [availability]
  );
  const leaves = useMemo(
    () =>
      availability
        .filter((row) => row.record_type === 'leave')
        .sort((a, b) => (b.start_date ?? '').localeCompare(a.start_date ?? '')),
    [availability]
  );

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl pb-6">
        <Loader embedded label="Loading schedule..." />
      </div>
    );
  }

  if (failed || !doctor) {
    return (
      <div className="mx-auto w-full max-w-6xl pb-6">
        <EmptyState
          icon="fa-calendar-xmark"
          title="Schedule unavailable"
          description="This doctor could not be loaded, so their schedule cannot be shown."
          actionLabel="Back to doctors"
          onAction={() => navigate('/hospital/doctors')}
        />
      </div>
    );
  }

  const identity = doctorIdentity(doctor);

  return (
    <div className="mx-auto w-full max-w-6xl pb-6">
      <PageHeader
        title={`${identity.name} — schedule`}
        subtitle={`${doctor.specialization || 'No specialization set'} · ${
          doctor.default_slot_minutes
        } min default slot`}
        icon="fa-solid fa-calendar-days"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Doctors', href: '/hospital/doctors' },
          { label: identity.name, href: `/hospital/doctors/${doctor.id}` },
          { label: 'Schedule' },
        ]}
        actions={
          <Link
            to={`/hospital/doctors/${doctor.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
          >
            <i className="fa-solid fa-user-doctor text-[11px]" aria-hidden="true" />
            <span>Back to profile</span>
          </Link>
        }
      />

      {!doctor.is_active && (
        <p
          role="status"
          className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
        >
          <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true" />
          <span>
            This doctor is inactive, so the slot preview stays empty no matter what the weekly
            template says. Reactivate the profile to make them bookable again.
          </span>
        </p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <WeeklyTemplatePanel
          doctorId={doctor.id}
          windows={recurring}
          defaultSlotMinutes={doctor.default_slot_minutes}
          onChanged={reloadAvailability}
        />
        <LeaveBlocksPanel doctorId={doctor.id} leaves={leaves} onChanged={reloadAvailability} />
      </div>

      <div className="mt-4">
        <SlotPreviewPanel doctorId={doctor.id} refreshKey={refreshKey} />
      </div>
    </div>
  );
}
