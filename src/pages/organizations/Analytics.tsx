import { useEffect, useState } from 'react'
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
  const [selectedProperty, setSelectedProperty] = useState<TopProperty | null>(null)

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

  const handleDeactivate = async (id: string) => {
    if (!window.confirm('Are you sure you want to deactivate this property? It will no longer be visible to general users.')) return
    try {
      await AdminAnalyticsService.deactivateProperty(id)
      setTopProperties(prev => prev.map(p => p.id === id ? { ...p, status: 'inactive' } : p))
      if (selectedProperty?.id === id) {
        setSelectedProperty(prev => prev ? { ...prev, status: 'inactive' } : null)
      }
      alert('Property deactivated successfully')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to deactivate property')
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to permanently delete this property? This action cannot be undone.')) return
    try {
      await AdminAnalyticsService.deleteProperty(id)
      setTopProperties(prev => prev.filter(p => p.id !== id))
      setSelectedProperty(null)
      alert('Property deleted successfully')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete property')
    }
  }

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
        />
        <MetricCard 
          title="Total Sellers" 
          value={overview?.totalSellers || 0} 
          icon="fas fa-user-tie" 
          color="bg-success"
        />
        <MetricCard 
          title="Total Properties" 
          value={overview?.totalProperties || 0} 
          icon="fas fa-building" 
          color="bg-warning"
        />
        <MetricCard 
          title="Active Listings" 
          value={overview?.totalActiveListings || 0} 
          icon="fas fa-check-circle" 
          color="bg-info"
        />
        <MetricCard 
          title="Total Views" 
          value={overview?.totalViews || 0} 
          icon="fas fa-eye" 
          color="bg-primary"
        />
        <MetricCard 
          title="Total Saves" 
          value={overview?.totalSaves || 0} 
          icon="fas fa-heart" 
          color="bg-error"
        />
        <MetricCard 
          title="Contact Requests" 
          value={overview?.totalContactRequests || 0} 
          icon="fas fa-envelope-open-text" 
          color="bg-success"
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
                    onClick={() => setSelectedProperty(prop)}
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

      {/* Property Details Modal */}
      {selectedProperty && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-neutral-900/70 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-background-secondary w-full max-w-2xl rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden animate-in fade-in zoom-in duration-300">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50">
              <h3 className="text-xl font-bold text-neutral-900">Property Details</h3>
              <button 
                onClick={() => setSelectedProperty(null)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-neutral-200 transition-colors"
                title="Close"
              >
                <i className="fas fa-times text-neutral-500" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="col-span-full">
                  <h4 className="text-2xl font-bold text-primary mb-1">{selectedProperty.title}</h4>
                  <p className="text-neutral-500 flex items-center">
                    <i className="fas fa-map-marker-alt mr-2" />
                    {selectedProperty.location}
                  </p>
                </div>

                {selectedProperty.images && selectedProperty.images.length > 0 && (
                  <div className="col-span-full mb-2">
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-3">Property Images</p>
                    <div className="flex overflow-x-auto gap-4 pb-2 custom-scrollbar">
                      {selectedProperty.images.map((image, idx) => (
                        <div key={idx} className="flex-none rounded-lg overflow-hidden border border-neutral-200 shadow-sm w-48 h-32 relative group">
                          <img 
                            src={image} 
                            alt={`${selectedProperty.title} - Image ${idx + 1}`} 
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = 'https://via.placeholder.com/400x300?text=No+Image';
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Price</p>
                    <p className="text-2xl font-bold text-neutral-900">₹{selectedProperty.price.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Category</p>
                    <p className="text-neutral-800 font-medium capitalize">{selectedProperty.property_category || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Listing Type</p>
                    <p className="text-neutral-800 font-medium capitalize">{selectedProperty.listing_type || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Seller</p>
                    <p className="text-primary font-semibold">
                      <i className="fas fa-user-circle mr-2 text-primary/40" />
                      {selectedProperty.seller_name || 'Anonymous Seller'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Status</p>
                    <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                      selectedProperty.status === 'inactive' ? 'bg-error/10 text-error' : 
                      selectedProperty.status === 'sold' ? 'bg-neutral-200 text-neutral-700' : 'bg-success/10 text-success'
                    }`}>
                      {selectedProperty.status || 'Active'}
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex gap-4">
                    <div>
                      <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Bedrooms</p>
                      <p className="text-neutral-800 font-medium">
                        <i className="fas fa-bed mr-2 text-neutral-400" />
                        {selectedProperty.bedrooms || 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Bathrooms</p>
                      <p className="text-neutral-800 font-medium">
                        <i className="fas fa-bath mr-2 text-neutral-400" />
                        {selectedProperty.bathrooms || 0}
                      </p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Size (Sq.Ft)</p>
                    <p className="text-neutral-800 font-medium">
                      <i className="fas fa-ruler-combined mr-2 text-neutral-400" />
                      {selectedProperty.size_sqft?.toLocaleString() || 'N/A'}
                    </p>
                  </div>
                  <div className="flex gap-4">
                    <div>
                      <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">Views</p>
                      <p className="text-primary font-bold">
                        <i className="fas fa-eye mr-2 text-primary/40" />
                        {selectedProperty.views.toLocaleString()}
                      </p>
                    </div>
                    <div className="group relative">
                      <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1 flex items-center">
                        System Score
                        <i className="fas fa-info-circle ml-1 text-neutral-300 cursor-help" />
                      </p>
                      <p className="text-warning-dark font-bold">
                        <i className="fas fa-star mr-2 text-warning" />
                        {selectedProperty.popularity_score || 0}
                      </p>
                      <div className="absolute bottom-full left-0 mb-2 w-48 p-2 bg-neutral-800 text-white text-[10px] rounded shadow-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                        <p className="font-bold mb-1 underline">Score Calculation:</p>
                        <ul className="space-y-1">
                          <li>• View: +1 point</li>
                          <li>• Save: +5 points</li>
                          <li>• Inquiry: +10 points</li>
                          <li>• Admin Boost: +Variable</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-span-full pt-4 border-t border-neutral-100">
                  <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Description</p>
                  {selectedProperty.description ? (
                    <p className="text-neutral-600 leading-relaxed text-sm">
                      {selectedProperty.description}
                    </p>
                  ) : (
                    <p className="text-neutral-400 italic text-sm">No description available for this property.</p>
                  )}
                </div>

                {selectedProperty.amenities && selectedProperty.amenities.length > 0 && (
                  <div className="col-span-full pt-4">
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-3">Amenities</p>
                    <div className="flex flex-wrap gap-2">
                      {selectedProperty.amenities.map((amenity, idx) => (
                        <span key={idx} className="px-3 py-1 bg-neutral-100 text-neutral-700 text-xs font-medium rounded-full border border-neutral-200">
                          {amenity}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between">
              <div className="flex gap-3">
                {selectedProperty.status !== 'inactive' && (
                  <button 
                    onClick={() => handleDeactivate(selectedProperty.id)}
                    className="px-4 py-2 bg-warning/10 text-warning-dark font-bold rounded-lg hover:bg-warning/20 transition-all border border-warning/20"
                  >
                    <i className="fas fa-pause mr-2" />
                    Deactivate
                  </button>
                )}
                <button 
                  onClick={() => handleDelete(selectedProperty.id)}
                  className="px-4 py-2 bg-error/10 text-error font-bold rounded-lg hover:bg-error/20 transition-all border border-error/20"
                >
                  <i className="fas fa-trash-alt mr-2" />
                  Delete Property
                </button>
              </div>
              <button 
                onClick={() => setSelectedProperty(null)}
                className="px-6 py-2 bg-primary text-white font-bold rounded-lg hover:bg-primary-dark transition-all shadow-lg hover:shadow-primary/30"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MetricCard({ title, value, icon, color }: { title: string, value: number, icon: string, color: string }) {
  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border flex items-center hover:scale-[1.02] transition-transform duration-200 cursor-default">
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
