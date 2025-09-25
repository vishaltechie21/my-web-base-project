import { useEffect, useState } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import type { Database } from '../../supabase/types/database.types'

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function Leads() {
  const [rows, setRows] = useState<LeadRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    ;(async () => {
      setLoading(true)
      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .order('created_at', { ascending: false })
      if (!isMounted) return
      if (error) {
        setError(error.message)
        setRows([])
      } else {
        setRows(data ?? [])
      }
      setLoading(false)
    })()
    return () => { isMounted = false }
  }, [])

  return (
    <div className="mx-auto w-full max-w-7xl">
      <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Leads</h1>
      <div className="mt-4 overflow-x-auto rounded-xl border bg-white">
        {loading ? (
          <div className="p-6 text-slate-600">Loading...</div>
        ) : error ? (
          <div className="p-6 text-red-700">{error}</div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-slate-600">No leads found. Import some using Import Leads.</div>
        ) : (
          <table className="min-w-[960px] w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-medium">Full Name</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">Activity Time</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{row.full_name ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{row.company ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{row.email ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{row.phone ?? '-'}</td>
                  <td className="px-4 py-3">
                    {row.priority ? (
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${row.priority === 'High' ? 'bg-red-50 text-red-700' : row.priority === 'Urgent' ? 'bg-orange-50 text-orange-700' : 'bg-blue-50 text-blue-700'}`}>
                        {row.priority}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{row.activity_time ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}


