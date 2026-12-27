import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';
import { RecordStatePill, type RecordState } from './RecordStatePill';
import { RecordToolbar, type ToolbarAction } from './RecordToolbar';
import { WorkbenchTabs } from './WorkbenchTabs';
import { PHONE_SAVE_BAR } from './tokens';
import type { WorkbenchMode } from './workbench-modes';

/**
 * One entity, one page, three modes.
 *
 * This is the shell every record screen shares: the Entry/Search/Settings
 * tabs, the state of the record being edited, and the action bar — all in a
 * fixed position, so moving between Patients, Doctors and Invoices never
 * moves the Save button.
 *
 * The panes are passed in rather than rendered by config, because entry forms
 * carry real conditional logic (a patient needs a date of birth OR an age)
 * that a form DSL would only obscure. The Search pane, which is far more
 * repetitive, has `SearchPane` to do the heavy lifting.
 *
 * Only the active pane is rendered. An entry form holding a half-typed
 * record is unmounted when you switch to Search, so the caller keeps any
 * state that must survive the switch.
 */
export interface RecordWorkbenchProps {
  mode: WorkbenchMode;
  onModeChange: (mode: WorkbenchMode) => void;
  /** Tabs this record offers, in order. Defaults to entry + search. */
  modes?: WorkbenchMode[];
  /** State of the record in the Entry pane. Hidden in other modes. */
  recordState?: RecordState;
  /** Appended to the state pill — usually the record's code. */
  recordDetail?: string;
  actions?: ToolbarAction[];
  entry: ReactNode;
  search: ReactNode;
  settings?: ReactNode;
  className?: string;
}

export function RecordWorkbench({
  mode,
  onModeChange,
  modes = ['entry', 'search'],
  recordState,
  recordDetail,
  actions = [],
  entry,
  search,
  settings,
  className,
}: RecordWorkbenchProps) {
  const pane = mode === 'entry' ? entry : mode === 'search' ? search : settings;

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-neutral-200 bg-neutral-50/70 px-2 pt-1.5">
        <WorkbenchTabs mode={mode} onModeChange={onModeChange} modes={modes} />

        {mode === 'entry' && recordState && (
          <RecordStatePill state={recordState} detail={recordDetail} className="mb-1.5" />
        )}

        {actions.length > 0 && (
          <RecordToolbar
            actions={actions}
            className={cn('mb-1.5 ml-auto', mode === 'entry' && 'hidden sm:flex')}
          />
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-3 sm:p-3">{pane}</div>

      {/* On a phone Save stays under the thumb instead of scrolling away. */}
      {mode === 'entry' && actions.length > 0 && (
        <RecordToolbar actions={actions} className={cn(PHONE_SAVE_BAR, 'sm:hidden')} />
      )}
    </div>
  );
}

export default RecordWorkbench;
