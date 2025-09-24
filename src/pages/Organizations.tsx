import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import { useProfile } from '../hooks/useProfile'
import type { CrmUserProfile } from '../types/user'
import { generateTempPassword, hashPassword } from '../utils/hash'

export default function Organizations() {
  const { data: me, loading } = useProfile()
  const [superAdmins, setSuperAdmins] = useState<CrmUserProfile[]>([])
  const [subsByOrg, setSubsByOrg] = useState<Record<string, CrmUserProfile[]>>({})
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
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load organizations')
      } finally {
        setFetching(false)
      }
    })()
  }, [me])

  const empty = useMemo(() => !fetching && !error && superAdmins.length === 0, [fetching, error, superAdmins.length])

  if (loading) return null

  return (
    <div className="mx-auto w-full max-w-7xl p-3 sm:p-4 lg:p-6">
      <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Organizations</h1>

      <div className="mt-4 space-y-4">
        {fetching && <div className="text-sm text-slate-600">Loading…</div>}
        {error && <div className="text-sm text-red-700">{error}</div>}
        {empty && <div className="text-sm text-slate-600">No organizations yet.</div>}

        {superAdmins.map((org) => (
          <div key={org.id} className="rounded-xl border bg-white p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-800">{org.name}</div>
                <div className="text-xs text-slate-600">Super Admin: {org.email}</div>
              </div>
              <div className="text-xs text-slate-600">Created: {new Date(org.created_at).toLocaleDateString()}</div>
            </div>

            <div className="mt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sub Admins</h3>
              <div className="mt-2 overflow-x-auto rounded-lg border">
                <table className="min-w-[640px] w-full text-left text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Email</th>
                      <th className="px-3 py-2 font-medium">Users under</th>
                      <th className="px-3 py-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(subsByOrg[org.id] ?? []).length === 0 && (
                      <tr>
                        <td className="px-3 py-2 text-slate-600" colSpan={4}>No sub admins</td>
                      </tr>
                    )}
                    {(subsByOrg[org.id] ?? []).map((sa) => (
                      <SubAdminRow key={sa.id} sub={sa} />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SubAdminRow({ sub }: { sub: CrmUserProfile }) {
  const [count, setCount] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const [users, setUsers] = useState<CrmUserProfile[] | null>(null)
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    ;(async () => {
      const { count } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'user')
        .eq('parent_id', sub.id)
      setCount(count ?? 0)
    })()
  }, [sub.id])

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

  async function addUsers(n: number): Promise<void> {
    setAdding(true)
    try {
      for (let i = 0; i < n; i++) {
        const newId = crypto.randomUUID()
        const name = `${sub.name} User ${Date.now().toString().slice(-4)}-${i + 1}`
        const email = `${sub.email.split('@')[0]}+user${Date.now().toString().slice(-4)}${i + 1}@${sub.email.split('@')[1]}`
        const { error } = await supabase.from('users').insert({
          id: newId,
          name,
          email,
          role: 'user',
          parent_id: sub.id,
          organization_id: sub.organization_id,
          status: 'active',
        })
        if (error) throw new Error(error.message)
        const plain = generateTempPassword()
        const hash = await hashPassword(plain)
        await supabase.from('passwords').upsert({ user_id: newId, password_hash: hash })
      }
      setCount((c) => (c ?? 0) + n)
      if (open) {
        setUsers(null)
        await toggleOpen()
      }
    } finally {
      setAdding(false)
    }
  }

  return (
    <>
      <tr className="hover:bg-slate-50">
        <td className="px-3 py-2 font-medium text-slate-900">
          <button className="mr-2 rounded px-1 text-slate-600 hover:bg-slate-100" aria-label={open ? 'Collapse' : 'Expand'} onClick={toggleOpen}>
            {open ? '▾' : '▸'}
          </button>
          {sub.name}
        </td>
        <td className="px-3 py-2 text-slate-700">{sub.email}</td>
        <td className="px-3 py-2 text-slate-700">{count ?? '—'}</td>
        <td className="px-3 py-2 text-right">
          <div className="inline-flex items-center gap-2">
            <button className="rounded border px-2 py-1 text-xs" disabled={adding} onClick={() => addUsers(1)}>+1 user</button>
            <button className="rounded border px-2 py-1 text-xs" disabled={adding} onClick={() => addUsers(5)}>+5 users</button>
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={4} className="bg-slate-50 p-0">
            <div className="px-3 py-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Users</div>
              <div className="mt-2 overflow-x-auto rounded border bg-white">
                <table className="min-w-[560px] w-full text-left text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Email</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(users ?? []).length === 0 && (
                      <tr>
                        <td className="px-3 py-2 text-slate-600" colSpan={3}>No users</td>
                      </tr>
                    )}
                    {(users ?? []).map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2">{u.name}</td>
                        <td className="px-3 py-2">{u.email}</td>
                        <td className="px-3 py-2">{u.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="p-2 text-xs text-slate-500">Users added. Temporary passwords are stored securely.</div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}


