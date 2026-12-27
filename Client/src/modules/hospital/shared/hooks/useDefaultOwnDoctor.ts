import { useEffect, useRef } from 'react';
import { usePermissions } from '@core/auth/permissions-context';
import { useDoctorList } from '@hospital/shared/components/selects/useDoctorList';

/**
 * When a doctor opens a blank form, fills in their own name as the doctor.
 * Runs once per opening, so a later choice (even "Not recorded") is kept.
 * Anyone who is not a doctor gets no default.
 *
 * Call it after the effect that resets the form, or the reset wins.
 */
export function useDefaultOwnDoctor(active: boolean, apply: (doctorId: string) => void) {
  const userId = usePermissions().user?.id;
  const ownDoctorId = useDoctorList().find((doctor) => doctor.user_id === userId)?.id;

  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });

  useEffect(() => {
    if (active && ownDoctorId) applyRef.current(ownDoctorId);
  }, [active, ownDoctorId]);
}
