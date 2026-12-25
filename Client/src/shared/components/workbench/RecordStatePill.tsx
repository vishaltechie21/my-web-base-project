import { cn } from '@shared/utils/cn';

/**
 * Where the record in the Entry pane stands.
 *
 * Worth its own control because in a workbench the Save button alone does not
 * say whether you are editing an existing record or creating a new one — and
 * getting that wrong is how people overwrite the wrong patient.
 */
export type RecordState = 'new' | 'saved' | 'modified' | 'readonly';

const STATE_META: Record<RecordState, { label: string; dot: string; chip: string }> = {
  new: {
    label: 'New',
    dot: 'bg-emerald-500',
    chip: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  saved: {
    label: 'Saved',
    dot: 'bg-neutral-400',
    chip: 'border-neutral-200 bg-neutral-50 text-neutral-600',
  },
  modified: {
    label: 'Unsaved changes',
    dot: 'bg-amber-500',
    chip: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  readonly: {
    label: 'View only',
    dot: 'bg-sky-500',
    chip: 'border-sky-200 bg-sky-50 text-sky-700',
  },
};

export interface RecordStatePillProps {
  state: RecordState;
  /** Appended after the label, e.g. the record code. */
  detail?: string;
  className?: string;
}

export function RecordStatePill({ state, detail, className }: RecordStatePillProps) {
  const meta = STATE_META[state];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        meta.chip,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden />
      {meta.label}
      {detail && <span className="font-normal opacity-70">· {detail}</span>}
    </span>
  );
}

export default RecordStatePill;
