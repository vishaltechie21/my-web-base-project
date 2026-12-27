import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { EssService, type EssDirectoryMember } from '../api/essService'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { Modal } from '@shared/components/ui'

export default function MyDirectory() {
  const { data: profile } = useProfile()
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table')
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
    <div className="space-y-6">
      <PageHeader
        title="Company Directory"
        subtitle="Privacy-safe colleague directory — sensitive statutory and bank details are never exposed."
        icon="fas fa-users-rectangle"
        actions={
          <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${viewMode === 'table' ? 'bg-white text-primary-700 shadow-xs' : 'text-neutral-500'}`}
            >
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${viewMode === 'grid' ? 'bg-white text-primary-700 shadow-xs' : 'text-neutral-500'}`}
            >
              Cards
            </button>
          </div>
        }
      />

      <StatCardRow
        items={[
          { key: 'total', title: 'Total Colleagues', value: stats.total, icon: 'fa-solid fa-users', variant: 'primary', subtext: 'Active workforce' },
          { key: 'managers', title: 'Managers & HR', value: stats.managers, icon: 'fa-solid fa-user-tie', variant: 'info', subtext: 'People leaders' },
          { key: 'departments', title: 'Departments', value: stats.departments, icon: 'fa-solid fa-sitemap', variant: 'success', subtext: 'Active teams' },
          { key: 'designations', title: 'Designations', value: stats.designations, icon: 'fa-solid fa-briefcase', variant: 'warning', subtext: 'Unique roles' },
        ]}
      />

      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-neutral-100 border-none text-xs font-medium text-neutral-700 outline-none capitalize"
          >
            <option value="all">All Roles</option>
            {availableRoles.map((role) => (
              <option key={role} value={role} className="capitalize">{role}</option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              placeholder="Search name, dept, title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-neutral-100 border-none text-neutral-800 placeholder-neutral-400"
            />
          </div>
        </div>

        {viewMode === 'table' ? (
          <DataTable
            columns={columns}
            data={filteredColleagues}
            loading={isLoading}
            keyExtractor={(item: EssDirectoryMember) => item.id}
            emptyState={<EmptyState icon="fa-solid fa-users-slash" title="No colleagues found" description="Try a different search or filter." />}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {filteredColleagues.map((c) => (
              <div key={c.id} className="p-5 rounded-xl border border-neutral-200/80 bg-white hover:border-primary-500/50 transition flex flex-col justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-100 text-primary-800 flex items-center justify-center font-bold text-sm">
                    {c.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-900 text-xs truncate">{c.name}</p>
                    <p className="text-[11px] text-neutral-500 truncate">{c.designation || 'Staff'} {c.department ? `• ${c.department}` : ''}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                  <span className="text-[10px] font-semibold uppercase text-primary-600">{c.role}</span>
                  <button type="button" onClick={() => setSelectedColleague(c)} className="text-xs font-semibold text-primary-600 hover:underline cursor-pointer">
                    View →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
