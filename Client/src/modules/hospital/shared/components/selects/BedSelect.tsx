import { usePermissions } from '@core/auth/permissions-context';
import { DynamicSelect } from '@shared/components/ui/DynamicSelect';
import BedFormModal from '@hospital/ipd/components/BedFormModal';
import { isAssignable, type HmsBed } from '@hospital/ipd/types';
import type { RecordSelectProps } from './types';

/**
 * The caller passes the beds, because which beds may be chosen differs: admit
 * offers every free bed, transfer leaves out the one the patient is in.
 */
export default function BedSelect({
  beds,
  onChange,
  ...props
}: RecordSelectProps & { beds: HmsBed[]; onChange: (bedId: string) => void }) {
  const canManage = usePermissions().hasPermission('manage_hospital_ipd');

  return (
    <DynamicSelect<HmsBed>
      placeholder="Choose a bed"
      addLabel="Add bed"
      {...props}
      items={beds}
      toOption={(bed) => ({
        label: bed.ward_name ? `${bed.ward_name} / ${bed.bed_number}` : bed.bed_number,
      })}
      onChange={onChange}
      canManage={canManage}
      canSelect={isAssignable}
      renderForm={({ record, onClose, onSaved }) => (
        <BedFormModal isOpen bed={record} onClose={onClose} onSaved={onSaved} />
      )}
    />
  );
}
