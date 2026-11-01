import React from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { Database } from '../../../types/db'
import { formatDate } from '../../../utils/dateFormat'
import { useProfile } from '../../../hooks/useProfile'
import { useAuthorizationAccess } from '../../../components/layout/authorization-context'
import { canUserProgressDealStage } from '../../../utils/crmAccess'
import { hasPermissionSync } from '../../../utils/permissions'

/**
 * Deal stage progress navigator for lead profiles.
 * Shows start/end dates plus stage buttons with connectors and modal triggers.
 */
export default function LeadProfileDealStages({
    lead,
    shouldBlockTopAction,
    areTopActionsTemporarilyDisabled,
    onShowClosedWonModal,
    onShowClosedLostModal,
    onShowSiteVisitModal,
    onShowNegotiationModal,
    onShowQualifiedModal,
    onShowQuotationModal,
    onStageChange
}: LeadProfileDealStagesProps) {
    const { data: profile } = useProfile()
    const { can } = useAuthorizationAccess()
    const hasEditDealStagesPerm = hasPermissionSync(profile || null, 'edit_deal_stages')
    const canProgressDealStage = canUserProgressDealStage(profile ?? null, lead.assigned_to, can) && hasEditDealStagesPerm

    const getDealStageTooltip = () => {
        if (isDealClosed) return 'This deal is closed and cannot be changed'
        if (!hasEditDealStagesPerm) return 'You do not have permission to update deal stage'
        if (!canProgressDealStage) return 'You can only update deal stages for deals assigned to you'
        return undefined
    }

    if (!lead.is_deal) {
        return null
    }

    const stages = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost'] as const
    type Stage = typeof stages[number]

    const isStageValue = (value: string | null): value is Stage =>
        stages.includes(value as Stage)

    const safeCurrentStage = isStageValue(lead.deal_stage) ? lead.deal_stage : stages[0]
    const isDealClosed = lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost'

    const renderConnector = (currentStage: Stage, index: number) => {
        if (index >= stages.length - 1) {
            return null
        }

        const nextStage = stages[index + 1]
        const nextStageIndex = stages.indexOf(nextStage)
        const currentIndex = stages.indexOf(safeCurrentStage)

        if (currentStage === 'Closed Won' && nextStage === 'Closed Lost') {
            return <div className="h-1 w-8 mx-1 rounded bg-neutral-200"></div>
        }

        if (currentStage === 'Negotiation' && nextStage === 'Closed Won') {
            if (lead.deal_stage === 'Closed Lost') {
                return <div className="h-1 w-8 mx-1 rounded bg-neutral-200"></div>
            }
            if (lead.deal_stage === 'Closed Won') {
                return <div className="h-1 w-8 mx-1 rounded bg-success"></div>
            }
        }

        const stagesCompleted = isStageCompleted(stages.indexOf(currentStage))
        const connectorClass = stagesCompleted
            ? 'bg-success'
            : isStageActive(currentStage) || nextStageIndex === currentIndex
                ? isDealClosed && lead.deal_stage === 'Closed Won'
                    ? 'bg-success'
                    : isDealClosed && lead.deal_stage === 'Closed Lost'
                        ? 'bg-error'
                        : 'bg-primary'
                : 'bg-neutral-200'

        return <div className={`h-1 w-8 mx-1 rounded ${connectorClass}`}></div>
    }

    const isStageActive = (stage: Stage) => lead.deal_stage === stage

    const isStageCompleted = (stageIndex: number) => {
        const currentIndex = stages.indexOf(safeCurrentStage)
        const stageName = stages[stageIndex]

        if (lead.deal_stage === 'Closed Lost' && stageName === 'Closed Won') {
            return false
        }
        if (lead.deal_stage === 'Closed Won' && stageName === 'Closed Lost') {
            return false
        }
        return stageIndex < currentIndex
    }

    const getStageIcon = (stageName: Stage) => {
        switch (stageName) {
            case 'Qualified':
                return 'fa-check-circle'
            case 'Site Visit':
                return 'fa-map-marked-alt'
            case 'Quotation':
                return 'fa-file-invoice-dollar'
            case 'Negotiation':
                return 'fa-handshake'
            case 'Closed Won':
                return 'fa-thumbs-up'
            case 'Closed Lost':
                return 'fa-thumbs-down'
            default:
                return 'fa-circle'
        }
    }

    const handleStageClick = (stage: Stage) => {
        if (!canProgressDealStage) {
            return
        }
        if (shouldBlockTopAction()) {
            return
        }
        if (isDealClosed) {
            return
        }
        if (stage === 'Closed Won') {
            onShowClosedWonModal(true)
        } else if (stage === 'Closed Lost') {
            onShowClosedLostModal(true)
        } else if (stage === 'Qualified') {
            onShowQualifiedModal(true)
        } else if (stage === 'Site Visit') {
            onShowSiteVisitModal(true)
        } else if (stage === 'Quotation') {
            onShowQuotationModal(true)
        } else if (stage === 'Negotiation') {
            onShowNegotiationModal(true)
        } else {
            onStageChange(stage)
        }
    }

    const canChangeStage = canProgressDealStage && !isDealClosed && !areTopActionsTemporarilyDisabled

    return (
        <div className="mb-6 bg-white rounded-lg shadow-lg border p-4">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-6">
                    {lead.deal_start_date && (
                        <div className="flex items-center">
                            <span className="text-sm font-medium text-neutral-600 mr-2">START</span>
                            <span className="text-sm font-semibold text-neutral-900">
                                {formatDate(lead.deal_start_date)}
                            </span>
                        </div>
                    )}
                    {(lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost') && lead.deal_end_date && (
                        <div className="flex items-center">
                            <span className="text-sm font-medium text-neutral-600 mr-2">END</span>
                            <span className="text-sm font-semibold text-neutral-900">
                                {formatDate(lead.deal_end_date)}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex items-center overflow-x-auto pb-2">
                {stages.map((stage, index) => {
                    const active = isStageActive(stage)
                    const completed = isStageCompleted(index)
                    const stageClasses = active && isDealClosed && lead.deal_stage === 'Closed Won'
                        ? 'bg-success-light text-success-dark border-2 border-success shadow-md'
                        : active && isDealClosed && lead.deal_stage === 'Closed Lost'
                            ? 'bg-error-light text-error-dark border-2 border-error shadow-md'
                            : active && !isDealClosed
                                ? 'bg-primary-100 text-primary border-2 border-primary shadow-md'
                                : completed
                                    ? 'bg-success/10 text-success-dark border border-success'
                                    : 'bg-theme-secondary text-neutral-700 border border-neutral-200 hover:bg-neutral-50'

                    return (
                        <div key={stage} className="flex items-center">
                            <div
                                className={!canChangeStage ? 'cursor-not-allowed opacity-60' : ''}
                                title={getDealStageTooltip()}
                            >
                                <button
                                    onClick={() => handleStageClick(stage)}
                                    disabled={!canChangeStage}
                                    aria-disabled={!canChangeStage}
                                    className={`px-6 py-3 rounded-lg font-semibold text-sm transition-all duration-200 whitespace-nowrap flex items-center ${!canChangeStage ? 'pointer-events-none' : 'cursor-pointer'} ${stageClasses}`}
                                >
                                    <i className={`fas ${getStageIcon(stage)} mr-2`}></i>
                                    {stage}
                                    {active && <i className="fas fa-chevron-down ml-2 text-xs"></i>}
                                </button>
                            </div>
                            {renderConnector(stage, index)}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

type LeadProfileDealStagesProps = {
    lead: LeadRow
    shouldBlockTopAction: () => boolean
    areTopActionsTemporarilyDisabled: boolean
    onShowClosedWonModal: Dispatch<SetStateAction<boolean>>
    onShowClosedLostModal: Dispatch<SetStateAction<boolean>>
    onShowSiteVisitModal: Dispatch<SetStateAction<boolean>>
    onShowNegotiationModal: Dispatch<SetStateAction<boolean>>
    onShowQualifiedModal: Dispatch<SetStateAction<boolean>>
    onShowQuotationModal: Dispatch<SetStateAction<boolean>>
    onStageChange: (stage: string) => void | Promise<void>
}

type LeadRow = Database['public']['Tables']['leads']['Row']
