import type { Database } from '../../../../types/db'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface DealPipelineTrackerProps {
    lead: LeadRow
    onStageChange: (stage: string) => void
    onShowWonModal: () => void
    onShowLostModal: () => void
    onShowSiteVisitModal: () => void
}

const STAGES = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won'] as const
type DealStage = typeof STAGES[number]
const LOST_STAGE = 'Closed Lost'

function isDealStage(stage: string): stage is DealStage {
    return (STAGES as readonly string[]).includes(stage)
}

export default function DealPipelineTracker({ 
    lead, 
    onStageChange, 
    onShowWonModal, 
    onShowLostModal,
    onShowSiteVisitModal
}: DealPipelineTrackerProps) {
    const currentStage = lead.deal_stage || 'Qualified'
    const isLost = currentStage === LOST_STAGE
    const currentIndex = isDealStage(currentStage) ? STAGES.indexOf(currentStage) : 0

    const handleStageClick = (stage: string) => {
        if (currentStage === 'Closed Won' || isLost) return
        
        if (stage === 'Closed Won') onShowWonModal()
        else if (stage === 'Closed Lost') onShowLostModal()
        else if (stage === 'Site Visit') onShowSiteVisitModal()
        else onStageChange(stage)
    }

    return (
        <div className="bg-white rounded-[2.5rem] p-10 border border-neutral-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between mb-10">
                <div className="space-y-1">
                    <h2 className="text-2xl font-black text-neutral-900 tracking-tight">Stage Progression</h2>
                    <p className="text-neutral-400 font-bold text-sm uppercase tracking-widest">Pipeline velocity and conversion tracking</p>
                </div>
                {!isLost && currentStage !== 'Closed Won' && (
                    <button 
                        onClick={onShowLostModal}
                        className="px-6 py-2.5 bg-rose-50 text-rose-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-rose-100 transition-all border border-rose-100"
                    >
                        Mark as Lost
                    </button>
                )}
            </div>

            <div className="relative flex items-center justify-between w-full">
                {/* Background Line */}
                <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 bg-neutral-100 rounded-full"></div>
                
                {/* Progress Line */}
                {!isLost && (
                    <div 
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-emerald-500 rounded-full transition-all duration-700 ease-out"
                        style={{ width: `${(currentIndex / (STAGES.length - 1)) * 100}%` }}
                    ></div>
                )}

                {STAGES.map((stage, idx) => {
                    const isActive = currentStage === stage
                    const isCompleted = !isLost && currentIndex > idx

                    return (
                        <div key={stage} className="relative z-10 flex flex-col items-center">
                            <button
                                onClick={() => handleStageClick(stage)}
                                disabled={isLost || currentStage === 'Closed Won' || isActive}
                                className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-500 border-4 ${
                                    isLost 
                                    ? 'bg-neutral-50 border-neutral-100 text-neutral-300'
                                    : isActive 
                                        ? 'bg-emerald-600 border-emerald-100 text-white shadow-xl shadow-emerald-200 scale-125'
                                        : isCompleted
                                            ? 'bg-emerald-100 border-white text-emerald-600'
                                            : 'bg-white border-neutral-100 text-neutral-400 hover:border-emerald-300 hover:text-emerald-500'
                                }`}
                            >
                                <i className={`fas ${getStageIcon(stage)} text-xl`}></i>
                            </button>
                            <span className={`absolute -bottom-10 whitespace-nowrap text-[10px] font-black uppercase tracking-widest transition-colors duration-500 ${
                                isActive ? 'text-emerald-600' : isCompleted ? 'text-neutral-500' : 'text-neutral-300'
                            }`}>
                                {stage}
                            </span>
                        </div>
                    )
                })}
            </div>

            {isLost && (
                <div className="mt-20 p-6 bg-rose-50 rounded-[2rem] border border-rose-100 flex items-center gap-6 animate-in slide-in-from-top-4">
                    <div className="w-14 h-14 bg-rose-600 rounded-2xl flex items-center justify-center shadow-lg shadow-rose-200">
                        <i className="fas fa-circle-xmark text-white text-2xl"></i>
                    </div>
                    <div>
                        <h3 className="text-lg font-black text-rose-900 uppercase tracking-tight">Deal Closed Lost</h3>
                        <p className="text-rose-700 font-bold opacity-75">This opportunity has been moved out of the active pipeline.</p>
                    </div>
                    <button 
                        onClick={() => onStageChange('Qualified')}
                        className="ml-auto px-6 py-3 bg-white text-rose-600 rounded-xl text-xs font-black uppercase tracking-widest border border-rose-200 hover:shadow-lg transition-all"
                    >
                        Reopen Opportunity
                    </button>
                </div>
            )}
        </div>
    )
}

function getStageIcon(stage: string) {
    switch (stage) {
        case 'Qualified': return 'fa-check-double'
        case 'Site Visit': return 'fa-map-location-dot'
        case 'Quotation': return 'fa-file-invoice-dollar'
        case 'Negotiation': return 'fa-handshake-angle'
        case 'Closed Won': return 'fa-trophy'
        default: return 'fa-circle'
    }
}
