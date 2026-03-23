import { useState, useEffect } from 'react'
import { supabase } from '../../../../supabase/lib/supabase'

interface SubscriptionInfo {
  id: string
  user_id: string
  status: string
  start_date: string
  end_date: string
  plan: {
    plan_name: string
  }
  client: {
    full_name: string
    email: string
    phone: string
  }
}

export default function ClientSubscriptions() {
  const [subscriptions, setSubscriptions] = useState<SubscriptionInfo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchSubscriptions()
  }, [])

  const fetchSubscriptions = async () => {
    setLoading(true)
    // We join with clients table for client details
    const { data: subs, error } = await supabase
      .from('user_subscriptions')
      .select(`
        *,
        plan:subscription_plans(plan_name),
        client:clients(full_name, email, phone)
      `)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching subscriptions:', error)
    } else {
      // Filter out subs where client data couldn't be fetched (if any)
      setSubscriptions((subs as unknown as SubscriptionInfo[]) || [])
    }
    setLoading(false)
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-users-viewfinder text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Client Subscriptions</h1>
              <p className="text-neutral-600 text-lg">Monitor active and expired plans across all platform clients.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
              <input 
                type="text" 
                placeholder="Search clients..." 
                className="pl-10 pr-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm focus:ring-2 focus:ring-primary/20 outline-none w-64 shadow-sm"
              />
            </div>
            <button className="p-2.5 bg-white border border-neutral-200 rounded-xl text-neutral-600 hover:bg-neutral-50 shadow-sm transition-all">
              <i className="fas fa-filter"></i>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-background-secondary rounded-xl shadow-lg border border-neutral-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200">
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Client</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Active Plan</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Validity Period</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading ? (
                [1, 2, 3, 4].map(i => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={5} className="px-6 py-6"><div className="h-4 bg-neutral-100 rounded w-full"></div></td>
                  </tr>
                ))
              ) : subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-neutral-500">
                    <div className="flex flex-col items-center">
                      <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mb-4">
                        <i className="fas fa-info-circle text-3xl text-neutral-300"></i>
                      </div>
                      <p className="font-medium">No active subscriptions found.</p>
                      <p className="text-sm mt-1">New subscriptions will appear here automatically.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                subscriptions.map(sub => (
                  <tr key={sub.id} className="hover:bg-neutral-50/50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                          <span className="text-primary font-bold text-sm">
                            {sub.client?.full_name ? sub.client.full_name.charAt(0) : '?'}
                          </span>
                        </div>
                        <div>
                          <div className="font-bold text-neutral-800">{sub.client?.full_name || 'Unknown Client'}</div>
                          <div className="text-xs text-neutral-500">{sub.client?.email || 'No email provided'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <div className="w-2 h-2 rounded-full bg-primary mr-2"></div>
                        <span className="font-semibold text-neutral-700">
                          {sub.plan?.plan_name || 'Legacy Plan'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center w-fit gap-1.5 ${
                        sub.status === 'active' 
                          ? 'bg-success/10 text-success' 
                          : sub.status === 'expired' 
                            ? 'bg-error/10 text-error' 
                            : 'bg-neutral-100 text-neutral-500'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          sub.status === 'active' ? 'bg-success' : sub.status === 'expired' ? 'bg-error' : 'bg-neutral-400'
                        }`}></span>
                        {sub.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-600">
                      <div className="flex flex-col">
                        <span className="font-medium text-neutral-700">{new Date(sub.start_date).toLocaleDateString()}</span>
                        <span className="text-xs text-neutral-400 flex items-center gap-1 mt-0.5">
                          <i className="fas fa-arrow-right text-[10px]"></i>
                          Expires {new Date(sub.end_date).toLocaleDateString()}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="p-2 text-neutral-400 hover:text-primary hover:bg-neutral-100 rounded-lg transition-all opacity-0 group-hover:opacity-100">
                        <i className="fas fa-ellipsis-h"></i>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

