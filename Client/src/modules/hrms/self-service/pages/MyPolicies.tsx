import { useState, useMemo } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '../../portal/hooks/usePortalSettings'
import type { PolicyDocument } from '../../portal/types'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { toast } from 'sonner'

const DEFAULT_POLICIES: PolicyDocument[] = [
  {
    id: 'pol-code-conduct',
    title: 'Code of Business Conduct & Ethics',
    category: 'Conduct & Compliance',
    version: '2026.1',
    effective_date: '2026-01-01',
    mandatory: true,
    file_url: 'https://policies.vishray.app/code-of-conduct.pdf',
    summary: 'Guidelines on professional integrity, workplace dignity, conflict of interest, and anti-bribery standards.',
  },
  {
    id: 'pol-info-sec',
    title: 'Information Security & Data Protection Policy',
    category: 'IT & Security',
    version: '3.0',
    effective_date: '2026-02-15',
    mandatory: true,
    file_url: 'https://policies.vishray.app/infosec-policy.pdf',
    summary: 'Rules for handling customer data, password management, device security, and incident reporting.',
  },
  {
    id: 'pol-posh',
    title: 'Prevention of Sexual Harassment (POSH) Policy',
    category: 'Workplace Safety',
    version: '1.4',
    effective_date: '2026-01-01',
    mandatory: true,
    file_url: 'https://policies.vishray.app/posh-guidelines.pdf',
    summary: 'Internal committee framework, zero-tolerance principles, and grievance redressal mechanism.',
  },
  {
    id: 'pol-leave-remote',
    title: 'Leave & Flexible Workplace Guidelines',
    category: 'HR & Benefits',
    version: '2.2',
    effective_date: '2026-04-01',
    mandatory: false,
    file_url: 'https://policies.vishray.app/leave-policy.pdf',
    summary: 'Details regarding paid leaves, medical leaves, working hours, and hybrid attendance guidelines.',
  },
]

