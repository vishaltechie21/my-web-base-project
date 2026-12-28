/**
 * The shared UI kit.
 *
 * Import from here rather than from the individual files:
 *
 *   import { Button, Modal, Form, FormSection, FormGrid, FormField, Input }
 *     from '@shared/components/ui';
 *
 * Everything an app screen needs for a form, a header, a filter row, a table,
 * a modal or an action bar lives in this folder. If you are about to hand-roll
 * one of those in a feature folder, add it here instead so every module gets
 * the fix.
 *
 * Note there are two selects and two pagers, and they are not interchangeable:
 *   - `Select` is the plain native control; `CustomSelect` is the searchable,
 *     styled dropdown for long option lists.
 *   - `Pagination` is for lists the SERVER pages; `DataTable`'s built-in pager
 *     is for arrays already held in memory.
 */

// Actions
export { Button, default as ButtonDefault } from './Button';
export type { ButtonProps, ButtonSize, ButtonVariant } from './Button';

export { WhatsAppButton } from './WhatsAppButton';
export type { WhatsAppButtonProps } from './WhatsAppButton';
export { WhatsAppCrmGateModal } from './WhatsAppCrmGateModal';
export type { WhatsAppCrmGateModalProps } from './WhatsAppCrmGateModal';

// Overlays and menus
export { CompactTablesToggle } from './CompactTablesToggle';
export { TableHeader } from './TableHeader';
export type { TableHeaderProps } from './TableHeader';
export { Menu, MenuItem } from './Menu';
export type { MenuProps, MenuItemProps } from './Menu';
export { Modal, ModalActions } from './Modal';
export type { ModalProps, ModalSize } from './Modal';
export { ConfirmDialog } from './ConfirmDialog';
export { InstallAppButton } from './InstallAppButton';
export type { InstallAppButtonProps } from './InstallAppButton';
export type { ConfirmDialogProps } from './ConfirmDialog';

// Forms — layout
export { Form, FormSection, FormGrid, FormFieldSpan, FormActions } from './FormLayout';
export type { FormProps, FormSectionProps, FormGridProps, FormActionsProps } from './FormLayout';
export { EntryForm } from './EntryForm';
export type { EntryFormProps } from './EntryForm';
export { FormField } from './FormField';
export type { FormFieldProps } from './FormField';

// Forms — density
export { FormDensityContext, useFormDensity } from './form-density';
export type { FormDensity } from './form-density';

// Forms — controls
export { Input, Textarea, Select, Checkbox } from './Input';
export type { InputProps, TextareaProps, SelectProps } from './Input';
export { CustomSelect } from './CustomSelect';
export type { SelectOption } from './CustomSelect';
export { CreatableSelect } from './CreatableSelect';
export type { CreatableSelectOption, CreatableSelectProps } from './CreatableSelect';
export { DynamicSelect } from './DynamicSelect';
export type { DynamicSelectProps, DynamicSelectFormProps } from './DynamicSelect';

export { OptionCard } from './OptionCard';
export type { OptionCardProps } from './OptionCard';

// Page chrome
export { StepBar } from './StepBar';
export type { StepBarProps } from './StepBar';
export { Alert } from './Alert';
export type { AlertProps, AlertTone } from './Alert';
export { PageHeader } from './PageHeader';
export type { PageHeaderProps } from './PageHeader';
export { PageBanner } from './PageBanner';
export type { PageBannerProps } from './PageBanner';
export { ScrollableTabs } from './ScrollableTabs';
export type { ScrollableTabsProps, ScrollableTabItem } from './ScrollableTabs';

// Filtering
export { FilterBar, FilterSelect } from './FilterBar';
export type { FilterBarProps, FilterOption, FilterSelectConfig } from './FilterBar';

// Data display
export { default as DataTable } from './DataTable';
export type {
  DataTableColumn,
  DataTableProps,
  DataTableBulkAction,
} from './DataTable';
export { Pagination } from './Pagination';
export type { PaginationProps } from './Pagination';
export { TableSkeleton } from './TableSkeleton';
export type { TableSkeletonProps } from './TableSkeleton';
export { EmptyState } from './EmptyState';
export type { EmptyStateProps } from './EmptyState';
export { StatusBadge } from './StatusBadge';
export type { StatusBadgeProps, StatusBadgeVariant } from './StatusBadge';

// Cells
export { RowActions } from './RowActions';
export type { RowActionsProps } from './RowActions';
export { EmployeeCell } from './EmployeeCell';
export type { EmployeeCellProps } from './EmployeeCell';
export { DateRangeCell } from './DateRangeCell';
export type { DateRangeCellProps } from './DateRangeCell';
