import { Menu, MenuItem } from '@shared/components/ui';

/**
 * The `Export ▾` control.
 *
 * What it exports is the caller's business: a list that is paged by the
 * server should export the whole filtered result, not the twenty-five rows
 * currently on screen, and only the caller knows how to ask for that.
 */
export type ExportFormat = 'csv' | 'xlsx' | 'print';

const FORMAT_META: Record<ExportFormat, { label: string; icon: string }> = {
  csv: { label: 'Export as CSV', icon: 'fa-solid fa-file-csv' },
  xlsx: { label: 'Export as Excel', icon: 'fa-solid fa-file-excel' },
  print: { label: 'Print', icon: 'fa-solid fa-print' },
};

export interface ExportMenuProps {
  formats?: ExportFormat[];
  onExport: (format: ExportFormat) => void;
  disabled?: boolean;
  className?: string;
}

export function ExportMenu({
  formats = ['csv', 'xlsx'],
  onExport,
  disabled = false,
  className,
}: ExportMenuProps) {
  return (
    <Menu
      label="Export"
      icon="fa-solid fa-download"
      disabled={disabled}
      className={className}
    >
      {(close) =>
        formats.map((format) => (
          <MenuItem
            key={format}
            label={FORMAT_META[format].label}
            icon={FORMAT_META[format].icon}
            onClick={() => {
              close();
              onExport(format);
            }}
          />
        ))
      }
    </Menu>
  );
}

export default ExportMenu;
