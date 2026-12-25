import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { usePermissions } from '@core/auth/permissions-context';
import PageHeader from '@shared/components/ui/PageHeader';
import { Button } from '@shared/components/ui';
import TodayQueueBoard from '@hospital/appointments/components/TodayQueueBoard';

/** Everyone booked for today, across all doctors. */
export default function TodayQueuePage() {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();

  return (
    <div className="mx-auto w-full max-w-5xl pb-6">
      <PageHeader
        title="Today's Queue"
        subtitle={format(new Date(), 'EEEE, dd MMM yyyy')}
        icon="fa-solid fa-list-check"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Appointments', href: '/hospital/appointments' },
          { label: 'Today' },
        ]}
        actions={
          hasPermission('manage_hospital_appointments') && (
            <Button
              variant="primary"
              size="sm"
              icon="fa-solid fa-calendar-plus"
              onClick={() => navigate('/hospital/appointments?mode=entry')}
            >
              Book Appointment
            </Button>
          )
        }
      />
      <TodayQueueBoard />
    </div>
  );
}
