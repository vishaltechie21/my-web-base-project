import {
  AvatarNameCell,
  StatusDotCell,
  TruncCell,
  type CountChip,
  type RecordColumn,
} from '@shared/components/workbench';
import { ageGenderLabel, DASH, formatDate } from '@hospital/dashboard/components/hospitalFormat';
import type { HmsPatient } from '@hospital/types';

/**
 * What the patient register shows, and how it can be filtered.
 *
 * Kept beside the page rather than inside it so the same columns can be
 * reused by a picker or a report without dragging the whole page along.
 * Columns marked `hiddenByDefault` are still offered in the column chooser —
 * useful to someone, just not to everyone.
 */
export const PATIENT_COLUMNS: RecordColumn<HmsPatient>[] = [
  {
    key: 'uhid',
    header: 'UHID',
    sortable: true,
    width: 110,
    cell: (patient) => (
      <span className="font-mono text-xs font-bold text-primary">{patient.uhid || DASH}</span>
    ),
  },
  {
    // Not sortable on purpose: the only index on full_name is a trigram one,
    // which serves the search box and does nothing for ordering. Offering the
    // arrow here would quietly sort by registration date instead.
    key: 'full_name',
    header: 'Patient',
    cell: (patient) => (
      <AvatarNameCell
        name={patient.full_name || DASH}
        imageUrl={patient.profile_image_url}
        detail={ageGenderLabel(patient)}
      />
    ),
  },
  {
    key: 'mobile',
    header: 'Mobile',
    sortable: true,
    width: 130,
    cell: (patient) => <span className="tabular-nums">{patient.mobile || DASH}</span>,
  },
  {
    key: 'city',
    header: 'City',
    cell: (patient) => <TruncCell value={patient.city} />,
  },
  {
    key: 'blood_group',
    header: 'Blood',
    width: 70,
    cell: (patient) => patient.blood_group || DASH,
  },
  {
    key: 'is_active',
    header: 'Status',
    width: 100,
    cell: (patient) => (
      <StatusDotCell
        label={patient.is_active ? 'Active' : 'Inactive'}
        tone={patient.is_active ? 'success' : 'neutral'}
      />
    ),
  },
  {
    key: 'created_at',
    header: 'Registered',
    sortable: true,
    width: 110,
    cell: (patient) => formatDate(patient.created_at),
  },
  {
    key: 'email',
    header: 'Email',
    hiddenByDefault: true,
    cell: (patient) => <TruncCell value={patient.email} />,
  },
  {
    key: 'state',
    header: 'State',
    hiddenByDefault: true,
    cell: (patient) => <TruncCell value={patient.state} />,
  },
  {
    key: 'insurance_provider',
    header: 'Insurer',
    hiddenByDefault: true,
    cell: (patient) => <TruncCell value={patient.insurance_provider} />,
  },
];

export type PatientChipKey = 'active' | 'inactive' | 'all';

export const PATIENT_CHIPS: CountChip[] = [
  { key: 'active', label: 'Active', dotClass: 'bg-emerald-500' },
  { key: 'inactive', label: 'Inactive', dotClass: 'bg-neutral-400' },
  { key: 'all', label: 'All', dotClass: 'bg-sky-500' },
];

/**
 * The filter each chip stands for, in the shape the list API expects.
 *
 * The server reads `isActive` and treats a missing value as "active only",
 * so the Active chip deliberately sends nothing — and `all` has to be the
 * literal string, not a boolean, because it is a third state rather than a
 * flag.
 */
export function chipFilter(key: PatientChipKey | string): { isActive?: string } {
  if (key === 'inactive') return { isActive: 'false' };
  if (key === 'all') return { isActive: 'all' };
  return {};
}
