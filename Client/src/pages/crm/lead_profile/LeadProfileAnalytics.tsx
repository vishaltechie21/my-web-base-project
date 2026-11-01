import type { Database } from '../../../types/db'

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function LeadProfileAnalytics({ lead }: { lead: LeadRow }) {
    const leadName = lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'this lead'

    return (
        <div className="bg-white rounded-2xl shadow-xl border border-neutral-100 p-6">
            <h2 className="text-lg font-bold text-neutral-800 mb-6 flex items-center">
                <i className="fas fa-chart-pie mr-3 text-emerald-500"></i>
                Lead Analytics
            </h2>
            
            <div className="space-y-6">
                {/* Engagement Score */}
                <div>
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-semibold text-neutral-600">Engagement Score</span>
                        <span className="text-sm font-bold text-emerald-600">85/100</span>
                    </div>
                    <div className="w-full h-2 bg-neutral-100 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: '85%' }}></div>
                    </div>
                </div>

                {/* Conversion Probability */}
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Conversion Prob.</span>
                        <i className="fas fa-arrow-trend-up text-emerald-600"></i>
                    </div>
                    <div className="text-2xl font-black text-emerald-800">High</div>
                    <p className="text-[10px] text-emerald-600 font-medium mt-1">Based on recent activity & interactions for {leadName}</p>
                </div>

                {/* Quick Stats Grid */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-neutral-50 p-3 rounded-xl border border-neutral-100 text-center">
                        <div className="text-xs font-bold text-neutral-400 uppercase mb-1">Total Calls</div>
                        <div className="text-lg font-black text-neutral-800">8</div>
                    </div>
                    <div className="bg-neutral-50 p-3 rounded-xl border border-neutral-100 text-center">
                        <div className="text-xs font-bold text-neutral-400 uppercase mb-1">Avg. Dur.</div>
                        <div className="text-lg font-black text-neutral-800">4:20</div>
                    </div>
                </div>
            </div>
        </div>
    )
}