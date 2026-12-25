import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { format } from 'date-fns';
import Loader from '@shared/components/Loader';
import { Button, EmptyState, PageHeader, ScrollableTabs } from '@shared/components/ui';
import { EntryPanel } from '@shared/components/workbench';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import { errorMessage } from '@shared/utils/formatters';
import type { HmsAppointment, HmsDoctor } from '@hospital/types';
import TodayQueueBoard from '@hospital/appointments/components/TodayQueueBoard';
import FollowUpsTable from '@hospital/prescriptions/components/FollowUpsTable';
import PrescriptionFormModal from '@hospital/prescriptions/components/PrescriptionFormModal';
import DoctorScheduleEditor from '@hospital/doctors/components/DoctorScheduleEditor';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';

type Tab = 'patients' | 'followups' | 'schedule';

const TABS = [
  { key: 'patients' as const, label: "Today's Patients", icon: 'fa-solid fa-list-check' },
  { key: 'followups' as const, label: 'Follow-ups', icon: 'fa-solid fa-calendar-plus' },
  { key: 'schedule' as const, label: 'My Schedule', icon: 'fa-solid fa-calendar-days' },
];

/** Where a doctor lands after signing in: their patients, follow-ups and hours. */
export default function MyDayPage() {
  const navigate = useNavigate();
  const [doctor, setDoctor] = useState<HmsDoctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('patients');
  const [prescribeFor, setPrescribeFor] = useState<HmsAppointment | null>(null);

  useEffect(() => {
    let cancelled = false;
    hospitalDoctorApi
      .me()
      .then((result) => !cancelled && setDoctor(result))
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(errorMessage(err));
        toast.error(errorMessage(err));
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <Loader embedded label="Loading your day..." />;

  if (!doctor) {
    return (
      <EmptyState
        icon="fa-user-doctor"
        title={error ? 'Could not load your profile' : 'No doctor profile on this login'}
        description={
          error ??
          'Ask the hospital manager to add your doctor profile. Your patients and schedule will then appear here.'
        }
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl pb-6">
      <PageHeader
        title="My Day"
        subtitle={`${doctorIdentity(doctor).name} · ${format(new Date(), 'EEEE, dd MMM yyyy')}`}
        icon="fa-solid fa-user-doctor"
      />

      <EntryPanel open={prescribeFor !== null}>
        {prescribeFor && (
          <PrescriptionFormModal
            key={prescribeFor.id}
            isOpen
            prescription={null}
            appointment={prescribeFor}
            doctors={[doctor]}
            onClose={() => setPrescribeFor(null)}
            onSaved={() => setPrescribeFor(null)}
          />
        )}
      </EntryPanel>

      <ScrollableTabs tabs={TABS} activeTab={tab} onChange={setTab} sticky={false} className="mb-4" />

      {tab === 'patients' && (
        <TodayQueueBoard
          doctorId={doctor.id}
          renderActions={(appointment) => (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon="fa-solid fa-clock-rotate-left"
                onClick={() => navigate(`/hospital/patients/${appointment.patient_id}`)}
              >
                History
              </Button>
              {(appointment.status === 'in_consultation' || appointment.status === 'completed') && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon="fa-solid fa-file-prescription"
                  onClick={() => setPrescribeFor(appointment)}
                >
                  Prescribe
                </Button>
              )}
            </>
          )}
        />
      )}
      {tab === 'followups' && <FollowUpsTable doctorId={doctor.id} />}
      {tab === 'schedule' && <DoctorScheduleEditor doctor={doctor} />}
    </div>
  );
}
