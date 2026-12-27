import { useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import { DynamicSelect, type DynamicSelectFormProps } from '@shared/components/ui/DynamicSelect';
import DepartmentFormModal from '@hospital/departments/components/DepartmentFormModal';
import { departmentQueries } from '@hospital/shared/hooks/hospitalQueries';
import type { HmsDepartment } from '@hospital/types';
import type { RecordSelectProps } from './types';

function DepartmentForm({ record, onClose, onSaved }: DynamicSelectFormProps<HmsDepartment>) {
  const client = useQueryClient();
  return (
    <DepartmentFormModal
      isOpen
      department={record}
      onClose={onClose}
      onSaved={(saved) => {
        void client.invalidateQueries({ queryKey: departmentQueries.keys.all });
        onSaved(saved);
      }}
    />
  );
}

export default function DepartmentSelect({
  onChange,
  ...props
}: RecordSelectProps & { onChange: (departmentId: string) => void }) {
  const canManage = usePermissions().hasPermission('manage_hospital_departments');
  const departments = departmentQueries.useList({ limit: 100 }).data?.data ?? [];

  return (
    <DynamicSelect<HmsDepartment>
      placeholder="Select a department"
      addLabel="Add department"
      {...props}
      items={departments}
      toOption={(department) => ({ label: department.name, sublabel: department.code ?? undefined })}
      onChange={onChange}
      canManage={canManage}
      renderForm={(form) => <DepartmentForm {...form} />}
    />
  );
}
