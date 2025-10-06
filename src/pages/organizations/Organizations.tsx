import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile } from '../../types/user'

export default function Organizations() {
  const navigate = useNavigate()
  const { data: me, loading } = useProfile()
  const [superAdmins, setSuperAdmins] = useState<CrmUserProfile[]>([])
  const [subsByOrg, setSubsByOrg] = useState<Record<string, CrmUserProfile[]>>({})
  const [userCountBySub, setUserCountBySub] = useState<Record<string, number>>({})
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleOrganizationClick = (organizationId: string, organizationName: string) => {
    // Navigate to organization details page
    navigate(`/organizations/${organizationId}`, { 
      state: { organizationName, organizationId } 
    })
  }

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
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="bg-gradient-to-r from-purple-600 via-purple-700 to-purple-800 p-8 relative">
            {/* Background Pattern */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white rounded-full -translate-y-32 translate-x-32"></div>
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-white rounded-full translate-y-24 -translate-x-24"></div>
              <div className="absolute top-1/2 left-1/2 w-32 h-32 bg-white rounded-full -translate-x-16 -translate-y-16"></div>
            </div>
            
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white mb-2">Organizations</h1>
                <p className="text-purple-100 text-lg">Track organizations, sub admins, and users at a glance</p>
              </div>
              
              <div className="hidden sm:flex items-center space-x-4">
                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-6 mb-8 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="ORGANIZATIONS" value={superAdmins.length} icon="🏢" />
        <StatCard label="SUB ADMINS" value={totalSubAdmins} icon="👨‍💼" />
        <StatCard label="USERS" value={totalUsers} icon="👥" />
      </div>

      <div className="space-y-6">
        {fetching && <div className="text-sm text-slate-600">Loading…</div>}
        {error && <div className="text-sm text-red-700">{error}</div>}
        {empty && (
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-12 text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-purple-100 to-purple-200 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🏢</span>
            </div>
            <div className="text-lg font-semibold text-slate-900 mb-2">No organizations yet</div>
            <div className="text-sm text-slate-600">Organizations you create will appear here</div>
          </div>
        )}

        {superAdmins.map((org) => (
          <div key={org.id} className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden group hover:shadow-xl transition-all duration-300 hover:scale-[1.01]">
            <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
                    <span className="text-white font-bold text-lg">
                      {org.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <button 
                      onClick={() => handleOrganizationClick(org.id, org.name)}
                      className="text-xl font-bold text-purple-900 hover:text-purple-700 transition-colors cursor-pointer"
                    >
                      {org.name}
                    </button>
                    <div className="text-sm text-purple-600">Super Admin: {org.email}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{(subsByOrg[org.id] ?? []).length} Sub Admins</Badge>
                  <Badge variant="neutral">{(subsByOrg[org.id] ?? []).reduce((acc, s) => acc + (userCountBySub[s.id] ?? 0), 0)} Users</Badge>
                  <span className="text-xs text-slate-500 bg-slate-100 px-3 py-1 rounded-full">Created: {new Date(org.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
            <div className="p-6">
              <div className="mt-3">
                <h3 className="text-sm font-semibold text-purple-900 flex items-center mb-4">
                  <svg className="w-4 h-4 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  Sub Admins
                </h3>
                <div className="overflow-x-auto rounded-xl border border-purple-200 bg-gradient-to-r from-purple-50/50 to-purple-100/50">
                  <table className="min-w-[640px] w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-purple-200 bg-gradient-to-r from-purple-100 to-purple-50">
                        <th className="px-4 py-3 font-semibold text-purple-900">Name</th>
                        <th className="px-4 py-3 font-semibold text-purple-900">Email</th>
                        <th className="px-4 py-3 font-semibold text-purple-900">Users under</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-200/60">
                      {(subsByOrg[org.id] ?? []).length === 0 && (
                        <tr>
                          <td className="px-4 py-3 text-slate-600" colSpan={3}>No sub admins</td>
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
        ))}
      </div>
    </div>
  )
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: string }) {
  const gradients = {
    'ORGANIZATIONS': 'from-blue-500 to-blue-600',
    'SUB ADMINS': 'from-emerald-500 to-emerald-600', 
    'USERS': 'from-purple-500 to-purple-600'
  }
  
  const gradient = gradients[label as keyof typeof gradients] || 'from-purple-500 to-purple-600'
  
  return (
    <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden group hover:shadow-xl transition-all duration-300 hover:scale-[1.02]">
      <div className={`bg-gradient-to-r ${gradient} p-6`}>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-white/80 text-sm font-medium uppercase tracking-wide">{label}</div>
            <div className="text-3xl font-bold text-white mt-1">{value}</div>
          </div>
          <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
            <span className="text-2xl">{icon}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function Badge({ children, variant = 'primary' }: { children: React.ReactNode; variant?: 'primary' | 'neutral' }) {
  const styles = variant === 'primary'
    ? 'bg-purple-100/80 text-purple-800 ring-1 ring-inset ring-purple-500/20'
    : 'bg-emerald-100/80 text-emerald-800 ring-1 ring-inset ring-emerald-500/20'
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${styles}`}>{children}</span>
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
      <tr className="hover:bg-purple-50/50 transition-colors">
        <td className="px-4 py-3 font-medium text-slate-900">
          <button 
            className="mr-3 rounded w-6 h-6 inline-flex items-center justify-center text-purple-600 hover:bg-purple-100 transition-all duration-200" 
            style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}
            aria-label={open ? 'Collapse' : 'Expand'} 
            onClick={toggleOpen}
          >
            ▸
          </button>
          {sub.name}
        </td>
        <td className="px-4 py-3 text-slate-700">{sub.email}</td>
        <td className="px-4 py-3">
          <span className="inline-flex items-center rounded-full bg-purple-100 px-3 py-1 text-xs font-medium text-purple-800">{count}</span>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={3} className="bg-purple-50/50 p-0">
            <div className="px-4 py-3">
              <div className="text-sm font-semibold text-purple-900 flex items-center mb-3">
                <svg className="w-4 h-4 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                </svg>
                Users
              </div>
              <div className="overflow-x-auto rounded-lg border border-purple-200 bg-white shadow-sm">
                <table className="min-w-[560px] w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-purple-200 bg-gradient-to-r from-purple-100 to-purple-50">
                      <th className="px-4 py-3 font-semibold text-purple-900">Name</th>
                      <th className="px-4 py-3 font-semibold text-purple-900">Email</th>
                      <th className="px-4 py-3 font-semibold text-purple-900">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-200/60">
                    {(users ?? []).length === 0 && (
                      <tr>
                        <td className="px-4 py-3 text-slate-600" colSpan={3}>No users</td>
                      </tr>
                    )}
                    {(users ?? []).map((u) => (
                      <tr key={u.id} className="hover:bg-purple-50/50">
                        <td className="px-4 py-3">{u.name}</td>
                        <td className="px-4 py-3">{u.email}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${
                            u.status === 'active' 
                              ? 'bg-emerald-100/80 text-emerald-800 ring-1 ring-inset ring-emerald-500/20' 
                              : 'bg-slate-100/80 text-slate-800 ring-1 ring-inset ring-slate-500/20'
                          }`}>
                            {u.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t border-purple-200 p-3 text-xs text-purple-600 bg-purple-50/50">
                  <span className="inline-flex items-center gap-2">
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