import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { fetchLeadByIdApi, updateLeadApi } from '../../services/leadsServerApi'
import { useProfile } from '../../hooks/useProfile'
import { usePermissions } from '../../components/layout/permissions-context'
import { formatDate } from '../../utils/dateFormat'
import TimelineView from '../../components/TimelineView'
import DealHeroHeader from './components/DealHeroHeader'
import DealPipelineTracker from './components/DealPipelineTracker'
import DealDetailsGrid from './components/DealDetailsGrid'
import DealInsightsSidebar from './components/DealInsightsSidebar'
import DealModals from './components/DealModals'
import type { Database } from '../../types/db'

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function DealProfile() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const location = useLocation()
    const { data: profile } = useProfile()
    const { hasPermission } = usePermissions()

    const [lead, setLead] = useState<LeadRow | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [activeTab, setActiveTab] = useState<'details' | 'timeline' | 'tasks'>('details')

    // Modal states
    const [showWonModal, setShowWonModal] = useState(false)
    const [showLostModal, setShowLostModal] = useState(false)
    const [showSiteVisitModal, setShowSiteVisitModal] = useState(false)

    const refreshLead = useCallback(async () => {
        if (!id) return
        try {
            const data = await fetchLeadByIdApi(id)
            setLead(data.lead as LeadRow)
            setError(null)
        } catch (err) {
            setError('Failed to load deal details')
            console.error(err)
        } finally {
            setLoading(false)
        }
    }, [id])

    useEffect(() => {
        refreshLead()
    }, [refreshLead])

    const handleStageChange = async (newStage: string) => {
        if (!lead) return
        try {
            await updateLeadApi(lead.id, { deal_stage: newStage })
            await refreshLead()
        } catch (err) {
            console.error('Error updating stage:', err)
        }
    }

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh]">
                <div className="w-16 h-16 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mb-4"></div>
                <p className="text-neutral-400 font-black uppercase tracking-widest animate-pulse">Initializing Deal Intelligence...</p>
            </div>
        )
    }

    if (error || !lead) {
        return (
            <div className="p-12 text-center bg-white rounded-[2.5rem] border border-rose-100 m-8">
                <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-6">
                    <i className="fas fa-exclamation-triangle text-rose-500 text-3xl"></i>
                </div>
                <h2 className="text-2xl font-black text-neutral-900 mb-2">Deal Not Found</h2>
                <p className="text-neutral-500 mb-6 font-bold">{error || 'The requested deal could not be retrieved.'}</p>
                <button onClick={() => navigate('/deals')} className="px-8 py-3 bg-neutral-900 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-black transition-all">
                    Return to Pipeline
                </button>
            </div>
        )
    }

    return (
        <div className="mx-auto w-full max-w-7xl px-4 py-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Large Deal Hero Header */}
            <DealHeroHeader 
                lead={lead} 
                onBack={() => navigate(-1)} 
                onRefresh={refreshLead}
            />

            {/* Progress Pipeline Tracker */}
            <DealPipelineTracker 
                lead={lead} 
                onStageChange={handleStageChange}
                onShowWonModal={() => setShowWonModal(true)}
                onShowLostModal={() => setShowLostModal(true)}
                onShowSiteVisitModal={() => setShowSiteVisitModal(true)}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                {/* Left Content Area */}
                <div className="lg:col-span-2 space-y-8">
                    {/* Segmented Control Tabs */}
                    <div className="bg-white/50 backdrop-blur-md p-1.5 rounded-[2rem] border border-neutral-100 inline-flex items-center gap-1 shadow-sm">
                        {[
                            { id: 'details', label: 'Overview', icon: 'fa-info-circle' },
                            { id: 'timeline', label: 'History', icon: 'fa-history' },
                            { id: 'tasks', label: 'Tasks', icon: 'fa-check-double' }
                        ].map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`px-8 py-3 rounded-[1.5rem] text-sm font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
                                    activeTab === tab.id 
                                    ? 'bg-neutral-900 text-white shadow-xl scale-105' 
                                    : 'text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100'
                                }`}
                            >
                                <i className={`fas ${tab.icon}`}></i>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {activeTab === 'details' && <DealDetailsGrid lead={lead} />}
                    {activeTab === 'timeline' && (
                        <div className="bg-white rounded-[2.5rem] border border-neutral-100 p-8 shadow-sm">
                            <TimelineView leadId={lead.id} />
                        </div>
                    )}
                </div>

                {/* Right Insights Sidebar */}
                <div className="space-y-8">
                    <DealInsightsSidebar lead={lead} />
                </div>
            </div>

            <DealModals 
                lead={lead}
                showWon={showWonModal}
                setShowWon={setShowWonModal}
                showLost={showLostModal}
                setShowLost={setShowLostModal}
                showSiteVisit={showSiteVisitModal}
                setShowSiteVisit={setShowSiteVisitModal}
                onRefresh={refreshLead}
            />
        </div>
    )
}