export default function MyPolicies() {
  const { data: profile } = useProfile()
  const { data: portalSettings, isLoading } = usePortalSettings()

  const [activePolicy, setActivePolicy] = useState<PolicyDocument | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  // Acknowledgement tracking via localStorage keyed by user + policy ID
  const [ackMap, setAckMap] = useState<Record<string, string>>(() => {
    if (!profile) return {}
    const map: Record<string, string> = {}
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith(`policy_ack_${profile.id}_`)) {
          const policyId = key.replace(`policy_ack_${profile.id}_`, '')
          map[policyId] = localStorage.getItem(key) || ''
        }
      }
    } catch {
      // ignore
    }
    return map
  })

  // Policies list
  const policies = useMemo<PolicyDocument[]>(() => {
    return DEFAULT_POLICIES
  }, [])

  // Filtered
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

  // Stats
  const stats = useMemo(() => {
    const total = policies.length
    const mandatory = policies.filter((p) => p.mandatory).length
    const acknowledged = policies.filter((p) => ackMap[p.id]).length
    const pendingMandatory = policies.filter((p) => p.mandatory && !ackMap[p.id]).length
    return { total, mandatory, acknowledged, pendingMandatory }
  }, [policies, ackMap])

  // Acknowledge handler
  const handleAcknowledge = (policy: PolicyDocument) => {
    if (!profile) return
    const now = new Date().toISOString()
    try {
      localStorage.setItem(`policy_ack_${profile.id}_${policy.id}`, now)
      setAckMap((prev) => ({ ...prev, [policy.id]: now }))
      toast.success(`Acknowledged "${policy.title}"`)
      setActivePolicy(null)
    } catch {
      toast.error('Failed to save acknowledgement')
    }
  }

  // Categories
  const categories = useMemo(() => {
    const set = new Set<string>()
    policies.forEach((p) => {
      if (p.category) set.add(p.category)
    })
    return Array.from(set)
  }, [policies])

  // Columns
  const columns: DataTableColumn<PolicyDocument>[] = [
    {
      key: 'title',
      header: 'Policy Document',
      cell: (row: PolicyDocument) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <i className="fa-solid fa-file-shield text-lg" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm truncate">{row.title}</p>
            <p className="text-xs text-neutral-400 truncate mt-0.5">{row.summary}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row: PolicyDocument) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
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
      cell: (row: PolicyDocument) => (
        <StatusBadge
          label={row.mandatory ? 'MANDATORY' : 'OPTIONAL'}
          tone={row.mandatory ? 'rose' : 'neutral'}
        />
      ),
    },
    {
      key: 'status',
      header: 'Acknowledgement',
      cell: (row: PolicyDocument) => {
        const isAck = Boolean(ackMap[row.id])
        if (isAck) {
          const dateStr = new Date(ackMap[row.id]).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
          return (
            <div className="space-y-0.5">
              <StatusBadge label="ACKNOWLEDGED" tone="teal" />
              <p className="text-[10px] text-neutral-400">{dateStr}</p>
            </div>
          )
        }
        return <StatusBadge label="PENDING SIGN-OFF" tone={row.mandatory ? 'amber' : 'neutral'} />
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (row: PolicyDocument) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setActivePolicy(row)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 transition cursor-pointer"
          >
            <i className="fa-regular fa-eye text-xs" />
            <span>Read</span>
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Company Policies & Handbook"
        subtitle="Review official company rules, security guidelines, and digitally acknowledge mandatory policies."
        icon="fa-solid fa-book-bookmark"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: 'Policies' },
        ]}
      />

      {/* Stat Cards */}
      <StatCardRow
        items={[
          {
            key: 'total',
            title: 'Total Policies',
            value: stats.total,
            icon: 'fa-regular fa-folder-closed',
            variant: 'primary',
            subtext: 'In handbook library',
          },
          {
            key: 'mandatory',
            title: 'Mandatory Policies',
            value: stats.mandatory,
            icon: 'fa-solid fa-triangle-exclamation',
            variant: 'error',
            subtext: 'Required sign-offs',
          },
          {
            key: 'acknowledged',
            title: 'Acknowledged',
            value: stats.acknowledged,
            icon: 'fa-regular fa-circle-check',
            variant: 'success',
            subtext: 'Digitally signed by you',
          },
          {
            key: 'action-required',
            title: 'Action Required',
            value: stats.pendingMandatory,
            icon: 'fa-regular fa-clock',
            variant: stats.pendingMandatory > 0 ? 'warning' : 'info',
            subtext: 'Pending mandatory reviews',
          },
        ]}
      />

      {/* Filter and Table Container */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 sm:p-6 space-y-4">
        {/* Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:ring-2 focus:ring-teal-500 outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-64">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              placeholder="Search policies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none focus:ring-2 focus:ring-teal-500 text-neutral-800 dark:text-neutral-200 placeholder-neutral-400"
            />
          </div>
        </div>

        {/* Rich DataTable */}
        <DataTable
          columns={columns}
          data={filteredPolicies}
          loading={isLoading}
          keyExtractor={(item: PolicyDocument) => item.id}
          emptyState={
            <EmptyState
              icon="fa-solid fa-book-open"
              title="No policies found"
              description="No policies match your search criteria."
            />
          }
        />
      </div>

      {/* Read & Acknowledge Responsive Modal */}
      {activePolicy && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-neutral-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {activePolicy.title}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Version: {activePolicy.version} • Category: {activePolicy.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div className="space-y-4 pt-4">
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 text-xs space-y-2">
                <p className="font-semibold text-neutral-700 dark:text-neutral-300">Policy Summary:</p>
                <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">{activePolicy.summary}</p>
              </div>

              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-500">Effective Date:</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">{activePolicy.effective_date}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-500">Compliance Status:</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                    {activePolicy.mandatory ? 'Mandatory for all employees' : 'Optional / Informational'}
                  </span>
                </div>
                {activePolicy.file_url && (
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
                    <a
                      href={activePolicy.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-semibold text-teal-600 hover:text-teal-700 hover:underline"
                    >
                      <i className="fa-solid fa-arrow-up-right-from-square" />
                      <span>Open Full Policy Document (PDF)</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Acknowledge Action Box */}
              <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-900/40 text-xs space-y-3">
                <p className="text-teal-900 dark:text-teal-200 font-semibold">
                  Digital Declaration & Sign-off
                </p>
                <p className="text-teal-800/80 dark:text-teal-300/80 leading-relaxed text-[11px]">
                  By clicking &quot;I Acknowledge &amp; Accept&quot;, you declare that you have read, understood, and agreed to adhere to all terms, responsibilities, and guidelines outlined in this policy document.
                </p>

                {ackMap[activePolicy.id] ? (
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold pt-1">
                    <i className="fa-solid fa-circle-check" />
                    <span>
                      You acknowledged this policy on{' '}
                      {new Date(ackMap[activePolicy.id]).toLocaleString()}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleAcknowledge(activePolicy)}
                    className="w-full py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 transition shadow-sm cursor-pointer"
                  >
                    I Acknowledge &amp; Accept
                  </button>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setActivePolicy(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
