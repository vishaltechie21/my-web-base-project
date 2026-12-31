import { useState } from 'react';
import { toast } from 'react-toastify';
import StaffLoginForm, { type StaffLoginFormProps } from '@shared/components/staffLogins/StaffLoginForm';
import ClinicalProfileFields from '@hospital/doctors/components/ClinicalProfileFields';
import { clinicalFormToPayload, EMPTY_CLINICAL_FORM } from '@hospital/doctors/components/clinicalProfileForm';

/** A new doctor also gets the profile that appointments and prescriptions need. */
export default function HospitalStaffLoginForm(props: StaffLoginFormProps) {
  const [clinical, setClinical] = useState(EMPTY_CLINICAL_FORM);

  return (
    <StaffLoginForm
      {...props}
      special={{
        role: 'doctor',
        lockedHint: 'A doctor login keeps its role',
        fields: (saving) => (
          <section className="space-y-3 border-t border-neutral-200 pt-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Doctor profile</h3>
            <ClinicalProfileFields value={clinical} onChange={setClinical} idPrefix="staff-doctor" disabled={saving} />
          </section>
        ),
        payload: () => {
          const profile = clinicalFormToPayload(clinical);
          if (profile.ok) return { doctor: profile.payload };
          toast.error(profile.error);
          return null;
        },
      }}
    />
  );
}
