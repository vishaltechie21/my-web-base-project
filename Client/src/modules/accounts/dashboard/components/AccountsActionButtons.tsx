import React from 'react';

export interface AccountsActionButtonsProps {
  primaryLabel?: string;
  onPrimaryClick?: () => void;
  primaryIcon?: string;
  onExport?: () => void;
  onImport?: () => void;
  onPrint?: () => void;
  onFilterToggle?: () => void;
  isFilterActive?: boolean;
  extraActions?: React.ReactNode;
  disabled?: boolean;
}

export const AccountsActionButtons: React.FC<AccountsActionButtonsProps> = ({
  primaryLabel = 'New Entry',
  onPrimaryClick,
  primaryIcon = 'fa-solid fa-plus',
  onExport,
  onImport,
  onPrint,
  onFilterToggle,
  isFilterActive = false,
  extraActions,
  disabled = false
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Secondary: Filter Toggle */}
      {onFilterToggle && (
        <button
          type="button"
          onClick={onFilterToggle}
          disabled={disabled}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            isFilterActive
              ? 'border-primary bg-primary/10 text-primary-700'
              : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900'
          }`}
          title="Toggle Filters"
        >
          <i className="fa-solid fa-filter text-[11px]" />
          <span>Filters</span>
        </button>
      )}

      {/* Secondary: Import */}
      {onImport && (
        <button
          type="button"
          onClick={onImport}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-900 cursor-pointer"
          title="Import Statement / Records"
        >
          <i className="fa-solid fa-file-import text-[11px] text-neutral-500" />
          <span>Import</span>
        </button>
      )}

      {/* Secondary: Export */}
      {onExport && (
        <button
          type="button"
          onClick={onExport}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-900 cursor-pointer"
          title="Export as Excel or CSV"
        >
          <i className="fa-solid fa-file-export text-[11px] text-neutral-500" />
          <span>Export</span>
        </button>
      )}

      {/* Secondary: Print */}
      {onPrint && (
        <button
          type="button"
          onClick={onPrint}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-900 cursor-pointer"
          title="Print or Save PDF"
        >
          <i className="fa-solid fa-print text-[11px] text-neutral-500" />
          <span>Print</span>
        </button>
      )}

      {/* Custom Extra Actions */}
      {extraActions}

      {/* Primary Action Button */}
      {onPrimaryClick && (
        <button
          type="button"
          onClick={onPrimaryClick}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 cursor-pointer"
        >
          <i className={`${primaryIcon} text-[11px]`} />
          <span>{primaryLabel}</span>
        </button>
      )}
    </div>
  );
};

export default AccountsActionButtons;
