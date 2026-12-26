import { usePermissions } from '@core/auth/permissions-context';
import { DynamicSelect } from '@shared/components/ui/DynamicSelect';
import WardFormModal from '@hospital/ipd/components/WardFormModal';
import { wardQueries } from '@hospital/ipd/hooks/ipdQueries';
import type { HmsWard } from '@hospital/ipd/types';
import type { RecordSelectProps } from './types';

export default function WardSelect({
  onChange,
  ...props
}: RecordSelectProps & { onChange: (wardId: string) => void }) {
  const canManage = usePermissions().hasPermission('manage_hospital_ipd');
  const wards = wardQueries.useList({ limit: 100, is_active: true }).data?.data ?? [];

  return (
    <DynamicSelect<HmsWard>
      placeholder="Choose a ward"
      addLabel="Add ward"
      {...props}
      items={wards}
      toOption={(ward) => ({ label: ward.name, sublabel: ward.floor ?? undefined })}
      onChange={onChange}
      canManage={canManage}
      renderForm={({ record, onClose, onSaved }) => (
        <WardFormModal isOpen ward={record} onClose={onClose} onSaved={onSaved} />
      )}
    />
  );
}
