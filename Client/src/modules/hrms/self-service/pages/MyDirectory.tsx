import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { EssService, type EssDirectoryMember } from '../api/essService'
import PageHeader from '@shared/components/ui/PageHeader'
import { FilterBar } from '@shared/components/ui/FilterBar'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { Modal } from '@shared/components/ui'

export default function MyDirectory() {
  const { data: profile } = useProfile()
  const [selectedRole, setSelectedRole] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedColleague, setSelectedColleague] = useState<EssDirectoryMember | null>(null)

  const { data: colleagues = [], isLoading } = useQuery({
    queryKey: ['ess-directory', profile?.organization_id],
    queryFn: () => EssService.getDirectory(),
    enabled: Boolean(profile?.id),
  })

  const availableRoles = useMemo(() => Array.from(new Set(colleagues.map((c) => c.role).filter(Boolean))), [colleagues])

  const filteredColleagues = useMemo(() => {
    return colleagues.filter((c) => {
      const matchesRole = selectedRole === 'all' || c.role === selectedRole
      const q = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        Boolean(c.designation?.toLowerCase().includes(q)) ||
        Boolean(c.department?.toLowerCase().includes(q))
      return matchesRole && matchesSearch
    })
  }, [colleagues, selectedRole, searchQuery])

  const stats = useMemo(() => ({
    total: colleagues.length,
    managers: colleagues.filter((c) => c.role === 'manager' || c.role === 'hr').length,
    departments: new Set(colleagues.map((c) => c.department).filter(Boolean)).size,
    designations: new Set(colleagues.map((c) => c.designation).filter(Boolean)).size,
  }), [colleagues])

  const columns: DataTableColumn<EssDirectoryMember>[] = [
    {
      key: 'name',
      header: 'Colleague',
      cell: (row) => (
        <div className="flex items-center gap-3">
          {row.profile_image ? (
            <img src={row.profile_image} alt={row.name} className="w-8 h-8 rounded-full object-cover border border-neutral-200" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-800 flex items-center justify-center font-bold text-xs">
              {row.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 text-xs truncate">
              {row.name} {row.id === profile?.id && <span className="text-[10px] text-primary-600 font-bold">(You)</span>}
            </p>
            <p className="text-[11px] text-neutral-400 truncate">{row.designation || row.department || 'Staff'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      cell: (row) => <span className="text-xs text-neutral-600">{row.department || '—'}</span>,
    },
    {
      key: 'role',
      header: 'Role',
      cell: (row) => <StatusBadge label={row.role.toUpperCase()} tone={row.role === 'hr' ? 'blue' : row.role === 'manager' ? 'teal' : 'neutral'} />,
    },
    {
      key: 'email',
      header: 'Work Email',
      cell: (row) => (
        <a href={`mailto:${row.email}`} className="text-xs text-neutral-600 hover:text-primary-600 hover:underline">
          {row.email}
        </a>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      cell: (row) => (row.phone ? <a href={`tel:${row.phone}`} className="text-xs text-neutral-600 hover:text-primary-600">{row.phone}</a> : <span className="text-xs text-neutral-400">—</span>),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      cell: (row) => (
        <button
          type="button"
          onClick={() => setSelectedColleague(row)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-700 hover:bg-neutral-100 transition cursor-pointer"
        >
          <i className="fa-regular fa-id-badge text-xs" />
          <span>Profile</span>
        </button>
      ),
    },
  ]

  return (
    <div className="space-y-3">
      <PageHeader
        title="Company Directory"
        subtitle="Privacy-safe colleague directory — sensitive statutory and bank details are never exposed."
        icon="fas fa-users-rectangle"
      />

      <StatCardRow
        items={[
          { key: 'total', title: 'Total Colleagues', value: stats.total, icon: 'fa-solid fa-users', variant: 'primary', subtext: 'Active workforce' },
          { key: 'managers', title: 'Managers & HR', value: stats.managers, icon: 'fa-solid fa-user-tie', variant: 'info', subtext: 'People leaders' },
          { key: 'departments', title: 'Departments', value: stats.departments, icon: 'fa-solid fa-sitemap', variant: 'success', subtext: 'Active teams' },
          { key: 'designations', title: 'Designations', value: stats.designations, icon: 'fa-solid fa-briefcase', variant: 'warning', subtext: 'Unique roles' },
        ]}
      />

      <FilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search name, department, title..."
        selectFilters={[
          {
            id: 'role',
            label: 'Role',
            value: selectedRole,
            onChange: setSelectedRole,
            allLabel: 'All Roles',
            options: availableRoles.map((role) => ({ value: role, label: role[0].toUpperCase() + role.slice(1) })),
          },
        ]}
      />

      <DataTable
        title="Colleagues"
        showSearch={false}
        columns={columns}
        data={filteredColleagues}
        loading={isLoading}
        keyExtractor={(item: EssDirectoryMember) => item.id}
        emptyState={<EmptyState icon="fa-solid fa-users-slash" title="No colleagues found" description="Try a different search or filter." />}
      />

      {selectedColleague && (
        <Modal isOpen onClose={() => setSelectedColleague(null)} title={selectedColleague.name} subtitle={selectedColleague.designation || 'Staff Member'} size="sm">
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-neutral-50 space-y-2">
              <div>
                <p className="text-neutral-400">Work Email</p>
                <a href={`mailto:${selectedColleague.email}`} className="font-semibold text-primary-600 hover:underline">{selectedColleague.email}</a>
              </div>
              {selectedColleague.phone && (
                <div>
                  <p className="text-neutral-400">Phone</p>
                  <a href={`tel:${selectedColleague.phone}`} className="font-semibold text-neutral-800">{selectedColleague.phone}</a>
                </div>
              )}
              {selectedColleague.department && (
                <div>
                  <p className="text-neutral-400">Department</p>
                  <p className="font-semibold text-neutral-800">{selectedColleague.department}</p>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <a href={`mailto:${selectedColleague.email}`} className="flex-1 py-2 rounded-lg bg-primary-600 text-white font-semibold text-xs text-center hover:bg-primary-700 transition">
                Send Email
              </a>
              {selectedColleague.phone && (
                <a href={`tel:${selectedColleague.phone}`} className="px-4 py-2 rounded-lg border border-neutral-300 text-neutral-700 font-semibold text-xs text-center hover:bg-neutral-50 transition">
                  Call
                </a>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
