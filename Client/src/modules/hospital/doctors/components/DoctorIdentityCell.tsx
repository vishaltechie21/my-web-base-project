import type { HmsDoctor } from '@hospital/types';
import { doctorIdentity, initialsOf } from './doctorFormat';

interface DoctorIdentityCellProps {
  doctor: HmsDoctor;
  /** What to show under the name. */
  secondary?: 'specialization' | 'email';
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-16 w-16 text-lg',
};

/**
 * A doctor is a `users` row plus a clinical profile, so every identity value
 * (name, e-mail, avatar) is read from the joined user, never from the doctor row.
 */
export default function DoctorIdentityCell({
  doctor,
  secondary = 'specialization',
  size = 'sm',
}: DoctorIdentityCellProps) {
  const identity = doctorIdentity(doctor);
  const subtitle =
    secondary === 'email'
      ? identity.email || 'No e-mail on file'
      : doctor.specialization || 'No specialization set';

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {identity.image ? (
        <img
          src={identity.image}
          alt=""
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-neutral-200 shrink-0`}
        />
      ) : (
        <span
          className={`${SIZE_CLASSES[size]} rounded-full bg-primary-50 text-primary border border-primary-100 flex items-center justify-center font-bold shrink-0`}
          aria-hidden="true"
        >
          {initialsOf(identity.name)}
        </span>
      )}
      <span className="min-w-0">
        <span className="block font-semibold text-neutral-900 truncate">{identity.name}</span>
        <span className="block text-[11px] text-neutral-500 truncate">{subtitle}</span>
      </span>
    </div>
  );
}
