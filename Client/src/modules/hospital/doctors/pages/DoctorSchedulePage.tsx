import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import { errorMessage } from '@shared/utils/formatters';
import type { HmsDoctor } from '@hospital/types';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import DoctorScheduleEditor from '@hospital/doctors/components/DoctorScheduleEditor';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';

export default function DoctorSchedulePage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState<HmsDoctor | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    hospitalDoctorApi
      .getById(id)
      .catch((err: unknown) => {
        toast.error(errorMessage(err));
        return null;
      })
      .then((result) => {
        if (cancelled) return;
        setDoctor(result);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl pb-6">
        <Loader embedded label="Loading schedule..." />
      </div>
    );
  }

  if (!doctor) {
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

      <DoctorScheduleEditor doctor={doctor} />
    </div>
  );
}
