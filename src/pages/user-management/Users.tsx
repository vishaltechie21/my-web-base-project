import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile } from '../../types/user'

export default function Users() {
  const { data: profile } = useProfile()
  const [users, setUsers] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    async function loadUsers() {
      try {
        if (!profile?.id) return

        // First get all sub admins under this super admin
        const { data: subAdmins, error: subError } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', profile.id)
          .eq('role', 'sub_admin')

        if (subError) throw subError

        // Then get all users under those sub admins
        const subAdminIds = (subAdmins as { id: string }[]).map(sa => sa.id)
        
        if (subAdminIds.length === 0) {
          setUsers([])
          return
        }

        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('*, users!parent_id(*)')
          .in('parent_id', subAdminIds)
          .eq('role', 'user')
          .order('created_at', { ascending: false })

        if (userError) throw userError

        if (isMounted) {
          setUsers(userData as CrmUserProfile[] ?? [])
          setError(null)
        }
      } catch (e) {
        if (isMounted) {
          setError(e instanceof Error ? e.message : 'Failed to load users')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadUsers()
    return () => {
      isMounted = false
    }
  }, [profile?.id])

  return (
    <div className="mx-auto w-full max-w-7xl p-3 sm:p-4 lg:p-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-theme-primary sm:text-2xl">Users</h1>
          <p className="text-sm text-theme-secondary">View all users under your sub administrators.</p>
        </div>
      </div>

      <div className="mt-4">
        {loading && (
          <div className="text-sm text-theme-secondary">Loading users...</div>
        )}

        {error && (
          <div className="rounded-lg border border-error-light bg-error-light px-4 py-3 text-sm text-error">
            {error}
          </div>
        )}

        {!loading && !error && users.length === 0 && (
          <div className="rounded-2xl border border-dashed bg-white p-8 text-center">
            <div className="text-2xl mb-2">👤</div>
            <div className="text-sm font-medium text-theme-primary">No users yet</div>
            <div className="mt-1 text-xs text-theme-secondary">Users under your sub admins will appear here</div>
          </div>
        )}

        <div className="mt-4 overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="min-w-full divide-y divide-neutral-200">
            <thead>
              <tr className="bg-neutral-50">
                <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-theme-primary">Name</th>
                <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-theme-primary">Email</th>
                <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-theme-primary">Sub Admin</th>
                <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-theme-primary">Status</th>
                <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-theme-primary">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-neutral-50">
                  <td className="whitespace-nowrap px-3 py-4 text-sm font-medium text-theme-primary">{user.name}</td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm text-theme-secondary">{user.email}</td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm text-theme-secondary">
                    {(user as any).users?.name || 'Unknown'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                      user.status === 'active'
                        ? 'bg-success-light/80 text-success-dark ring-1 ring-inset ring-success/20'
                        : 'bg-neutral-100 text-neutral-800 ring-1 ring-inset ring-neutral-500'
                    }`}>
                      {user.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm text-theme-secondary">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
