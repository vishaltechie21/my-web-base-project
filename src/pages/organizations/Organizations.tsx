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
        // 1) Fetch super admins created by this admin (orgs)
        const { data: sa, error: e1 } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'super_admin')
          .eq('parent_id', me.id)
          .order('created_at', { ascending: false })
        if (e1) throw e1
        const list = (sa as unknown as CrmUserProfile[]) ?? []
        setSuperAdmins(list)
        // 2) Fetch sub admins for each org id (organization_id === super_admin.id)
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

        // 3) Fetch users for all loaded sub admins in a single query and build counts per sub admin
        const allSubIds = Object.values(byOrg).flat().map((s) => s.id)
        if (allSubIds.length) {
          const { data: usersRows, error: e3 } = await supabase
            .from('users')
            .select('id,parent_id,role')
            .eq('role', 'user')
            .in('parent_id', allSubIds)
          if (e3) throw e3
          const counts: Record<string, number> = {}
          for (const r of (usersRows as unknown as Array<{ parent_id: string | null }> ) ?? []) {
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
    <div className="mx-auto w-full max-w-7xl p-3 sm:p-4 lg:p-6 bg-slate-50/50">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent sm:text-3xl">Organizations</h1>
          <p className="text-sm text-slate-600">Track organizations, sub admins, and users at a glance.</p>
        </div>
      </div>

      {/* KPI cards */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="ORGANIZATIONS" value={superAdmins.length} icon="🏢" />
        <StatCard label="SUB ADMINS" value={totalSubAdmins} icon="👥" />
        <StatCard label="USERS" value={totalUsers} icon="👤" />
      </div>

      <div className="mt-4 space-y-4">
        {fetching && <div className="text-sm text-slate-600">Loading…</div>}
        {error && <div className="text-sm text-red-700">{error}</div>}
        {empty && (
          <div className="rounded-2xl border border-dashed bg-white p-8 text-center">
            <div className="text-2xl mb-2">🏢</div>
            <div className="text-sm font-medium text-slate-900">No organizations yet</div>
            <div className="mt-1 text-xs text-slate-600">Organizations you create will appear here</div>
          </div>
        )}

        {superAdmins.map((org) => (
          <div key={org.id} className="rounded-2xl bg-gradient-to-r from-blue-600/20 via-indigo-500/20 to-violet-500/20 p-[1.5px] group transition-all duration-300 hover:scale-[1.01]">
          <div className="rounded-2xl bg-white overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 opacity-80" />
            <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-lg font-semibold text-slate-900">{org.name}</div>
                <div className="text-xs text-slate-600">Super Admin: {org.email}</div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Badge>{(subsByOrg[org.id] ?? []).length} Sub Admins</Badge>
                <Badge variant="neutral">{(subsByOrg[org.id] ?? []).reduce((acc, s) => acc + (userCountBySub[s.id] ?? 0), 0)} Users</Badge>
                <span className="text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">Created: {new Date(org.created_at).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="mt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sub Admins</h3>
              <div className="mt-2 overflow-x-auto rounded-xl border bg-slate-50/50">
                <table className="min-w-[640px] w-full text-left text-sm">
                  <thead>
                    <tr className="border-b bg-white text-slate-600">
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Email</th>
                      <th className="px-3 py-2 font-medium">Users under</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {(subsByOrg[org.id] ?? []).length === 0 && (
                      <tr>
                        <td className="px-3 py-2 text-slate-600" colSpan={3}>No sub admins</td>
                      </tr>
                    )}
                    {(subsByOrg[org.id] ?? []).map((sa) => (
                      <SubAdminRow key={sa.id} sub={sa} initialCount={userCountBySub[sa.id] ?? 0} />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </div>
          </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: string }) {
  return (
    <div className="rounded-2xl bg-gradient-to-r from-blue-600/20 via-indigo-500/20 to-violet-500/20 p-[1.5px] group transition-all duration-300 hover:scale-[1.02]">
      <div className="rounded-2xl bg-white p-4 h-full">
        <div className="flex items-center gap-2">
          <span className="text-xl">{icon}</span>
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">{label}</div>
        </div>
        <div className="mt-1 text-3xl font-semibold text-slate-900">{value}</div>
      </div>
    </div>
  )
}

function Badge({ children, variant = 'primary' }: { children: React.ReactNode; variant?: 'primary' | 'neutral' }) {
  const styles = variant === 'primary'
    ? 'bg-blue-100/80 text-blue-800 ring-1 ring-inset ring-blue-500/20'
    : 'bg-violet-100/80 text-violet-800 ring-1 ring-inset ring-violet-500/20'
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 ${styles}`}>{children}</span>
}

function SubAdminRow({ sub, initialCount }: { sub: CrmUserProfile; initialCount: number }) {
  const [count, setCount] = useState<number>(initialCount)
  const [open, setOpen] = useState(false)
  const [users, setUsers] = useState<CrmUserProfile[] | null>(null)
  useEffect(() => {
    setCount(initialCount)
  }, [initialCount])

  async function toggleOpen(): Promise<void> {
    if (!open && users === null) {
      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'user')
        .eq('parent_id', sub.id)
        .order('created_at', { ascending: false })
      setUsers((data as unknown as CrmUserProfile[]) ?? [])
    }
    setOpen((v) => !v)
  }

  return (
    <>
      <tr className="hover:bg-white transition-colors">
        <td className="px-3 py-2 font-medium text-slate-900">
          <button 
            className="mr-2 rounded w-5 h-5 inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-transform duration-200" 
            style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}
            aria-label={open ? 'Collapse' : 'Expand'} 
            onClick={toggleOpen}
          >
            ▸
          </button>
          {sub.name}
        </td>
        <td className="px-3 py-2 text-slate-700">{sub.email}</td>
        <td className="px-3 py-2">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{count}</span>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={3} className="bg-slate-100/50 p-0">
            <div className="px-3 py-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Users</div>
              <div className="mt-2 overflow-x-auto rounded-lg border bg-white shadow-sm">
                <table className="min-w-[560px] w-full text-left text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50/80 text-slate-600">
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Email</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(users ?? []).length === 0 && (
                      <tr>
                        <td className="px-3 py-2 text-slate-600" colSpan={3}>No users</td>
                      </tr>
                    )}
                    {(users ?? []).map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/50">
                        <td className="px-3 py-2">{u.name}</td>
                        <td className="px-3 py-2">{u.email}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            u.status === 'active' 
                              ? 'bg-green-100/80 text-green-800 ring-1 ring-inset ring-green-500/20' 
                              : 'bg-slate-100/80 text-slate-800 ring-1 ring-inset ring-slate-500/20'
                          }`}>
                            {u.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t p-2 text-xs text-slate-500 bg-slate-50/50">
                  <span className="inline-flex items-center gap-1">
                    <span>🔒</span>
                    Users added. Temporary passwords are stored securely.
                  </span>
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}


