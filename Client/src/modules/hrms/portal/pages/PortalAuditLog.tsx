import { useMemo } from 'react'
import { usePortalAuditLogs } from '../hooks/usePortalSettings'
import type { PortalAuditLogEntry } from '../types'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'

export default function PortalAuditLog() {
  const { data: logs = [], isLoading, refetch } = usePortalAuditLogs()

  const columns: DataTableColumn<PortalAuditLogEntry>[] = useMemo(() => [
    {
      key: 'key',
      header: 'Setting Section',
      widthClassName: 'w-48',
      cell: (entry: PortalAuditLogEntry) => (
        <div className="font-semibold text-neutral-900 capitalize">
          {entry.key.replace(/_/g, ' ')}
        </div>
      ),
    },
    {
      key: 'new_value',
      header: 'Updated Configuration Snapshot',
      cell: (entry: PortalAuditLogEntry) => {
        const valStr = typeof entry.new_value === 'object' ? JSON.stringify(entry.new_value) : String(entry.new_value)
        return (
          <div className="text-xs font-mono text-neutral-600 truncate max-w-md bg-neutral-50 px-2 py-1 rounded border border-neutral-200">
            {valStr}
          </div>
        )
      },
    },
    {
      key: 'changed_by',
      header: 'Changed By',
      widthClassName: 'w-44',
      cell: (entry: PortalAuditLogEntry) => (
        <div className="flex items-center gap-1.5">
          <i className="fa-solid fa-user-shield text-xs text-primary" />
          <span className="text-xs font-medium text-neutral-800">{entry.changed_by_name || 'Administrator'}</span>
        </div>
      ),
    },
    {
      key: 'created_at',
      header: 'Timestamp',
      widthClassName: 'w-44',
      cell: (entry: PortalAuditLogEntry) => (
        <span className="text-xs text-neutral-500 font-mono">
          {new Date(entry.created_at).toLocaleString()}
        </span>
      ),
    },
  ], [])

  return (
    <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-neutral-100 pb-3">
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Portal Settings Audit Log</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Immutable tracking record of which administrator updated portal settings and when.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 transition-colors cursor-pointer shrink-0"
        >
          <i className="fa-solid fa-arrows-rotate text-xs" />
          <span>Refresh Logs</span>
        </button>
      </div>

      <DataTable
        columns={columns}
        data={logs}
        loading={isLoading}
        keyExtractor={(item) => item.id}
        emptyMessage="No configuration changes recorded yet."
        mobileFallback={true}
      />
    </div>
  )
}
