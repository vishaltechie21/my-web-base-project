import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { usePortalAuditLogs } from '../hooks/usePortalSettings'
import { EssService } from '@hrms/self-service/api/essService'
import type { PortalAuditLogEntry } from '../types'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import PageHeader from '@shared/components/ui/PageHeader'

export default function PortalAuditLog() {
  const [tab, setTab] = useState<'audit' | 'usage'>('audit')
  const { data: logs = [], isLoading, refetch } = usePortalAuditLogs()

  const { data: usage, isLoading: usageLoading } = useQuery({
    queryKey: ['ess-usage-report'],
    queryFn: () => EssService.getUsageReport(30),
    enabled: tab === 'usage',
  })

  const columns: DataTableColumn<PortalAuditLogEntry>[] = useMemo(() => [
    {
      key: 'key',
      header: 'Setting Section',
      widthClassName: 'w-48',
      cell: (entry) => <div className="font-semibold text-neutral-900 capitalize">{entry.key.replace(/_/g, ' ')}</div>,
    },
    {
      key: 'new_value',
      header: 'Updated Configuration Snapshot',
      cell: (entry) => {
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
      cell: (entry) => (
        <div className="flex items-center gap-1.5">
          <i className="fa-solid fa-user-shield text-xs text-primary-600" />
          <span className="text-xs font-medium text-neutral-800">{entry.changed_by_name || 'Administrator'}</span>
        </div>
      ),
    },
    {
      key: 'created_at',
      header: 'Timestamp',
      widthClassName: 'w-44',
      cell: (entry) => <span className="text-xs text-neutral-500 font-mono">{new Date(entry.created_at).toLocaleString()}</span>,
    },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Portal Audit Logs"
        subtitle="Configuration change history and 30-day portal usage analytics."
        icon="fas fa-history"
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
              <button
                type="button"
                onClick={() => setTab('audit')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'audit' ? 'bg-white text-primary-700 shadow-xs' : 'text-neutral-600'}`}
              >
                Audit Trail
              </button>
              <button
                type="button"
                onClick={() => setTab('usage')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'usage' ? 'bg-white text-primary-700 shadow-xs' : 'text-neutral-600'}`}
              >
                Usage Report
              </button>
            </div>
            {tab === 'audit' && (
              <button
                type="button"
                onClick={() => refetch()}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 cursor-pointer"
              >
                <i className="fa-solid fa-arrows-rotate text-xs" />
              </button>
            )}
          </div>
        }
      />

      {tab === 'audit' && (
        <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
          <h2 className="text-sm font-semibold text-neutral-900">Configuration History</h2>
          <DataTable
            columns={columns}
            data={logs}
            loading={isLoading}
            keyExtractor={(item) => item.id}
            emptyMessage="No configuration changes recorded yet."
            mobileFallback={true}
          />
        </div>
      )}

      {tab === 'usage' && (
        <div className="space-y-4">
          <StatCardRow
            items={[
              { key: 'sessions', title: 'Logins (30d)', value: usageLoading ? '—' : usage?.total_sessions ?? 0, icon: 'fa-solid fa-right-to-bracket', variant: 'primary', subtext: 'Tracked sessions' },
              { key: 'unique', title: 'Unique Active Users', value: usageLoading ? '—' : usage?.unique_active_users ?? 0, icon: 'fa-solid fa-users', variant: 'success', subtext: 'Last 30 days' },
              { key: 'now', title: 'Active Now', value: usageLoading ? '—' : usage?.active_now ?? 0, icon: 'fa-solid fa-signal', variant: 'info', subtext: 'Open sessions' },
              { key: 'devices', title: 'Device Types', value: usageLoading ? '—' : Object.keys(usage?.devices || {}).length, icon: 'fa-solid fa-laptop-mobile', variant: 'warning', subtext: 'Observed platforms' },
            ]}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
              <h3 className="text-sm font-semibold text-neutral-900">Device Breakdown</h3>
              {Object.entries(usage?.devices || {}).length === 0 ? (
                <p className="text-xs text-neutral-500">No session telemetry yet.</p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(usage?.devices || {}).map(([dev, count]) => (
                    <div key={dev} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-neutral-50">
                      <span className="font-semibold text-neutral-800">{dev}</span>
                      <span className="font-mono font-bold text-primary-700">{count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
              <h3 className="text-sm font-semibold text-neutral-900">Daily Active Users</h3>
              {(usage?.daily_active || []).length === 0 ? (
                <p className="text-xs text-neutral-500">No daily logins recorded in the last 30 days.</p>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {usage?.daily_active.slice(-14).reverse().map((d) => (
                    <div key={d.date} className="flex items-center justify-between text-xs p-2 rounded-lg bg-neutral-50">
                      <span className="font-mono text-neutral-600">{d.date}</span>
                      <span className="font-bold text-neutral-900">{d.users} user{d.users === 1 ? '' : 's'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
