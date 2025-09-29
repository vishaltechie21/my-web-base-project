import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'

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
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Industry</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {row.salutation ? `${row.salutation} ` : ''}{row.first_name ? `${row.first_name} ` : ''}{row.last_name ?? '-'}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{row.company ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{row.email ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{row.phone ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{row.lead_source ?? '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                      row.status === 'Qualified' 
                        ? 'bg-green-100/80 text-green-800 ring-1 ring-inset ring-green-500/20'
                        : row.status === 'Contacted'
                        ? 'bg-blue-100/80 text-blue-800 ring-1 ring-inset ring-blue-500/20'
                        : row.status === 'Attempted to Contact'
                        ? 'bg-yellow-100/80 text-yellow-800 ring-1 ring-inset ring-yellow-500/20'
                        : row.status === 'Not Contacted'
                        ? 'bg-slate-100/80 text-slate-800 ring-1 ring-inset ring-slate-500/20'
                        : 'bg-red-100/80 text-red-800 ring-1 ring-inset ring-red-500/20'
                    }`}>
                      {row.status ?? 'Not Contacted'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{row.industry ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{new Date(row.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}


