import { useEffect, useState } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import { useProfile } from '../hooks/useProfile'
import type { CrmUserProfile } from '../types/user'

export default function People() {
  const { data: me, loading } = useProfile()
  const [rows, setRows] = useState<CrmUserProfile[]>([])
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!me) return
    ;(async () => {
      setFetching(true)
      setError(null)
      try {
        let query = supabase.from('users').select('*')
        if (me.role === 'administrator') {
          // Admin sees super admins they created
          query = query.eq('role', 'super_admin').eq('parent_id', me.id)
        } else if (me.role === 'super_admin') {
          // Super Admin sees sub admins under them
          query = query.eq('role', 'sub_admin').eq('parent_id', me.id)
        } else if (me.role === 'sub_admin') {
          // Sub Admin sees users under them
          query = query.eq('role', 'user').eq('parent_id', me.id)
        } else {
          query = query.limit(0)
        }
        const { data, error } = await query.order('created_at', { ascending: false })
        if (error) throw error
        setRows((data as unknown as CrmUserProfile[]) ?? [])
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        setFetching(false)
      }
    })()
  }, [me])

  if (loading) return null

  return (
    <div className="mx-auto w-full max-w-7xl p-3 sm:p-4 lg:p-6">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">People</h1>
          <p className="text-sm text-slate-600">
            {me?.role === 'administrator' && 'Super Admins you created'}
            {me?.role === 'super_admin' && 'Sub Admins under your organization'}
            {me?.role === 'sub_admin' && 'Users under you'}
            {me?.role === 'user' && 'No child entities'}
          </p>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border bg-white">
        <table className="min-w-[640px] w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-slate-50 text-slate-600">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {fetching && (
              <tr>
                <td className="px-4 py-3 text-slate-600" colSpan={4}>Loading…</td>
              </tr>
            )}
            {error && !fetching && (
              <tr>
                <td className="px-4 py-3 text-red-700" colSpan={4}>{error}</td>
              </tr>
            )}
            {!fetching && !error && rows.length === 0 && (
              <tr>
                <td className="px-4 py-3 text-slate-600" colSpan={4}>No records found</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                <td className="px-4 py-3 text-slate-700">{r.email}</td>
                <td className="px-4 py-3 text-slate-700 capitalize">{r.role.replace('_', ' ')}</td>
                <td className="px-4 py-3 text-slate-700">{new Date(r.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}


