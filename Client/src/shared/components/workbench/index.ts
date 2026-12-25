/**
 * The record workbench: one entity, one page, three modes.
 *
 * Import from here:
 *
 *   import {
 *     RecordWorkbench, EntrySection, EntryGrid, EntryField, SearchPane,
 *   } from '@shared/components/workbench';
 *
 * Built on the primitives in `@shared/components/ui` — Button, Input, Modal,
 * Pagination and Menu are reused as-is rather than restyled here.
 */

// Shell
export { RecordWorkbench } from './RecordWorkbench';
export type { RecordWorkbenchProps } from './RecordWorkbench';
export { EntrySearch, EntryPanel } from './EntrySearch';
export type { EntrySearchProps } from './EntrySearch';
export { WorkbenchTabs } from './WorkbenchTabs';
export { MODE_META } from './workbench-modes';
export type { WorkbenchTabsProps } from './WorkbenchTabs';
export type { WorkbenchMode } from './workbench-modes';
export { RecordToolbar } from './RecordToolbar';
export type { RecordToolbarProps, ToolbarAction } from './RecordToolbar';
export { RecordStatePill } from './RecordStatePill';
export type { RecordState, RecordStatePillProps } from './RecordStatePill';

// Entry pane
export { EntrySection } from './entry/EntrySection';
export type { EntrySectionProps } from './entry/EntrySection';
export { EntryGrid, EntryFieldSpan } from './entry/EntryGrid';
export type { EntryGridProps } from './entry/EntryGrid';
export { EntryField } from './entry/EntryField';
export type { EntryFieldProps } from './entry/EntryField';
export { EntryBanner } from './entry/EntryBanner';
export type { EntryBannerProps, EntryBannerStat } from './entry/EntryBanner';

// Search pane
export { SearchPane } from './search/SearchPane';
export type { SearchPaneProps } from './search/SearchPane';
export { RecordTable } from './search/RecordTable';
export type {
  RecordTableProps,
  RecordColumn,
  RecordSort,
  SortDirection,
} from './search/RecordTable';
export { SearchInput } from './search/SearchInput';
export type { SearchInputProps } from './search/SearchInput';
export { CountChips } from './search/CountChips';
export type { CountChip, CountChipsProps } from './search/CountChips';
export { ColumnChooser } from './search/ColumnChooser';
export type { ColumnChooserProps } from './search/ColumnChooser';
export { ExportMenu } from './search/ExportMenu';
export type { ExportFormat, ExportMenuProps } from './search/ExportMenu';

// Cells
export {
  AvatarNameCell,
  StatusDotCell,
  TruncCell,
  NumberCell,
} from './cells/RecordCells';
export type {
  AvatarNameCellProps,
  StatusDotCellProps,
  StatusTone,
} from './cells/RecordCells';
