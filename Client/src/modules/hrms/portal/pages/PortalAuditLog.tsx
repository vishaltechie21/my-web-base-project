import { useMemo } from 'react'
import { usePortalAuditLogs } from '../hooks/usePortalSettings'
import type { PortalAuditLogEntry } from '../types'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import PageHeader from '@shared/components/ui/PageHeader'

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
          <i className="fa-solid fa-user-shield text-xs text-teal-600" />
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
    <div className="space-y-6">
      <PageHeader
        title="Portal Audit Logs"
        subtitle="Immutable audit trail of administrator updates to employee portal settings."
        icon="fas fa-history"
        actions={
          <button
            type="button"
            onClick={() => refetch()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 shadow-xs transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-arrows-rotate text-xs" />
            <span>Refresh</span>
          </button>
        }
      />

      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Configuration History</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Log of changes made across all portal configuration sections.
          </p>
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
    </div>
  )
}
