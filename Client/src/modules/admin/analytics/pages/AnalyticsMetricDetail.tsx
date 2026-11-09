import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { AdminAnalyticsService } from '@admin/analytics/api/adminAnalyticsService'

interface MetricDataUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  created_at: string;
}

interface MetricDataProperty {
  id: string;
  title: string;
  location: string;
  price: number;
  status: string;
  views: number;
  saves: number;
  contact_requests: number;
  images: string[];
}

type MetricData = MetricDataUser | MetricDataProperty;

export default function AnalyticsMetricDetail() {
  const { type } = useParams<{ type: string }>()
  const navigate = useNavigate()
  const [data, setData] = useState<MetricData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadData = async () => {
      if (!type) return
      try {
        setLoading(true)
        const details = await AdminAnalyticsService.getMetricDetails(type)
        setData(details as MetricData[])
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load details')
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [type])

  const getPageTitle = () => {
    switch (type) {
      case 'users': return 'Total Users'
      case 'sellers': return 'Total Sellers'
      case 'properties': return 'Total Properties'
      case 'active': return 'Active Listings'
      case 'views': return 'Most Viewed'
      case 'saves': return 'Most Saved'
      case 'contacts': return 'Contact Requests'
      default: return 'Metric Details'
    }
  }

  const renderTable = () => {
    if (type === 'users' || type === 'sellers') {
      return (
        <table className="w-full">
          <thead>
            <tr className="border-b border-neutral-200">
              <th className="text-left py-4 px-4 font-bold text-neutral-800">Full Name</th>
              <th className="text-left py-4 px-4 font-bold text-neutral-800">Email</th>
              <th className="text-left py-4 px-4 font-bold text-neutral-800">Phone</th>
              <th className="text-left py-4 px-4 font-bold text-neutral-800">Role</th>
              <th className="text-left py-4 px-4 font-bold text-neutral-800">Registered</th>
            </tr>
          </thead>
          <tbody>
            {(data as MetricDataUser[]).map((item) => {
              const user = item as MetricDataUser;
              return (
                <tr key={user.id} className="border-b border-neutral-100 hover:bg-neutral-50 transition-colors">
                  <td className="py-4 px-4 flex items-center">
                     <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center mr-3">
                        <i className="fas fa-user text-primary text-xs" />
                     </div>
                     <span className="font-semibold text-neutral-900">{user.full_name}</span>
                  </td>
                  <td className="py-4 px-4 text-neutral-600">{user.email}</td>
                  <td className="py-4 px-4 text-neutral-600">{user.phone}</td>
                  <td className="py-4 px-4">
                    <span className="px-3 py-1 bg-success/10 text-success rounded-full text-xs font-bold uppercase tracking-wider">
                      {user.role}
                    </span>
                  </td>
                  <td className="py-4 px-4 text-neutral-500 text-sm">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )
    }

    // Properties table for all other metrics
    return (
      <table className="w-full">
        <thead>
          <tr className="border-b border-neutral-200">
            <th className="text-left py-4 px-4 font-bold text-neutral-800">Property</th>
            <th className="text-left py-4 px-4 font-bold text-neutral-800">Location</th>
            <th className="text-right py-4 px-4 font-bold text-neutral-800">Price</th>
            <th className="text-center py-4 px-4 font-bold text-neutral-800">Status</th>
            <th className="text-right py-4 px-4 font-bold text-neutral-800">Engagement</th>
          </tr>
        </thead>
        <tbody>
          {(data as MetricDataProperty[]).map((item) => {
            const prop = item as MetricDataProperty;
            return (
              <tr 
                key={prop.id} 
                className="border-b border-neutral-100 hover:bg-neutral-50 transition-colors cursor-pointer"
                onClick={() => navigate(`/organization/analytics/property/${prop.id}`)}
              >
                <td className="py-4 px-4">
                  <div className="flex items-center">
                    <div className="w-12 h-12 rounded-lg bg-neutral-200 overflow-hidden mr-3">
                      {prop.images && prop.images[0] ? (
                        <img src={prop.images[0]} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <i className="fas fa-image text-neutral-400" />
                        </div>
                      )}
                    </div>
                    <span className="font-semibold text-neutral-900 line-clamp-1">{prop.title}</span>
                  </div>
                </td>
                <td className="py-4 px-4 text-neutral-600 truncate max-w-[200px]">{prop.location}</td>
                <td className="py-4 px-4 text-right font-black text-neutral-900">
                  ₹{prop.price.toLocaleString()}
                </td>
                <td className="py-4 px-4 text-center">
                  <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                    !prop.status || prop.status === 'available' || prop.status === 'active' 
                      ? 'bg-success/10 text-success' 
                      : 'bg-error/10 text-error'
                  }`}>
                    {prop.status || 'Active'}
                  </span>
                </td>
                <td className="py-4 px-4 text-right">
                  <div className="flex items-center justify-end gap-3 text-sm text-neutral-500">
                    <span className="flex items-center" title="Views">
                      <i className="fas fa-eye mr-1 text-primary/60" /> {prop.views || 0}
                    </span>
                    <span className="flex items-center" title="Saves">
                      <i className="fas fa-heart mr-1 text-error/60" /> {prop.saves || 0}
                    </span>
                    <span className="flex items-center" title="Contacts">
                      <i className="fas fa-envelope mr-1 text-success/60" /> {prop.contact_requests || 0}
                    </span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-neutral-200 rounded w-1/4"></div>
          <div className="h-4 bg-neutral-100 rounded w-1/3"></div>
          <div className="h-[400px] bg-neutral-50 rounded-xl mt-8"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
       <div className="mb-8 flex items-center">
        <button 
          onClick={() => navigate(-1)}
          className="w-10 h-10 bg-background-secondary rounded-lg flex items-center justify-center mr-4 shadow border hover:bg-neutral-50 transition-colors"
        >
          <i className="fas fa-arrow-left text-neutral-600" />
        </button>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">{getPageTitle()}</h1>
          <p className="text-neutral-600 text-lg">Showing {data.length} records</p>
        </div>
      </div>

      <div className="bg-background-secondary rounded-2xl shadow-xl border border-neutral-200 overflow-hidden">
        <div className="overflow-x-auto">
          {error ? (
            <div className="p-12 text-center text-error">
              <i className="fas fa-exclamation-triangle text-4xl mb-4" />
              <p className="text-xl font-bold">{error}</p>
            </div>
          ) : data.length === 0 ? (
            <div className="p-12 text-center text-neutral-500">
              <i className="fas fa-folder-open text-4xl mb-4" />
              <p className="text-xl">No records found for this metric</p>
            </div>
          ) : (
            renderTable()
          )}
        </div>
      </div>
    </div>
  )
}
