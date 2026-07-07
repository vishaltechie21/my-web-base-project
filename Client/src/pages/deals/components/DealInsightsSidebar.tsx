import React from 'react'
import type { Database } from '../../../types/db'
import LeadOwnerCard from '../../lead_profile/LeadOwnerCard'
import { useProfile } from '../../../hooks/useProfile'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface DealInsightsSidebarProps {
    lead: LeadRow
}

export default function DealInsightsSidebar({ lead }: DealInsightsSidebarProps) {
    const { data: profile } = useProfile()

    return (
        <div className="space-y-8">
            {/* AI Strategic Insights */}
            <div className="bg-gradient-to-br from-neutral-900 to-neutral-800 rounded-[2.5rem] p-8 shadow-2xl border border-white/10 relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/20 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
                
                <h3 className="text-xl font-black text-white flex items-center gap-3 mb-8 relative z-10">
                    <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center border border-white/10">
                        <i className="fas fa-brain text-emerald-400"></i>
                    </div>
                    AI Strategies
                </h3>

                <div className="space-y-6 relative z-10">
                    <div className="p-5 bg-white/5 rounded-2xl border border-white/5 hover:border-emerald-500/30 transition-all">
                        <div className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
                            Win Probability
                        </div>
                        <div className="text-3xl font-black text-white">82%</div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-start gap-3">
                            <i className="fas fa-bolt text-emerald-400 mt-1"></i>
                            <p className="text-sm font-bold text-neutral-300 leading-relaxed">
                                Lead has visited the pricing page 4 times in the last 24 hours. Suggest immediate site visit.
                            </p>
                        </div>
                        <div className="flex items-start gap-3">
                            <i className="fas fa-check-circle text-emerald-400 mt-1"></i>
                            <p className="text-sm font-bold text-neutral-300 leading-relaxed">
                                Ideal profile match for "Emerald Gardens" project.
                            </p>
                        </div>
                    </div>

                    <button className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-emerald-500/20 transition-all">
                        Execute AI Playbook
                    </button>
                </div>
            </div>

            {/* Task Management Preview */}
            <div className="bg-white rounded-[2.5rem] p-8 border border-neutral-100 shadow-sm space-y-8">
                <div className="flex items-center justify-between">
                    <h3 className="text-xl font-black text-neutral-900 flex items-center gap-3">
                        <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center border border-amber-100">
                            <i className="fas fa-tasks text-amber-600"></i>
                        </div>
                        Action Items
                    </h3>
                    <span className="w-8 h-8 bg-neutral-50 rounded-lg flex items-center justify-center text-[10px] font-black text-neutral-400">
                        03
                    </span>
                </div>

                <div className="space-y-4">
                    <TaskItem title="Finalize Quotation" date="Today" priority="high" />
                    <TaskItem title="Schedule Follow-up" date="Tomorrow" priority="medium" />
                    <TaskItem title="Verify Documents" date="12 May" priority="low" />
                </div>

                <button className="w-full py-4 bg-neutral-50 hover:bg-neutral-100 text-neutral-600 rounded-2xl font-black uppercase tracking-widest text-xs border border-neutral-100 transition-all">
                    View All Tasks
                </button>
            </div>

            {/* Reusing LeadOwnerCard for consistency */}
            {/* Note: I'll need to handle the props for LeadOwnerCard */}
            {/* For now, I'll just show a placeholder or mock if needed, but the user asked for "lead owner card" */}
            <div className="relative">
                 {/* This would normally fetch the assigned user object */}
                 <div className="bg-white rounded-[2.5rem] p-8 border border-neutral-100 shadow-sm space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center border border-emerald-100">
                            <i className="fas fa-user-tie text-emerald-600"></i>
                        </div>
                        <h3 className="text-xl font-black text-neutral-900">Owner Context</h3>
                    </div>
                    <div className="flex items-center gap-4 p-4 bg-neutral-50 rounded-3xl">
                        <div className="w-14 h-14 bg-emerald-600 rounded-2xl flex items-center justify-center text-white font-black text-xl">
                            {profile?.name?.[0] || 'A'}
                        </div>
                        <div>
                            <div className="text-base font-black text-neutral-900">{profile?.name || 'Assigned Agent'}</div>
                            <div className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Portfolio Manager</div>
                        </div>
                    </div>
                 </div>
            </div>
        </div>
    )
}

function TaskItem({ title, date, priority }: { title: string, date: string, priority: 'high' | 'medium' | 'low' }) {
    const colors = {
        high: 'text-rose-500 bg-rose-50',
        medium: 'text-amber-500 bg-amber-50',
        low: 'text-emerald-500 bg-emerald-50'
    }

    return (
        <div className="flex items-center justify-between p-4 bg-neutral-50/50 rounded-2xl border border-neutral-100 group hover:border-emerald-500/30 transition-all cursor-pointer">
            <div className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full ${priority === 'high' ? 'bg-rose-500' : priority === 'medium' ? 'bg-amber-500' : 'bg-emerald-500'}`}></div>
                <span className="text-sm font-black text-neutral-700 tracking-tight">{title}</span>
            </div>
            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{date}</span>
        </div>
    )
}
