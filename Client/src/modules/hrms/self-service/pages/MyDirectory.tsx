import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { UserService } from '@shared/api/userService'
import type { CrmUserProfile } from '@shared/types/user'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { EmptyState } from '@shared/components/ui/EmptyState'

export default function MyDirectory() {
  const { data: profile } = useProfile()
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table')
  const [selectedRole, setSelectedRole] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedColleague, setSelectedColleague] = useState<CrmUserProfile | null>(null)

  // Fetch all colleagues in org
  const { data: colleagues = [], isLoading } = useQuery({
    queryKey: ['colleagues-directory', profile?.organization_id],
    queryFn: async () => {
      if (!profile) return []
      return await UserService.listUsers({ allOrgUsers: true, status: 'active' })
    },
    enabled: !!profile?.organization_id,
  })

  // Unique roles / designations for filtering
  const availableRoles = useMemo(() => {
    const set = new Set<string>()
    colleagues.forEach((c) => {
      if (c.role) set.add(c.role)
    })
    return Array.from(set)
  }, [colleagues])

  // Filtered
  const filteredColleagues = useMemo(() => {
    return colleagues.filter((colleague) => {
      const matchesRole = selectedRole === 'all' || colleague.role === selectedRole
      const matchesSearch =
        searchQuery.trim() === '' ||
        colleague.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        colleague.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        Boolean(colleague.designation && colleague.designation.toLowerCase().includes(searchQuery.toLowerCase()))
      return matchesRole && matchesSearch
    })
  }, [colleagues, selectedRole, searchQuery])

  // Stats
  const stats = useMemo(() => {
    const total = colleagues.length
    const managers = colleagues.filter((c) => c.role === 'manager' || c.role === 'hr').length
    const teamMembers = colleagues.filter((c) => c.role === 'employee' || c.role === 'agent').length
    const designationsCount = new Set(colleagues.map((c) => c.designation).filter(Boolean)).size
    return { total, managers, teamMembers, designationsCount }
  }, [colleagues])

  // Table Columns
  const columns: DataTableColumn<CrmUserProfile>[] = [
    {
      key: 'name',
      header: 'Colleague',
      cell: (row: CrmUserProfile) => (
        <div className="flex items-center gap-3">
          {row.profile_image ? (
            <img
              src={row.profile_image}
              alt={row.name}
              className="w-9 h-9 rounded-full object-cover border border-neutral-200 dark:border-neutral-700"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 flex items-center justify-center font-bold text-xs">
              {row.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm truncate">
              {row.name} {row.id === profile?.id && <span className="text-[10px] text-teal-600 font-bold">(You)</span>}
            </p>
            <p className="text-xs text-neutral-400 truncate">{row.designation || 'Staff'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      cell: (row: CrmUserProfile) => {
        const toneMap: Record<string, 'teal' | 'blue' | 'purple' | 'amber' | 'neutral'> = {
          organization: 'purple',
          administrator: 'purple',
          hr: 'blue',
          manager: 'teal',
          employee: 'neutral',
          agent: 'neutral',
        }
        return (
          <StatusBadge
            label={row.role.toUpperCase()}
            tone={toneMap[row.role] || 'neutral'}
          />
        )
      },
    },
    {
      key: 'email',
      header: 'Work Email',
      cell: (row: CrmUserProfile) => (
        <a
          href={`mailto:${row.email}`}
          className="text-xs text-neutral-600 dark:text-neutral-300 hover:text-teal-600 hover:underline flex items-center gap-1.5"
        >
          <i className="fa-regular fa-envelope text-[11px] text-neutral-400" />
          <span>{row.email}</span>
        </a>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      cell: (row: CrmUserProfile) => (
        row.phone ? (
          <a
            href={`tel:${row.phone}`}
            className="text-xs text-neutral-600 dark:text-neutral-300 hover:text-teal-600 flex items-center gap-1.5"
          >
            <i className="fa-solid fa-phone text-[10px] text-neutral-400" />
            <span>{row.phone}</span>
          </a>
        ) : (
          <span className="text-xs text-neutral-400">—</span>
        )
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: () => <StatusBadge label="ACTIVE" tone="teal" />,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      cell: (row: CrmUserProfile) => (
        <button
          type="button"
          onClick={() => setSelectedColleague(row)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
        >
          <i className="fa-regular fa-id-badge text-xs" />
          <span>Profile</span>
        </button>
      ),
    },
  ]

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Company Directory"
        subtitle="Explore your team and organization colleagues, reporting hierarchy, and contact channels."
        icon="fa-solid fa-users-rectangle"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: 'Directory' },
        ]}
      />

      {/* Stat Cards */}
      <StatCardRow
        items={[
          {
            key: 'total',
            title: 'Total Colleagues',
            value: stats.total,
            icon: 'fa-solid fa-users',
            variant: 'primary',
            subtext: 'Active workforce',
          },
          {
            key: 'managers',
            title: 'Managers & Leads',
            value: stats.managers,
            icon: 'fa-solid fa-user-tie',
            variant: 'info',
            subtext: 'Management & HR',
          },
          {
            key: 'team-members',
            title: 'Team Members',
            value: stats.teamMembers,
            icon: 'fa-regular fa-id-badge',
            variant: 'success',
            subtext: 'Employees & agents',
          },
          {
            key: 'job-titles',
            title: 'Job Titles',
            value: stats.designationsCount,
            icon: 'fa-solid fa-briefcase',
            variant: 'warning',
            subtext: 'Unique designations',
          },
        ]}
      />

      {/* Filter and Table Container */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 sm:p-6 space-y-4">
        {/* Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Role Filter */}
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:ring-2 focus:ring-teal-500 outline-none capitalize"
            >
              <option value="all">All Roles</option>
              {availableRoles.map((role) => (
                <option key={role} value={role} className="capitalize">
                  {role}
                </option>
              ))}
            </select>

            {/* View Mode Switcher */}
            <div className="inline-flex rounded-xl bg-neutral-100 dark:bg-neutral-800 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-neutral-700 text-teal-700 dark:text-teal-300 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-700'
                }`}
                title="Table View"
              >
                <i className="fa-solid fa-table-list mr-1.5" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-neutral-700 text-teal-700 dark:text-teal-300 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-700'
                }`}
                title="Cards Grid View"
              >
                <i className="fa-solid fa-grip mr-1.5" />
                Cards
              </button>
            </div>
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-64">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              placeholder="Search by name, title, email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none focus:ring-2 focus:ring-teal-500 text-neutral-800 dark:text-neutral-200 placeholder-neutral-400"
            />
          </div>
        </div>

        {/* View Mode: Table */}
        {viewMode === 'table' && (
          <DataTable
            columns={columns}
            data={filteredColleagues}
            loading={isLoading}
            keyExtractor={(item: CrmUserProfile) => item.id}
            emptyState={
              <EmptyState
                icon="fa-solid fa-users-slash"
                title="No colleagues found"
                description="No team members match your current filters."
              />
            }
          />
        )}

        {/* View Mode: Cards Grid */}
        {viewMode === 'grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {filteredColleagues.map((colleague) => (
              <div
                key={colleague.id}
                className="p-5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-teal-500/50 hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-3.5 mb-3">
                    {colleague.profile_image ? (
                      <img
                        src={colleague.profile_image}
                        alt={colleague.name}
                        className="w-12 h-12 rounded-full object-cover border border-neutral-200 dark:border-neutral-700"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 flex items-center justify-center font-bold text-base">
                        {colleague.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-neutral-900 dark:text-neutral-100 text-sm truncate">
                        {colleague.name}
                      </p>
                      <p className="text-xs text-neutral-500 truncate mt-0.5">
                        {colleague.designation || 'Staff Member'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-400 mb-4">
                    <p className="flex items-center gap-2 truncate">
                      <i className="fa-regular fa-envelope text-neutral-400 w-3.5 text-center" />
                      <span className="truncate">{colleague.email}</span>
                    </p>
                    {colleague.phone && (
                      <p className="flex items-center gap-2 truncate">
                        <i className="fa-solid fa-phone text-neutral-400 w-3.5 text-center text-[10px]" />
                        <span>{colleague.phone}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-neutral-100 dark:border-neutral-800">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-600">
                    {colleague.role}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedColleague(colleague)}
                    className="text-xs font-semibold text-teal-600 hover:text-teal-700"
                  >
                    View Details →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Colleague Details Responsive Modal */}
      {selectedColleague && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white dark:bg-neutral-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="font-bold text-base text-neutral-900 dark:text-neutral-100">
                  {selectedColleague.name}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {selectedColleague.designation || 'Staff Member'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedColleague(null)}
                className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div className="space-y-6 pt-4">
              <div className="text-center py-2">
                {selectedColleague.profile_image ? (
                  <img
                    src={selectedColleague.profile_image}
                    alt={selectedColleague.name}
                    className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-teal-500 shadow-md mb-3"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 flex items-center justify-center font-bold text-2xl mx-auto shadow-sm mb-3">
                    {selectedColleague.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <h3 className="font-bold text-base text-neutral-900 dark:text-neutral-100">
                  {selectedColleague.name}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {selectedColleague.designation || 'Team Member'}
                </p>
                <div className="mt-2.5">
                  <StatusBadge label={selectedColleague.role.toUpperCase()} tone="teal" />
                </div>
              </div>

              <div className="space-y-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 text-xs">
                <div>
                  <p className="text-neutral-400 font-medium">Work Email</p>
                  <a
                    href={`mailto:${selectedColleague.email}`}
                    className="font-semibold text-teal-600 hover:underline mt-0.5 block truncate"
                  >
                    {selectedColleague.email}
                  </a>
                </div>
                {selectedColleague.phone && (
                  <div>
                    <p className="text-neutral-400 font-medium">Phone</p>
                    <a
                      href={`tel:${selectedColleague.phone}`}
                      className="font-semibold text-neutral-800 dark:text-neutral-200 mt-0.5 block"
                    >
                      {selectedColleague.phone}
                    </a>
                  </div>
                )}
                <div>
                  <p className="text-neutral-400 font-medium">Account Status</p>
                  <p className="font-semibold text-emerald-600 mt-0.5 capitalize">
                    {selectedColleague.status || 'Active'}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <a
                  href={`mailto:${selectedColleague.email}`}
                  className="flex-1 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-xs text-center hover:bg-teal-700 transition"
                >
                  Send Email
                </a>
                {selectedColleague.phone && (
                  <a
                    href={`tel:${selectedColleague.phone}`}
                    className="px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 font-semibold text-xs text-center hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
                  >
                    Call
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
