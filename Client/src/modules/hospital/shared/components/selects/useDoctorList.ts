import { doctorQueries } from '@hospital/shared/hooks/hospitalQueries';

/** Shared so a screen that needs the chosen doctor's details reads the same list. */
export function useDoctorList() {
  return doctorQueries.useList({ limit: 200 }).data?.data ?? [];
}
