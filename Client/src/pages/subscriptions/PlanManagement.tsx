import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import Swal from 'sweetalert2'
import type { Database } from '../../../supabase/types/database.types'

type SubscriptionPlanRow = Database['public']['Tables']['subscription_plans']['Row']
type SubscriptionPlanInsert = Database['public']['Tables']['subscription_plans']['Insert']
type SubscriptionPlanUpdate = Database['public']['Tables']['subscription_plans']['Update']

interface Plan {
  id: string
  plan_name: string
  price: number | null
  max_active_listings: number
  duration_days: number
  status: string
}

export default function PlanManagement() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null)
  const [formData, setFormData] = useState<Partial<Plan>>({
    plan_name: '',
    price: 0,
    max_active_listings: 1,
    duration_days: 30,
    status: 'active'
  })
  const [stats, setStats] = useState({
    totalSubscribers: 0,
    monthlyRevenue: 0
  })

  useEffect(() => {
    fetchPlans()
  }, [])

  const fetchPlans = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('subscription_plans')
      .select('*')
      .order('created_at', { ascending: false })
    
    if (error) {
      console.error('Error fetching plans:', error)
    } else {
      setPlans((data || []) as Plan[])
      
      // Fetch stats
      const { data: subs, error: subsError } = await supabase
        .from('user_subscriptions')
        .select('*, plan:subscription_plans(price)')
        .eq('status', 'active')
      
      if (!subsError && subs) {
        const totalSubscribers = subs.length
        const monthlyRevenue = (subs as Array<{ plan: { price: number } | null }>).reduce(
          (acc, sub) => acc + (sub.plan?.price || 0), 
          0
        )
        setStats({ totalSubscribers, monthlyRevenue })
      }
    }
    setLoading(false)
  }

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      if (editingPlan) {
        const updatePayload: SubscriptionPlanUpdate = {
          plan_name: formData.plan_name,
          price: formData.price,
          max_active_listings: formData.max_active_listings,
          duration_days: formData.duration_days,
          status: formData.status
        }
        const { error } = await supabase
          .from('subscription_plans')
          .update(updatePayload)
          .eq('id', editingPlan.id)
        
        if (error) throw error
        Swal.fire('Updated!', 'Plan updated successfully', 'success')
      } else {
        const insertPayload: SubscriptionPlanInsert = {
          plan_name: formData.plan_name || '',
          price: formData.price ?? 0,
          max_active_listings: formData.max_active_listings ?? 1,
          duration_days: formData.duration_days ?? 30,
          status: formData.status || 'active'
        }
        const { error } = await supabase
          .from('subscription_plans')
          .insert([insertPayload])
        
        if (error) throw error
        Swal.fire('Created!', 'Plan created successfully', 'success')
      }

      setIsModalOpen(false)
      setEditingPlan(null)
      setFormData({ plan_name: '', price: 0, max_active_listings: 1, duration_days: 30, status: 'active' })
      fetchPlans()
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Something went wrong'
      Swal.fire('Error', errorMessage, 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: "You won't be able to revert this!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!'
    })

    if (result.isConfirmed) {
      const { error } = await supabase.from('subscription_plans').delete().eq('id', id)
      if (error) {
        Swal.fire('Error', error.message, 'error')
      } else {
        fetchPlans()
        Swal.fire('Deleted!', 'Plan has been deleted.', 'success')
      }
    }
  }

  const openEditModal = (plan: Plan) => {
    setEditingPlan(plan)
    setFormData(plan)
    setIsModalOpen(true)
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-list-ul text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Subscription Plans</h1>
              <p className="text-neutral-600 text-lg">Manage tiers and listing limits for your platform.</p>
            </div>
          </div>
          <button
            onClick={() => {
              setEditingPlan(null);
              setFormData({ plan_name: '', price: 0, max_active_listings: 1, duration_days: 30, status: 'active' });
              setIsModalOpen(true);
            }}
            className="bg-primary text-white px-6 py-3 rounded-xl font-semibold shadow-lg hover:bg-primary-dark transition-all flex items-center justify-center gap-2"
          >
            <i className="fas fa-plus"></i> Add New Plan
          </button>
        </div>
      </div>

      {/* Stats Section */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 mb-8">
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-users text-xl text-primary"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Total Subscribers</p>
              <p className="text-2xl font-bold text-neutral-900">{stats.totalSubscribers.toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-success/10 rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-check-circle text-xl text-success"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Active Plans</p>
              <p className="text-2xl font-bold text-neutral-900">{plans.filter(p => p.status === 'active').length}</p>
            </div>
          </div>
        </div>
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-warning/10 rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-indian-rupee-sign text-xl text-warning"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Monthly Revenue</p>
              <p className="text-2xl font-bold text-neutral-900">₹{stats.monthlyRevenue.toLocaleString()}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Plans Table Section */}
      <div className="bg-background-secondary rounded-lg shadow-lg border border-neutral-200 overflow-hidden">
        <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-layer-group w-5 h-5 mr-2 text-neutral-600"></i>
            Subscription Tiers
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
              <input 
                type="text" 
                placeholder="Search plans..." 
                className="pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 outline-none w-64"
              />
            </div>
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200">
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Plan Name</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Price (₹)</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Listing Limit</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Duration</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-xs font-bold text-neutral-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading ? (
                [1, 2, 3].map(i => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="px-6 py-4"><div className="h-4 bg-neutral-100 rounded w-full"></div></td>
                  </tr>
                ))
              ) : plans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-neutral-500">
                    <i className="fas fa-info-circle mb-2 text-3xl"></i>
                    <p>No subscription plans found.</p>
                  </td>
                </tr>
              ) : (
                plans.map(plan => (
                  <tr key={plan.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-neutral-800">{plan.plan_name}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-neutral-900 font-semibold">₹{plan.price}</div>
                    </td>
                    <td className="px-6 py-4 text-neutral-600 font-medium">
                      {plan.max_active_listings === 999999 ? 'Unlimited' : plan.max_active_listings} Listings
                    </td>
                    <td className="px-6 py-4 text-neutral-600">
                      {plan.duration_days} Days
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        plan.status === 'active' 
                          ? 'bg-success/10 text-success' 
                          : 'bg-neutral-100 text-neutral-500'
                      }`}>
                        {plan.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button 
                          onClick={() => openEditModal(plan)}
                          className="p-2 text-neutral-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-all"
                          title="Edit Plan"
                        >
                          <i className="fas fa-edit"></i>
                        </button>
                        <button 
                          onClick={() => handleDelete(plan.id)}
                          className="p-2 text-neutral-400 hover:text-error hover:bg-error/5 rounded-lg transition-all"
                          title="Delete Plan"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-neutral-100 flex justify-between items-center">
              <h2 className="text-xl font-bold text-neutral-800">{editingPlan ? 'Edit Plan' : 'Create Plan'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-neutral-400 hover:text-neutral-600 p-2">
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            <form onSubmit={handleCreateOrUpdate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Plan Name</label>
                <input
                  type="text"
                  required
                  value={formData.plan_name}
                  onChange={e => setFormData({ ...formData, plan_name: e.target.value })}
                  className="w-full px-4 py-2.5 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  placeholder="e.g. Professional"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={formData.price ?? ''}
                    onChange={e => setFormData({ ...formData, price: Number(e.target.value) })}
                    className="w-full px-4 py-2.5 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Duration (Days)</label>
                  <input
                    type="number"
                    required
                    value={formData.duration_days}
                    onChange={e => setFormData({ ...formData, duration_days: Number(e.target.value) })}
                    className="w-full px-4 py-2.5 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Max Active Listings</label>
                <input
                  type="number"
                  required
                  value={formData.max_active_listings}
                  onChange={e => setFormData({ ...formData, max_active_listings: Number(e.target.value) })}
                  className="w-full px-4 py-2.5 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Status</label>
                <select
                  value={formData.status}
                  onChange={e => setFormData({ ...formData, status: e.target.value as 'active' | 'inactive' })}
                  className="w-full px-4 py-2.5 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-3 border border-neutral-200 text-neutral-600 rounded-xl font-bold hover:bg-neutral-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary-dark shadow-lg shadow-primary/20 disabled:opacity-50 transition-all"
                >
                  {loading ? 'Processing...' : editingPlan ? 'Save Changes' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

