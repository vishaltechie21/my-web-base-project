import { useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import { DynamicSelect, type DynamicSelectFormProps } from '@shared/components/ui/DynamicSelect';
import AddDoctorModal from '@hospital/doctors/components/AddDoctorModal';
import EditDoctorModal from '@hospital/doctors/components/EditDoctorModal';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';
import { doctorQueries } from '@hospital/shared/hooks/hospitalQueries';
import type { HmsDoctor } from '@hospital/types';
import type { RecordSelectProps } from './types';
import { useDoctorList } from './useDoctorList';

function DoctorForm({ record, onClose, onSaved }: DynamicSelectFormProps<HmsDoctor>) {
  const client = useQueryClient();
  const doctors = useDoctorList();
  const saved = (doctor: HmsDoctor) => {
    void client.invalidateQueries({ queryKey: doctorQueries.keys.all });
    onSaved(doctor);
  };

  return record ? (
    <EditDoctorModal doctor={record} onClose={onClose} onSaved={saved} />
  ) : (
    <AddDoctorModal
      isOpen
      existingDoctorUserIds={doctors.map((doctor) => doctor.user_id)}
      onClose={onClose}
      onCreated={saved}
    />
  );
}

export default function DoctorSelect({
  onChange,
  valueKey = 'id',
  restrictTo,
  ...props
}: RecordSelectProps & {
  onChange: (value: string) => void;
  /** A department head is stored as a user id, everything else as a doctor id. */
  valueKey?: 'id' | 'user_id';
  /** Offer only these doctor ids, e.g. a doctor prescribing for themselves. */
  restrictTo?: string[];
}) {
  const canManage = usePermissions().hasPermission('manage_hospital_doctors');
  const doctors = useDoctorList();

  return (
    <DynamicSelect<HmsDoctor>
      placeholder="Select a doctor"
      addLabel="Add doctor"
      {...props}
      items={restrictTo ? doctors.filter((doctor) => restrictTo.includes(doctor.id)) : doctors}
      getValue={(doctor) => doctor[valueKey]}
      toOption={(doctor) => ({
        label: doctorIdentity(doctor).name,
        sublabel: doctor.specialization || doctor.department?.name || undefined,
      })}
      onChange={onChange}
      canManage={canManage}
      renderForm={(form) => <DoctorForm {...form} />}
    />
  );
}
