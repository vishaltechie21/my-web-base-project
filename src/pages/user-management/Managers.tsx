import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile } from '../../types/user'

export default function Managers() {
  const { data: profile } = useProfile()
  const [managers, setManagers] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    async function loadManagers() {
      try {
        if (!profile?.id) return

        const { data, error: queryError } = await supabase
          .from('users')
          .select('*, users!parent_id(*)')
          .eq('parent_id', profile.id)
          .eq('role', 'manager')
          .order('created_at', { ascending: false })

        if (queryError) throw queryError

        if (isMounted) {
          setManagers(data as CrmUserProfile[] ?? [])
          setError(null)
        }
      } catch (e) {
        if (isMounted) {
          setError(e instanceof Error ? e.message : 'Failed to load managers')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadManagers()
    return () => {
      isMounted = false
    }
  }, [profile?.id])

  return (
    <div className="mx-auto w-full max-w-7xl p-3 sm:p-4 lg:p-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-theme-primary sm:text-2xl">Managers</h1>
          <p className="text-sm text-theme-secondary">Manage your managers and their agents.</p>
        </div>
      </div>

      <div className="mt-4">
        {loading && (
          <div className="text-sm text-theme-secondary">Loading managers...</div>
        )}

        {error && (
          <div className="rounded-lg border border-error-light bg-error-light px-4 py-3 text-sm text-error">
            {error}
          </div>
        )}

        {!loading && !error && managers.length === 0 && (
          <div className="rounded-2xl border border-dashed bg-white p-8 text-center">
            <div className="text-2xl mb-2">👥</div>
            <div className="text-sm font-medium text-theme-primary">No managers yet</div>
            <div className="mt-1 text-xs text-theme-secondary">Managers you add will appear here</div>
          </div>
        )}

        <div className="mt-4 space-y-4">
          {managers.map((admin) => (
            <div key={admin.id} className="rounded-2xl bg-gradient-to-r from-primary-200 via-primary-300 to-primary-400 p-[1.5px]">
              <div className="rounded-2xl bg-white overflow-hidden">
                <div className="h-1 w-full bg-gradient-to-r from-primary via-primary-500 to-primary-dark opacity-80" />
                <div className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-semibold text-theme-primary">{admin.name}</div>
                      <div className="text-xs text-theme-secondary">{admin.email}</div>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="inline-flex items-center rounded-full bg-primary-100/80 px-2 py-0.5 text-xs font-medium text-primary-dark ring-1 ring-inset ring-primary/20">
                        Manager
                      </span>
                      <span className="text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full">
                        Created: {new Date(admin.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
