import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { PortalSettingsService } from '../../portal/api/portalSettingsService'
import type { PolicyDocument } from '../../portal/types'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { toast } from 'sonner'
import { Button, Modal } from '@shared/components/ui'

export default function MyPolicies() {
  const { data: profile } = useProfile()
  const queryClient = useQueryClient()

  const [activePolicy, setActivePolicy] = useState<PolicyDocument | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  const { data: policies = [], isLoading } = useQuery<PolicyDocument[]>({
    queryKey: ['portal-policies', profile?.organization_id, profile?.id],
    queryFn: () => PortalSettingsService.getPolicies(),
    enabled: Boolean(profile?.id),
  })

  const ackMutation = useMutation({
    mutationFn: (policyId: string) => PortalSettingsService.acknowledgePolicy(policyId),
    onSuccess: (_res, _policyId) => {
      toast.success('Policy acknowledged and recorded')
      setActivePolicy(null)
      queryClient.invalidateQueries({ queryKey: ['portal-policies'] })
      queryClient.invalidateQueries({ queryKey: ['ess-home'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save acknowledgement')
    },
  })

  const filteredPolicies = useMemo(() => {
    return policies.filter((p) => {
      const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory
      const matchesSearch =
        searchQuery.trim() === '' ||
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        Boolean(p.summary && p.summary.toLowerCase().includes(searchQuery.toLowerCase()))
      return matchesCategory && matchesSearch
    })
  }, [policies, selectedCategory, searchQuery])

  const stats = useMemo(() => {
    const total = policies.length
    const mandatory = policies.filter((p) => p.mandatory || p.is_mandatory).length
    const acknowledged = policies.filter((p) => Boolean(p.acknowledged_at || p.acknowledged)).length
    const pendingMandatory = policies.filter((p) => (p.mandatory || p.is_mandatory) && !(p.acknowledged_at || p.acknowledged)).length
    return { total, mandatory, acknowledged, pendingMandatory }
  }, [policies])

  const categories = useMemo(() => {
    const set = new Set<string>()
    policies.forEach((p) => {
      if (p.category) set.add(p.category)
    })
    return Array.from(set)
  }, [policies])

  const columns: DataTableColumn<PolicyDocument>[] = [
    {
      key: 'title',
      header: 'Policy Document',
      cell: (row: PolicyDocument) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
            <i className="fa-solid fa-file-shield text-lg" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 text-xs truncate">{row.title}</p>
            <p className="text-[11px] text-neutral-400 truncate mt-0.5">{row.summary || row.file_name || 'Organization policy'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row: PolicyDocument) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-neutral-100 text-neutral-700">
          {row.category}
        </span>
      ),
    },
    {
      key: 'version',
      header: 'Version',
      cell: (row: PolicyDocument) => <span className="font-mono text-xs text-neutral-500">{row.version}</span>,
    },
    {
      key: 'requirement',
      header: 'Requirement',
      cell: (row: PolicyDocument) => {
        const isMand = Boolean(row.mandatory || row.is_mandatory)
        return <StatusBadge label={isMand ? 'MANDATORY' : 'OPTIONAL'} tone={isMand ? 'rose' : 'neutral'} />
      },
    },
    {
      key: 'status',
      header: 'Acknowledgement',
      cell: (row: PolicyDocument) => {
        if (row.acknowledged_at) {
          return (
            <div className="space-y-0.5">
              <StatusBadge label="ACKNOWLEDGED" tone="teal" />
              <p className="text-[10px] text-neutral-400">
                {new Date(row.acknowledged_at).toLocaleDateString()}
              </p>
            </div>
          )
        }
        const isMand = Boolean(row.mandatory || row.is_mandatory)
        return <StatusBadge label="PENDING SIGN-OFF" tone={isMand ? 'amber' : 'neutral'} />
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (row: PolicyDocument) => (
        <button
          type="button"
          onClick={() => setActivePolicy(row)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary-700 bg-primary-50 hover:bg-primary-100 transition cursor-pointer"
        >
          <i className="fa-regular fa-eye text-xs" />
          <span>Read</span>
        </button>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Policies & Handbook"
        subtitle="Review official company policies and digitally acknowledge mandatory compliance documents."
        icon="fa-solid fa-book-bookmark"
      />

      <StatCardRow
        items={[
          { key: 'total', title: 'Total Policies', value: stats.total, icon: 'fa-regular fa-folder-closed', variant: 'primary', subtext: 'Published by HR' },
          { key: 'mandatory', title: 'Mandatory Policies', value: stats.mandatory, icon: 'fa-solid fa-triangle-exclamation', variant: 'error', subtext: 'Required sign-offs' },
          { key: 'acknowledged', title: 'Acknowledged', value: stats.acknowledged, icon: 'fa-regular fa-circle-check', variant: 'success', subtext: 'Recorded on server' },
          { key: 'action-required', title: 'Action Required', value: stats.pendingMandatory, icon: 'fa-regular fa-clock', variant: stats.pendingMandatory > 0 ? 'warning' : 'info', subtext: 'Pending reviews' },
        ]}
      />

      <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-neutral-100 border-none text-xs font-medium text-neutral-700 focus:ring-2 focus:ring-primary-500 outline-none"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              placeholder="Search policies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-neutral-100 border-none focus:ring-2 focus:ring-primary-500 text-neutral-800 placeholder-neutral-400"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredPolicies}
          loading={isLoading}
          keyExtractor={(item: PolicyDocument) => item.id}
          emptyState={
            <EmptyState
              icon="fa-solid fa-book-open"
              title="No policies published yet"
              description="HR has not published any company policies in Portal Setup yet."
            />
          }
        />
      </div>

      {activePolicy && (
        <Modal
          isOpen
          onClose={() => setActivePolicy(null)}
          title={activePolicy.title}
          subtitle={`Version: ${activePolicy.version} • Category: ${activePolicy.category}`}
          size="md"
          closeOnBackdrop={false}
        >
          <div className="space-y-3">
            {activePolicy.summary && (
              <div className="p-3 rounded-lg bg-neutral-50 text-xs space-y-1">
                <p className="font-semibold text-neutral-700">Policy Summary</p>
                <p className="text-neutral-600 leading-relaxed">{activePolicy.summary}</p>
              </div>
            )}

            <div className="p-3 rounded-lg border border-neutral-200 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-500">Effective Date</span>
                <span className="font-semibold text-neutral-800">{activePolicy.effective_date || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-500">Requirement</span>
                <span className="font-semibold text-neutral-800">
                  {activePolicy.mandatory || activePolicy.is_mandatory ? 'Mandatory' : 'Optional'}
                </span>
              </div>
              {activePolicy.file_url && (
                <div className="pt-2 border-t border-neutral-100">
                  <a
                    href={activePolicy.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-primary-600 hover:text-primary-700 hover:underline"
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square" />
                    <span>Open Full Policy Document</span>
                  </a>
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-primary-50 border border-primary-200/80 text-xs space-y-2.5">
              <p className="text-primary-900 font-semibold">Digital Declaration & Sign-off</p>
              <p className="text-primary-800/80 leading-relaxed text-[11px]">
                By clicking &quot;I Acknowledge &amp; Accept&quot;, your acceptance, timestamp, and policy checksum are recorded in your organization&apos;s compliance log.
              </p>

              {activePolicy.acknowledged_at ? (
                <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                  <i className="fa-solid fa-circle-check" />
                  <span>Acknowledged on {new Date(activePolicy.acknowledged_at).toLocaleString()}</span>
                </div>
              ) : (
                <Button
                  size="sm"
                  onClick={() => ackMutation.mutate(activePolicy.id)}
                  disabled={ackMutation.isPending}
                  className="w-full"
                >
                  {ackMutation.isPending ? 'Recording...' : 'I Acknowledge & Accept'}
                </Button>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <Button variant="secondary" size="sm" onClick={() => setActivePolicy(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
