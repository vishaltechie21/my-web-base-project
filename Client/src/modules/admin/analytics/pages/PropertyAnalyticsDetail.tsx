import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { AdminAnalyticsService, type TopProperty } from '@admin/analytics/api/adminAnalyticsService'

export default function PropertyAnalyticsDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [property, setProperty] = useState<TopProperty | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { data: profile } = useProfile()

  useEffect(() => {
    const load = async () => {
      if (!id) return
      try {
        setLoading(true)
        const data = await AdminAnalyticsService.getPropertyById(id)
        setProperty(data)
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load property details')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id])

  const handleDeactivate = async () => {
    if (!id || !window.confirm('Are you sure you want to deactivate this property? It will no longer be visible to general users.')) return
    try {
      await AdminAnalyticsService.deactivateProperty(id)
      setProperty(prev => prev ? { ...prev, status: 'inactive' } : null)
      alert('Property deactivated successfully')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to deactivate property')
    }
  }

  const handleDelete = async () => {
    if (!id || !window.confirm('Are you sure you want to permanently delete this property? This action cannot be undone.')) return
    try {
      await AdminAnalyticsService.deleteProperty(id)
      alert('Property deleted successfully')
      navigate(-1)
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
          <p className="text-neutral-600 text-lg">Loading property insights...</p>
        </div>
      </div>
    )
  }

  if (error || !property) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-error/10 border border-error rounded-lg p-6 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-error/10 rounded-full mb-4">
            <i className="fas fa-exclamation-triangle text-error text-xl" />
          </div>
          <p className="text-error font-semibold">{error || 'Property not found'}</p>
          <button 
            onClick={() => navigate(-1)}
            className="mt-4 px-6 py-2 bg-error text-white rounded-lg hover:bg-error/90 transition-colors font-bold"
          >
            Go Back
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
       {/* Page Header */}
       <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
         <div className="flex items-center">
          <button 
            onClick={() => navigate(-1)}
            className="w-12 h-12 bg-background-secondary rounded-xl flex items-center justify-center mr-4 shadow-md border hover:bg-neutral-50 transition-colors"
            title="Go Back"
          >
            <i className="fas fa-arrow-left text-neutral-600 text-lg" />
          </button>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Property Insight</h1>
            <p className="text-neutral-600 text-lg">Detailed performance and metadata analysis</p>
          </div>
         </div>
         <div className="flex gap-3">
            {property.status !== 'inactive' && (
              <button 
                onClick={handleDeactivate}
                className="px-6 py-2.5 bg-warning/10 text-warning-dark font-bold rounded-xl hover:bg-warning/20 transition-all border border-warning/20 shadow-sm flex items-center"
              >
                <i className="fas fa-pause mr-2" />
                Deactivate
              </button>
            )}
            <button 
              onClick={handleDelete}
              className="px-6 py-2.5 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20 transition-all border border-error/20 shadow-sm flex items-center"
            >
              <i className="fas fa-trash-alt mr-2" />
              Delete Permanently
            </button>
         </div>
      </div>

      <div className="bg-background-secondary p-8 rounded-2xl shadow-xl border border-neutral-200">
         <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            {/* Left Column: Visuals and Info */}
            <div className="space-y-8">
               <div>
                  <h4 className="text-3xl font-black text-primary mb-2 leading-tight">{property.title}</h4>
                  <p className="text-neutral-500 text-lg flex items-center">
                    <i className="fas fa-map-marker-alt mr-2 text-primary/60" />
                    {property.location}
                  </p>
               </div>

               {property.images && property.images.length > 0 ? (
                <div>
                  <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mb-4 font-mono flex items-center">
                    <i className="fas fa-images mr-2" />
                    Property Gallery
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    {property.images.slice(0, 4).map((image, idx) => (
                      <div key={idx} className="aspect-[4/3] rounded-2xl overflow-hidden border border-neutral-200 shadow-sm relative group">
                        <img 
                          src={image} 
                          alt={`${property.title} - ${idx}`} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                          onError={(e) => { (e.target as HTMLImageElement).src = 'https://via.placeholder.com/800x600?text=Listing+Photo' }}
                        />
                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    ))}
                  </div>
                </div>
               ) : (
                <div className="aspect-video bg-neutral-100 rounded-2xl flex flex-col items-center justify-center border-2 border-dashed border-neutral-200">
                   <i className="fas fa-image text-neutral-300 text-5xl mb-4" />
                   <p className="text-neutral-400 font-medium tracking-wide">No images available for this property</p>
                </div>
               )}

               <div className="space-y-6 pt-8 border-t border-neutral-100">
                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mb-3 font-mono">Seller Identity</p>
                    <div className="flex items-center p-5 bg-primary/5 rounded-2xl border border-primary/10 shadow-inner">
                       <div className="w-14 h-14 bg-white rounded-full flex items-center justify-center mr-4 shadow-sm border border-primary/20 overflow-hidden">
                          {property.seller_image && profile?.id === property.seller_id ? (
                            <img 
                              src={property.seller_image} 
                              alt={property.seller_name || 'Seller'} 
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <i className="fas fa-user-circle text-primary text-3xl" />
                          )}
                       </div>
                       <div>
                          <p className="text-neutral-900 font-black text-xl">{property.seller_name}</p>
                          <p className="text-neutral-500 text-xs font-bold uppercase tracking-widest mt-0.5">Verified Listing Source</p>
                       </div>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mb-3 font-mono">Property Narrative</p>
                    <div className="p-5 bg-neutral-50 rounded-2xl border border-neutral-100 italic">
                      <p className="text-neutral-600 leading-relaxed text-lg">
                        {property.description || 'No detailed narrative provided for this listing. Contact the seller for full specifications.'}
                      </p>
                    </div>
                  </div>
               </div>
            </div>

            {/* Right Column: Stats and Amenities */}
            <div className="space-y-8">
               <div className="grid grid-cols-2 gap-6">
                  <div className="p-6 bg-gradient-to-br from-neutral-50 to-neutral-100 rounded-2xl border border-white shadow-sm">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-2 font-mono">Quoted Price</p>
                    <p className="text-3xl font-black text-neutral-900">₹{property.price.toLocaleString()}</p>
                  </div>
                  <div className="p-6 bg-gradient-to-br from-neutral-50 to-neutral-100 rounded-2xl border border-white shadow-sm flex flex-col justify-center">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-2 font-mono">Lifecycle State</p>
                    <span className={`inline-flex items-center justify-center px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest border border-current self-start ${
                      property.status === 'inactive' ? 'bg-error/5 text-error' : 
                      property.status === 'sold' ? 'bg-neutral-200 text-neutral-700' : 'bg-success/5 text-success'
                    }`}>
                      <span className={`w-2 h-2 rounded-full mr-2 ${
                         property.status === 'inactive' ? 'bg-error' : 
                         property.status === 'sold' ? 'bg-neutral-500' : 'bg-success animate-pulse'
                      }`} />
                      {property.status || 'Active'}
                    </span>
                  </div>
               </div>

               <div className="grid grid-cols-3 gap-6 bg-neutral-50 p-6 rounded-2xl border border-neutral-100">
                  <div className="text-center group">
                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center mx-auto mb-3 shadow-sm border group-hover:scale-110 transition-transform">
                      <i className="fas fa-bed text-primary/60 text-xl" />
                    </div>
                    <p className="text-neutral-900 font-black text-xl leading-none mb-1">{property.bedrooms || 0}</p>
                    <p className="text-neutral-400 text-[9px] uppercase font-bold tracking-[0.2em]">Beds</p>
                  </div>
                  <div className="text-center group">
                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center mx-auto mb-3 shadow-sm border group-hover:scale-110 transition-transform">
                      <i className="fas fa-bath text-primary/60 text-xl" />
                    </div>
                    <p className="text-neutral-900 font-black text-xl leading-none mb-1">{property.bathrooms || 0}</p>
                    <p className="text-neutral-400 text-[9px] uppercase font-bold tracking-[0.2em]">Baths</p>
                  </div>
                  <div className="text-center group">
                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center mx-auto mb-3 shadow-sm border group-hover:scale-110 transition-transform">
                      <i className="fas fa-ruler-combined text-primary/60 text-xl" />
                    </div>
                    <p className="text-neutral-900 font-black text-xl leading-none mb-1">{property.size_sqft?.toLocaleString() || 'N/A'}</p>
                    <p className="text-neutral-400 text-[9px] uppercase font-bold tracking-[0.2em]">Sq.Ft</p>
                  </div>
               </div>

               <div className="bg-neutral-900 rounded-3xl p-8 text-white shadow-2xl relative overflow-hidden group">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-primary/20 rounded-full blur-3xl -mr-32 -mt-32 group-hover:bg-primary/30 transition-colors duration-1000" />
                  <div className="relative z-10">
                    <h5 className="text-xl font-black mb-8 flex items-center tracking-tight">
                      <div className="w-10 h-10 bg-primary/20 rounded-lg flex items-center justify-center mr-4 border border-primary/30">
                        <i className="fas fa-chart-line text-primary" />
                      </div>
                      Platform Analytics
                    </h5>
                    <div className="space-y-8">
                      <div className="flex justify-between items-end border-b border-white/10 pb-4">
                         <div>
                            <span className="text-neutral-400 text-[10px] uppercase font-bold tracking-[0.3em] block mb-1">Total Reach</span>
                            <span className="text-neutral-500 text-xs italic">Unique platform views</span>
                         </div>
                         <span className="text-4xl font-black text-primary leading-none tracking-tighter">{property.views.toLocaleString()}</span>
                      </div>
                      
                      <div className="flex justify-between items-end group/score cursor-help relative">
                         <div>
                            <span className="text-neutral-400 text-[10px] uppercase font-bold tracking-[0.3em] block mb-1">System Popularity</span>
                            <span className="text-neutral-500 text-xs italic">Algorithmic weight score</span>
                         </div>
                         <div className="flex flex-col items-end">
                            <span className="text-4xl font-black text-warning leading-none tracking-tighter">{property.popularity_score || 0}</span>
                            <i className="fas fa-info-circle text-neutral-700 text-xs mt-1" />
                         </div>

                         {/* Score Tooltip */}
                         <div className="absolute bottom-full right-0 mb-6 w-64 p-5 bg-neutral-800 text-white rounded-2xl shadow-2xl opacity-0 group-hover/score:opacity-100 transition-all translate-y-4 group-hover/score:translate-y-0 pointer-events-none z-50 border border-neutral-700 backdrop-blur-md">
                          <p className="font-black mb-3 text-primary text-[10px] uppercase tracking-[0.3em] border-b border-white/5 pb-2">Scoring Engine</p>
                          <div className="space-y-2.5 font-mono text-[11px]">
                            <div className="flex justify-between text-neutral-300"><span>View Listing</span><span className="text-success font-bold">+1 pt</span></div>
                            <div className="flex justify-between text-neutral-300"><span>Target Save</span><span className="text-success font-bold">+5 pts</span></div>
                            <div className="flex justify-between text-neutral-300"><span>Lead Inquiry</span><span className="text-success font-bold">+10 pts</span></div>
                            <div className="flex justify-between pt-2 border-t border-white/10 italic text-neutral-400">
                               <span>Admin Boost</span>
                               <span className="text-primary font-bold">{property.admin_boost || 0}</span>
                            </div>
                          </div>
                          <div className="mt-4 pt-3 border-t border-white/5 text-[9px] text-neutral-500 leading-relaxed font-medium">
                            System score determines search rank and automated promotion intensity.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
               </div>

               {property.amenities && property.amenities.length > 0 && (
                  <div className="bg-neutral-50 p-6 rounded-2xl border border-neutral-100">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-5 font-mono">Premium Amenities</p>
                    <div className="flex flex-wrap gap-2.5">
                       {property.amenities.map((a, i) => (
                        <span key={i} className="px-5 py-2.5 bg-white text-neutral-800 text-[11px] font-black uppercase tracking-widest rounded-xl border border-neutral-200 shadow-sm hover:border-primary/40 hover:text-primary transition-all cursor-default">
                           {a}
                        </span>
                       ))}
                    </div>
                  </div>
               )}
            </div>
         </div>
      </div>
    </div>
  )
}
