import { usePermissions } from '@core/auth/permissions-context';
import { DynamicSelect } from '@shared/components/ui/DynamicSelect';
import type { HmsSupplier } from '@hospital/types';
import type { RecordSelectProps } from '@hospital/shared/components/selects/types';
import SupplierFormModal from './SupplierFormModal';
import { useSuppliers } from './supplierQueries';

export default function SupplierSelect({ onChange, ...props }: RecordSelectProps & { onChange: (supplierId: string) => void }) {
  const canManage = usePermissions().hasPermission('manage_hospital_pharmacy');
  const query = useSuppliers();
  return (
    <DynamicSelect<HmsSupplier>
      placeholder={query.isPending ? 'Loading suppliers...' : 'Choose the supplier'}
      addLabel="Add supplier"
      {...props}
      items={(query.data ?? []).filter((supplier) => supplier.is_active || supplier.id === props.value)}
      toOption={(supplier) => ({ label: supplier.name, sublabel: supplier.phone ?? undefined })}
      onChange={onChange}
      canManage={canManage}
      renderForm={({ record, onClose, onSaved }) => <SupplierFormModal supplier={record} onClose={onClose} onSaved={onSaved} />}
    />
  );
}
