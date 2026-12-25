import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';

/**
 * The identity strip at the top of an entry form: who this record is, its
 * code, and the few derived figures worth seeing before you edit anything
 * (in the reference: joining date and length of service).
 *
 * The stats are read-only by design. Anything editable belongs in a field
 * below, not up here where it reads as a summary.
 */
export interface EntryBannerStat {
  label: string;
  value: ReactNode;
}

export interface EntryBannerProps {
  /** Shown inside the avatar when there is no image. */
  initials?: string;
  imageUrl?: string | null;
  /** Primary line — the record's name, or a placeholder while it is new. */
  title?: ReactNode;
  /** The record code, e.g. a UHID. */
  code?: ReactNode;
  stats?: EntryBannerStat[];
  /** Fired when the avatar is clicked, for a photo upload. */
  onAvatarClick?: () => void;
  className?: string;
}

export function EntryBanner({
  initials,
  imageUrl,
  title,
  code,
  stats = [],
  onAvatarClick,
  className,
}: EntryBannerProps) {
  const avatar = (
    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-base font-bold text-white">
      {imageUrl ? (
        <img src={imageUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        (initials || '?')
      )}
      {onAvatarClick && (
        <span className="absolute inset-x-0 bottom-0 flex h-4 items-center justify-center bg-neutral-900/50">
          <i className="fa-solid fa-camera text-[9px] text-white" aria-hidden />
        </span>
      )}
    </span>
  );

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border border-primary-100 bg-primary-50/50 px-3 py-2.5',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {onAvatarClick ? (
          <button
            type="button"
            onClick={onAvatarClick}
            className="cursor-pointer rounded-full"
            aria-label="Change photo"
          >
            {avatar}
          </button>
        ) : (
          avatar
        )}
        <div className="min-w-0">
          {title && (
            <p className="truncate text-sm font-bold text-neutral-900">{title}</p>
          )}
          {code && (
            <p className="truncate font-mono text-xs text-neutral-600">{code}</p>
          )}
        </div>
      </div>

      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0">
          <p className="text-[11px] text-neutral-500">{stat.label}</p>
          <p className="truncate text-sm font-bold text-neutral-900">{stat.value}</p>
        </div>
      ))}
    </div>
  );
}

export default EntryBanner;
