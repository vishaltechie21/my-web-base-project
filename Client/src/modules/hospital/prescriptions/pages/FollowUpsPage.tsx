import { useNavigate } from 'react-router-dom';
import PageHeader from '@shared/components/ui/PageHeader';
import { Button } from '@shared/components/ui';
import FollowUpsTable from '@hospital/prescriptions/components/FollowUpsTable';

export default function FollowUpsPage() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Follow-ups"
        subtitle="Patients whose review date has arrived, including dispensed prescriptions"
        icon="fa-solid fa-calendar-check"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Prescriptions', href: '/hospital/prescriptions' },
          { label: 'Follow-ups' },
        ]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon="fa-solid fa-file-prescription"
            onClick={() => navigate('/hospital/prescriptions')}
          >
            All prescriptions
          </Button>
        }
      />
      <FollowUpsTable />
    </div>
  );
}
