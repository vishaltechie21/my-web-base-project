import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AdminAnalyticsService, type AdminAnalyticsOverview, type CityActivity, type TopProperty, type PopularAmenity } from '../../services/adminAnalyticsService'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts'

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];

export default function OrganizationAnalytics() {
  const [overview, setOverview] = useState<AdminAnalyticsOverview | null>(null)
  const [cities, setCities] = useState<CityActivity[]>([])
  const [topProperties, setTopProperties] = useState<TopProperty[]>([])
  const [amenities, setAmenities] = useState<PopularAmenity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    let isMounted = true
    const load = async () => {
      try {
        setLoading(true)
        const [overviewData, citiesData, topPropsData, amenitiesData] = await Promise.all([
          AdminAnalyticsService.getOverview(),
          AdminAnalyticsService.getCitiesActivity(),
          AdminAnalyticsService.getTopProperties(),
          AdminAnalyticsService.getPopularAmenities()
        ])
        if (isMounted) {
          setOverview(overviewData)
          setCities(citiesData)
          setTopProperties(topPropsData)
          setAmenities(amenitiesData)
          setError(null)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load organization analytics'
        if (isMounted) {
          setError(message)
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }
    load()
    return () => { isMounted = false }
  }, [])


  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl" />
          </div>
          <p className="text-neutral-600 text-lg">Loading platform analytics...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-error/10 border border-error rounded-lg p-6 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-error/10 rounded-full mb-4">
            <i className="fas fa-exclamation-triangle text-error text-xl" />
          </div>
          <p className="text-error font-semibold">{error}</p>
          <button 
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-error text-white rounded-lg hover:bg-error/90 transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Page Header */}
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-chart-line text-white text-xl" />
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">ERP Analytics</h1>
          <p className="text-neutral-600 text-lg">Platform activity insights and performance overview</p>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <MetricCard 
          title="Total Users" 
          value={overview?.totalUsers || 0} 
          icon="fas fa-users" 
          color="bg-primary"
          metricType="users"
        />
        <MetricCard 
          title="Total Sellers" 
          value={overview?.totalSellers || 0} 
          icon="fas fa-user-tie" 
          color="bg-success"
          metricType="sellers"
        />
        <MetricCard 
          title="Total Properties" 
          value={overview?.totalProperties || 0} 
          icon="fas fa-building" 
          color="bg-warning"
          metricType="properties"
        />
        <MetricCard 
          title="Active Listings" 
          value={overview?.totalActiveListings || 0} 
          icon="fas fa-check-circle" 
          color="bg-info"
          metricType="active"
        />
        <MetricCard 
          title="Total Views" 
          value={overview?.totalViews || 0} 
          icon="fas fa-eye" 
          color="bg-primary"
          metricType="views"
        />
        <MetricCard 
          title="Total Saves" 
          value={overview?.totalSaves || 0} 
          icon="fas fa-heart" 
          color="bg-error"
          metricType="saves"
        />
        <MetricCard 
          title="Contact Requests" 
          value={overview?.totalContactRequests || 0} 
          icon="fas fa-envelope-open-text" 
          color="bg-success"
          metricType="contacts"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        {/* Most Active Cities */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
            <i className="fas fa-city w-5 h-5 mr-2 text-neutral-600" />
            Most Active Cities
          </h2>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cities}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="city" axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  cursor={{ fill: '#F3F4F6' }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {cities.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Popular Amenities */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
            <i className="fas fa-swimming-pool w-5 h-5 mr-2 text-neutral-600" />
            Popular Amenities
          </h2>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={amenities as unknown as Record<string, unknown>[]}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={((props: { name?: string, percent?: number }) => {
                    const { name, percent } = props;
                    return `${name || ''} ${((percent || 0) * 100).toFixed(0)}%`
                  })}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="count"
                  nameKey="amenity"
                >
                  {amenities.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Most Viewed Properties */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-home w-5 h-5 mr-2 text-neutral-600" />
            Most Viewed Properties
          </h2>
          <div className="mt-2 md:mt-0 px-4 py-2 bg-info/10 border border-info/20 rounded-lg flex items-center">
            <i className="fas fa-info-circle text-info mr-2" />
            <p className="text-sm text-info-dark font-medium">
              Properties are ranked by total views and system popularity scores.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Property Title</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Location</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900 text-right">Price</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900 text-right pr-8">Views</th>
              </tr>
            </thead>
            <tbody>
              {topProperties.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-neutral-500">No properties found.</td>
                </tr>
              ) : (
                topProperties.map((prop) => (
                  <tr 
                    key={prop.id} 
                    className="border-b border-neutral-200 hover:bg-neutral-50 transition-colors cursor-pointer"
                    onClick={() => navigate(`/organization/analytics/property/${prop.id}`)}
                  >
                    <td className="py-3 px-4 font-medium text-neutral-900">{prop.title}</td>
                    <td className="py-3 px-4 text-neutral-600">{prop.location}</td>
                    <td className="py-3 px-4 text-neutral-900 text-right font-semibold">₹{prop.price.toLocaleString()}</td>
                    <td className="py-3 px-4 text-right pr-8">
                      <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-bold">
                        {prop.views.toLocaleString()}
                      </span>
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

function MetricCard({ 
  title, 
  value, 
  icon, 
  color,
  metricType 
}: { 
  title: string, 
  value: number, 
  icon: string, 
  color: string,
  metricType: string
}) {
  const navigate = useNavigate()
  
  return (
    <div 
      onClick={() => navigate(`/organization/analytics/metric/${metricType}`)}
      className="bg-background-secondary p-6 rounded-lg shadow-lg border flex items-center hover:scale-[1.02] transition-transform duration-200 cursor-pointer group"
    >
      <div className={`w-14 h-14 ${color} rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:rotate-6 transition-transform`}>
        <i className={`${icon} text-white text-xl`} />
      </div>
      <div>
        <p className="text-neutral-500 text-sm font-medium">{title}</p>
        <p className="text-2xl font-bold text-neutral-900">{value.toLocaleString()}</p>
      </div>
    </div>
  )
}
