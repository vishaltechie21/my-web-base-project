import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile } from '../../types/user'

export default function Organizations() {
  const { data: me, loading } = useProfile()
  const [superAdmins, setSuperAdmins] = useState<CrmUserProfile[]>([])
  const [subsByOrg, setSubsByOrg] = useState<Record<string, CrmUserProfile[]>>({})
  const [userCountBySub, setUserCountBySub] = useState<Record<string, number>>({})
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!me || me.role !== 'administrator') return
    ;(async () => {
      setFetching(true)
      setError(null)
      try {
        const { data: sa, error: e1 } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'super_admin')
          .eq('parent_id', me.id)
          .order('created_at', { ascending: false })
        if (e1) throw e1
        const list = (sa as unknown as CrmUserProfile[]) ?? []
        setSuperAdmins(list)
        
        const byOrg: Record<string, CrmUserProfile[]> = {}
        if (list.length) {
          const orgIds = list.map((o) => o.id)
          const { data: subs, error: e2 } = await supabase
            .from('users')
            .select('*')
            .eq('role', 'sub_admin')
            .in('organization_id', orgIds)
          if (e2) throw e2
          const rows = (subs as unknown as CrmUserProfile[]) ?? []
          for (const o of list) byOrg[o.id] = []
          for (const r of rows) {
            const key = r.organization_id ?? ''
            if (!byOrg[key]) byOrg[key] = []
            byOrg[key].push(r)
          }
        }
        setSubsByOrg(byOrg)

        const allSubIds = Object.values(byOrg).flat().map((s) => s.id)
        if (allSubIds.length) {
          const { data: usersRows, error: e3 } = await supabase
            .from('users')
            .select('id,parent_id,role')
            .eq('role', 'user')
            .in('parent_id', allSubIds)
          if (e3) throw e3
          const counts: Record<string, number> = {}
          for (const r of (usersRows as unknown as Array<{ parent_id: string | null }>) ?? []) {
            const k = r.parent_id ?? ''
            counts[k] = (counts[k] ?? 0) + 1
          }
          setUserCountBySub(counts)
        } else {
          setUserCountBySub({})
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load organizations')
      } finally {
        setFetching(false)
      }
    })()
  }, [me])

  const empty = useMemo(() => !fetching && !error && superAdmins.length === 0, [fetching, error, superAdmins.length])
  const totalSubAdmins = useMemo(() => Object.values(subsByOrg).reduce((acc, list) => acc + list.length, 0), [subsByOrg])
  const totalUsers = useMemo(() => Object.values(userCountBySub).reduce((acc, n) => acc + n, 0), [userCountBySub])

  if (loading) return null

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        {/* Header */}
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
            Organizations
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Manage organizations, sub admins, and users from a unified dashboard.
          </p>
        </div>

        {/* KPI Cards */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:mb-8 sm:grid-cols-3 sm:gap-5 lg:gap-6">
          <StatCard label="Organizations" value={superAdmins.length} icon="🏢" gradient="from-blue-500 to-blue-600" />
          <StatCard label="Sub Admins" value={totalSubAdmins} icon="👥" gradient="from-indigo-500 to-indigo-600" />
          <StatCard label="Users" value={totalUsers} icon="👤" gradient="from-violet-500 to-violet-600" />
        </div>

        {/* Content */}
        <div className="space-y-5 sm:space-y-6">
          {fetching && (
            <div className="flex items-center justify-center rounded-xl bg-white p-12 shadow-sm">
              <div className="text-center">
                <div className="mb-3 inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent"></div>
                <p className="text-sm text-slate-600">Loading organizations...</p>
              </div>
            </div>
          )}
          
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="text-xl">⚠️</span>
                <div>
                  <h3 className="font-semibold text-red-900">Error Loading Data</h3>
                  <p className="mt-1 text-sm text-red-700">{error}</p>
                </div>
              </div>
            </div>
          )}
          
          {empty && (
            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-8 text-center shadow-sm sm:p-12 lg:p-16">
              <div className="mx-auto max-w-sm">
                <div className="mb-4 text-5xl">🏢</div>
                <h3 className="text-lg font-semibold text-slate-900 sm:text-xl">No organizations yet</h3>
                <p className="mt-2 text-sm text-slate-600">
                  Organizations you create will appear here with their sub admins and users.
                </p>
              </div>
            </div>
          )}

          {superAdmins.map((org) => (
            <OrganizationCard
              key={org.id}
              org={org}
              subAdmins={subsByOrg[org.id] ?? []}
              userCountBySub={userCountBySub}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function StatCard({ label, value, icon, gradient }: { label: string; value: number; icon: string; gradient: string }) {
  return (
    <div className="group relative overflow-hidden rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200 transition-all duration-300 hover:shadow-md hover:ring-slate-300">
      <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-0 transition-opacity duration-300 group-hover:opacity-5`}></div>
      <div className="relative">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-600">{label}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">{value}</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200 text-2xl transition-transform duration-300 group-hover:scale-110">
            {icon}
          </div>
        </div>
      </div>
    </div>
  )
}

function OrganizationCard({ org, subAdmins, userCountBySub }: { org: CrmUserProfile; subAdmins: CrmUserProfile[]; userCountBySub: Record<string, number> }) {
  const totalOrgUsers = subAdmins.reduce((acc, s) => acc + (userCountBySub[s.id] ?? 0), 0)

  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition-all duration-300 hover:shadow-md">
      <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600"></div>
      
      <div className="p-5 sm:p-6">
        {/* Org Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">{org.name}</h2>
            <p className="mt-1 text-sm text-slate-600">
              <span className="font-medium">Super Admin:</span> {org.email}
            </p>
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="blue">{subAdmins.length} Sub Admins</Badge>
            <Badge variant="violet">{totalOrgUsers} Users</Badge>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              {new Date(org.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </div>
        </div>

        {/* Sub Admins Section */}
        <div className="mt-6">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-600">
            Sub Admins ({subAdmins.length})
          </h3>
          
          {subAdmins.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm text-slate-600">No sub admins assigned to this organization</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Name
                      </th>
                      <th className="hidden px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 sm:table-cell">
                        Email
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Users
                      </th>
                      <th className="w-12 px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {subAdmins.map((sa) => (
                      <SubAdminRow key={sa.id} sub={sa} initialCount={userCountBySub[sa.id] ?? 0} />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Badge({ children, variant }: { children: React.ReactNode; variant: 'blue' | 'violet' }) {
  const styles = variant === 'blue'
    ? 'bg-blue-100 text-blue-800 ring-blue-600/20'
    : 'bg-violet-100 text-violet-800 ring-violet-600/20'
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${styles}`}>
      {children}
    </span>
  )
}

function SubAdminRow({ sub, initialCount }: { sub: CrmUserProfile; initialCount: number }) {
  const [count, setCount] = useState<number>(initialCount)
  const [open, setOpen] = useState(false)
  const [users, setUsers] = useState<CrmUserProfile[] | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setCount(initialCount)
  }, [initialCount])

  async function toggleOpen(): Promise<void> {
    if (!open && users === null) {
      setLoading(true)
      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'user')
        .eq('parent_id', sub.id)
        .order('created_at', { ascending: false })
      setUsers((data as unknown as CrmUserProfile[]) ?? [])
      setLoading(false)
    }
    setOpen((v) => !v)
  }

  return (
    <>
      <tr className="transition-colors hover:bg-slate-50">
        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              onClick={toggleOpen}
              className="flex h-6 w-6 items-center justify-center rounded transition-all hover:bg-slate-200"
              aria-label={open ? 'Collapse' : 'Expand'}
            >
              <svg
                className={`h-4 w-4 text-slate-600 transition-transform duration-200 ${open ? 'rotate-90' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-900">{sub.name}</p>
              <p className="truncate text-xs text-slate-600 sm:hidden">{sub.email}</p>
            </div>
          </div>
        </td>
        <td className="hidden px-4 py-3 text-sm text-slate-700 sm:table-cell">
          {sub.email}
        </td>
        <td className="px-4 py-3">
          <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-800">
            {count}
          </span>
        </td>
        <td className="px-4 py-3 text-right">
          <button
            onClick={toggleOpen}
            className="text-sm font-medium text-blue-600 hover:text-blue-800"
          >
            {open ? 'Hide' : 'View'}
          </button>
        </td>
      </tr>
      
      {open && (
        <tr>
          <td colSpan={4} className="bg-slate-50 px-4 py-4">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="h-6 w-6 animate-spin rounded-full border-3 border-blue-600 border-t-transparent"></div>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Users under {sub.name} ({(users ?? []).length})
                  </h4>
                </div>
                
                {(users ?? []).length === 0 ? (
                  <div className="p-6 text-center">
                    <p className="text-sm text-slate-600">No users assigned yet</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                            Name
                          </th>
                          <th className="hidden px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 sm:table-cell">
                            Email
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {(users ?? []).map((u) => (
                          <tr key={u.id} className="transition-colors hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-900">{u.name}</p>
                              <p className="text-xs text-slate-600 sm:hidden">{u.email}</p>
                            </td>
                            <td className="hidden px-4 py-3 text-sm text-slate-700 sm:table-cell">
                              {u.email}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                                  u.status === 'active'
                                    ? 'bg-green-100 text-green-800 ring-green-600/20'
                                    : 'bg-slate-100 text-slate-800 ring-slate-600/20'
                                }`}
                              >
                                {u.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                
                <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                    </svg>
                    <span>Temporary passwords are stored securely</span>
                  </div>
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  )
}