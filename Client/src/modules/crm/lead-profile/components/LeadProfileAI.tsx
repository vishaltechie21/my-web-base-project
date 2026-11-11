import React from 'react'

export default function LeadProfileAI() {
    const recommendations = [
        { icon: 'fa-phone-volume', text: 'Best time to call: 10:00 AM - 12:00 PM', color: 'emerald' },
        { icon: 'fa-envelope-open-text', text: 'Follow up on the last email sent', color: 'teal' },
        { icon: 'fa-star', text: 'High interest in 3BHK Apartment in Noida', color: 'emerald' }
    ]

    return (
        <div className="relative overflow-hidden bg-white rounded-2xl shadow-xl border border-neutral-100 p-6 group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full -translate-y-16 translate-x-16 blur-2xl group-hover:bg-emerald-500/10 transition-colors duration-500"></div>
            
            <h2 className="text-lg font-bold text-neutral-800 mb-6 flex items-center">
                <div className="w-8 h-8 bg-emerald-100 rounded-lg flex items-center justify-center mr-3">
                    <i className="fas fa-robot text-emerald-600 text-sm"></i>
                </div>
                AI Recommendations
            </h2>

            <div className="space-y-4">
                {recommendations.map((rec, i) => (
                    <div key={i} className="flex gap-4 p-3 rounded-xl hover:bg-neutral-50 transition-colors duration-300 border border-transparent hover:border-neutral-100">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-${rec.color}-50 text-${rec.color}-600 border border-${rec.color}-100`}>
                            <i className={`fas ${rec.icon} text-xs`}></i>
                        </div>
                        <p className="text-sm font-semibold text-neutral-600 leading-tight">
                            {rec.text}
                        </p>
                    </div>
                ))}
            </div>

            <button className="w-full mt-6 py-2.5 bg-emerald-600 text-white text-xs font-black uppercase tracking-widest rounded-xl shadow-lg shadow-emerald-200 hover:bg-emerald-700 hover:shadow-xl transition-all duration-300 cursor-pointer">
                View Full Analysis
            </button>
        </div>
    )
}
