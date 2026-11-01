import { useState, useEffect, useCallback } from 'react'
import Swal from 'sweetalert2'
import { useProfile } from '../../../hooks/useProfile'
import { ProjectService } from '../../../services/projectService'
import { unitReleaseRequestService } from '../../../services/unitReleaseRequestService'
import { formatDatePreserveInput } from '../../../utils/dateFormat'

interface LeadInfo {
    id: string
    full_name: string | null
    deal_stage: string | null
}

interface OverdueUnit {
    id: string
    plot_number: string
    status: string
    hold_valid_till: string | null
    projects?: { id: string; name: string } | null
    blocks?: { id: string; name: string } | null
    leads?: LeadInfo[] | null
}

const formatExtensionReason = (reason: string, date: string, amount: string) => {
    return `[EXTENSION|Date:${date}|Amount:${amount}] ${reason}`
}

const parseReason = (reason: string) => {
    const extensionRegex = /^\[EXTENSION\|Date:(.*?)\|Amount:(.*?)\]\s*(.*)$/
    const match = reason.match(extensionRegex)
    if (match) {
        return {
            type: 'Extension',
            date: match[1],
            amount: match[2],
            text: match[3]
        }
    }
    return { type: 'Release', text: reason }
}

export default function OverdueUnits() {
    const { data: profile } = useProfile()
    const [units, setUnits] = useState<OverdueUnit[]>([])
    const [loading, setLoading] = useState(true)
    const [actionProcessing, setActionProcessing] = useState<string | null>(null)

    const [pendingRequests, setPendingRequests] = useState<Map<string, { id: string; plot_number: string; reason: string; requestedBy: string }>>(new Map())

    const loadUnits = useCallback(async () => {
        if (!profile) return
        setLoading(true)
        try {
            const data = await ProjectService.getOverdueUnits(profile) as OverdueUnit[]
            setUnits(data)

            if (data.length > 0) {
                const pending = await unitReleaseRequestService.checkPendingReleaseRequests(data.map(u => u.id))
                setPendingRequests(pending)
            } else {
                setPendingRequests(new Map())
            }
        } catch (error) {
            console.error(error)
            // void Swal.fire('Error', 'Failed to load overdue units', 'error')
        } finally {
            setLoading(false)
        }
    }, [profile])

    useEffect(() => {
        loadUnits()
    }, [loadUnits])

    const getActiveLead = (unit: OverdueUnit): LeadInfo | null => {
        if (!unit.leads || unit.leads.length === 0) return null
        // Prioritize active deal
        const active = unit.leads.find(l =>
            l.deal_stage !== 'Deal Closed Lost' &&
            l.deal_stage !== 'Deal Closed Won' &&
            l.deal_stage !== 'Junk Lead'
        )
        return active || unit.leads[0]
    }

    const handleRequestRelease = async (unit: OverdueUnit) => {
        const lead = getActiveLead(unit)
        if (!lead) {
            void Swal.fire('Error', 'No active lead found for this unit. Cannot create request.', 'error')
            return
        }

        const { value: reason } = await Swal.fire({
            title: 'Request Release',
            input: 'textarea',
            inputLabel: 'Reason',
            inputPlaceholder: 'Why do you want to release this unit?',
            showCancelButton: true,
            confirmButtonText: 'Submit Request',
            confirmButtonColor: '#dc2626'
        })

        if (!reason) return

        setActionProcessing(unit.id)
        try {
            await unitReleaseRequestService.createReleaseRequest({
                leadId: lead.id,
                plotId: unit.id,
                reason: reason,
                organizationId: profile?.organization_id || '', // Should handle if org id missing
                requestedBy: profile?.id || ''
            })
            void Swal.fire('Success', 'Release request submitted', 'success')
            loadUnits() // Refresh
        } catch (error) {
            const msg = error instanceof Error ? error.message : 'Unknown error'
            void Swal.fire('Error', msg, 'error')
        } finally {
            setActionProcessing(null)
        }
    }

    const handleRequestExtension = async (unit: OverdueUnit) => {
        const lead = getActiveLead(unit)
        if (!lead) {
            void Swal.fire('Error', 'No active lead found for this unit. Cannot create request.', 'error')
            return
        }

        const { value: formValues } = await Swal.fire({
            title: 'Request Extension',
            html: `
        <div class="space-y-3 text-left">
            <div>
                <label class="block text-sm font-medium text-gray-700">New Validity Date</label>
                <input id="swal-input1" type="date" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm border p-2">
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700">Extension Amount</label>
                <input id="swal-input2" type="number" placeholder="0.00" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm border p-2">
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700">Reason</label>
                <textarea id="swal-input3" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm border p-2" placeholder="Reason for extension..."></textarea>
            </div>
        </div>
      `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'Submit Extension Request',
            preConfirm: () => {
                const date = (document.getElementById('swal-input1') as HTMLInputElement).value
                const amount = (document.getElementById('swal-input2') as HTMLInputElement).value
                const reason = (document.getElementById('swal-input3') as HTMLTextAreaElement).value

                if (!date || !amount || !reason) {
                    Swal.showValidationMessage('Please fill all fields')
                }
                return { date, amount, reason }
            }
        })

        if (!formValues) return

        const formattedReason = formatExtensionReason(formValues.reason, formValues.date, formValues.amount)

        setActionProcessing(unit.id)
        try {
            await unitReleaseRequestService.createReleaseRequest({
                leadId: lead.id,
                plotId: unit.id,
                reason: formattedReason,
                organizationId: profile?.organization_id || '',
                requestedBy: profile?.id || ''
            })
            void Swal.fire('Success', 'Extension request submitted', 'success')
            loadUnits()
        } catch (error) {
            const msg = error instanceof Error ? error.message : 'Unknown error'
            void Swal.fire('Error', msg, 'error')
        } finally {
            setActionProcessing(null)
        }
    }

    const handleApproveRequest = async (requestId: string) => {
        if (!profile) return
        setActionProcessing(requestId)
        try {
            await unitReleaseRequestService.decideReleaseRequest({
                requestId,
                action: 'approve'
            }, profile)
            void Swal.fire('Approved', 'Request approved successfully', 'success')
            loadUnits()
        } catch (error) {
            const msg = error instanceof Error ? error.message : 'Unknown error'
            void Swal.fire('Error', msg, 'error')
        } finally {
            setActionProcessing(null)
        }
    }

    const handleRejectRequest = async (requestId: string) => {
        if (!profile) return

        const { value: notes } = await Swal.fire({
            title: 'Reject Request',
            input: 'textarea',
            inputLabel: 'Reason for rejection',
            showCancelButton: true,
            confirmButtonText: 'Reject',
            confirmButtonColor: '#dc2626'
        })

        if (!notes) return

        setActionProcessing(requestId)
        try {
            await unitReleaseRequestService.decideReleaseRequest({
                requestId,
                action: 'reject',
                decisionNotes: notes
            }, profile)
            void Swal.fire('Rejected', 'Request rejected', 'success')
            loadUnits()
        } catch (error) {
            const msg = error instanceof Error ? error.message : 'Unknown error'
            void Swal.fire('Error', msg, 'error')
        } finally {
            setActionProcessing(null)
        }
    }

    return (
        <div className="p-6">
            <div className="mb-6">
                <div className="flex items-center mb-2">
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                        <i className="fas fa-clock text-white text-xl"></i>
                    </div>
                    <h1 className="text-4xl font-bold text-neutral-800">Overdue Units</h1>
                </div>
                <p className="text-neutral-600 text-lg">Manage units that have exceeded their hold period.</p>
            </div>

            {loading ? (
                <div className="flex justify-center py-12">
                    <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
                </div>
            ) : units.length === 0 ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500 border border-dashed border-gray-300">
                    No overdue units found.
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {units.map(unit => {
                        const lead = getActiveLead(unit)
                        const isPending = pendingRequests.has(unit.id)
                        const pendingData = pendingRequests.get(unit.id)
                        const requestDetails = pendingData ? parseReason(pendingData.reason) : null
                        return (
                            <div key={unit.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="p-5">
                                    <div className="flex justify-between items-start mb-4">
                                        <div>
                                            <h3 className="text-lg font-bold text-gray-900">{unit.plot_number}</h3>
                                            <p className="text-sm text-gray-500">
                                                {unit.projects?.name} {unit.blocks?.name ? `• ${unit.blocks.name}` : ''}
                                            </p>
                                        </div>
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                            Overdue
                                        </span>
                                    </div>

                                    <div className="space-y-3 text-sm">
                                        <div className="flex justify-between border-b pb-2">
                                            <span className="text-gray-500">Valid Till</span>
                                            <span className="font-medium text-red-600">
                                                {unit.hold_valid_till ? formatDatePreserveInput(unit.hold_valid_till) : 'N/A'}
                                            </span>
                                        </div>
                                        <div className="flex justify-between border-b pb-2">
                                            <span className="text-gray-500">Lead</span>
                                            <span className="font-medium text-gray-900 truncate max-w-[150px]">
                                                {lead?.full_name || 'Unknown'}
                                            </span>
                                        </div>
                                    </div>

                                    {isPending && requestDetails ? (
                                        (profile?.role === 'manager' || profile?.role === 'organization') ? (
                                            <div className="mt-5 space-y-2">
                                                <div className="text-xs text-yellow-800 bg-yellow-50 p-3 rounded-md mb-2 border border-yellow-200 shadow-sm">
                                                    <div className="flex justify-between items-center border-b border-yellow-200 pb-1.5 mb-2">
                                                        <span className="font-bold uppercase tracking-wider text-[10px]">{requestDetails.type} Request</span>
                                                        {requestDetails.type === 'Extension' ?
                                                            <i className="fas fa-calendar-plus text-yellow-600"></i> :
                                                            <i className="fas fa-unlock text-yellow-600"></i>
                                                        }
                                                    </div>

                                                    {requestDetails.type === 'Extension' ? (
                                                        <div className="space-y-1.5">
                                                            <div className="flex justify-between items-center">
                                                                <span className="text-yellow-600">New Validity:</span>
                                                                <span className="font-semibold bg-white px-1.5 rounded border border-yellow-100">
                                                                    {formatDatePreserveInput(requestDetails.date)}
                                                                </span>
                                                            </div>
                                                            <div className="flex justify-between items-center">
                                                                <span className="text-yellow-600">Amount:</span>
                                                                <span className="font-semibold text-green-700">
                                                                    ₹{Number(requestDetails.amount).toLocaleString()}
                                                                </span>
                                                            </div>
                                                            <div className="pt-1.5 mt-1.5 border-t border-dashed border-yellow-200">
                                                                <span className="text-yellow-600 block text-[10px] mb-0.5">Reason:</span>
                                                                <span className="italic block leading-snug">{requestDetails.text}</span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="italic leading-snug">{requestDetails.text}</div>
                                                    )}

                                                    <div className="mt-2 pt-2 border-t border-yellow-200 flex justify-between items-center text-[10px] text-yellow-700 opacity-80">
                                                        <span>Requested by:</span>
                                                        <span className="font-semibold">{pendingData?.requestedBy || 'Agent'}</span>
                                                    </div>
                                                </div>
                                                {profile?.role === 'manager' && (
                                                    <div className="grid grid-cols-2 gap-3">
                                                        <button
                                                            onClick={() => handleApproveRequest(pendingData!.id)}
                                                            disabled={!!actionProcessing}
                                                            className="flex justify-center items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
                                                        >
                                                            {actionProcessing === pendingData!.id ? <i className="fas fa-spinner fa-spin"></i> : 'Approve'}
                                                        </button>
                                                        <button
                                                            onClick={() => handleRejectRequest(pendingData!.id)}
                                                            disabled={!!actionProcessing}
                                                            className="flex justify-center items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                                                        >
                                                            Reject
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="mt-5 text-center p-3 bg-yellow-50 text-yellow-800 rounded-md text-sm font-medium border border-yellow-200">
                                                <div className="flex items-center justify-center gap-2 mb-1">
                                                    <i className="fas fa-clock text-yellow-600"></i>
                                                    <span className="font-bold">Request Pending</span>
                                                </div>
                                                {requestDetails.type === 'Extension' ? (
                                                    <div className="text-xs font-normal opacity-80 mt-1">
                                                        Wait until manager approves extension to <br />
                                                        <span className="font-semibold">{formatDatePreserveInput(requestDetails.date)}</span>
                                                    </div>
                                                ) : (
                                                    <div className="text-xs font-normal opacity-80 mt-1">
                                                        Wait until manager approves release.
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    ) : (
                                        (profile?.role === 'manager' || profile?.role === 'organization') ? (
                                            <div className="mt-5 text-center p-3 rounded-md text-xs text-gray-400 bg-gray-50 border border-gray-100 italic">
                                                Waiting for agent action
                                            </div>
                                        ) : (
                                            <div className="mt-5 grid grid-cols-2 gap-3">
                                                <button
                                                    onClick={() => handleRequestRelease(unit)}
                                                    disabled={!!actionProcessing}
                                                    className="flex justify-center items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                                                >
                                                    {actionProcessing === unit.id ? <i className="fas fa-spinner fa-spin"></i> : 'Release'}
                                                </button>
                                                <button
                                                    onClick={() => handleRequestExtension(unit)}
                                                    disabled={!!actionProcessing}
                                                    className="flex justify-center items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                                                >
                                                    Extend
                                                </button>
                                            </div>
                                        )
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
