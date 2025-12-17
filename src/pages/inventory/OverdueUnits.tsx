import { useState, useEffect, useCallback } from 'react'
import Swal from 'sweetalert2'
import { useProfile } from '../../hooks/useProfile'
import { ProjectService } from '../../services/projectService'
import { unitReleaseRequestService } from '../../services/unitReleaseRequestService'
import { formatDatePreserveInput } from '../../utils/dateFormat'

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

export default function OverdueUnits() {
    const { data: profile } = useProfile()
    const [units, setUnits] = useState<OverdueUnit[]>([])
    const [loading, setLoading] = useState(true)
    const [actionProcessing, setActionProcessing] = useState<string | null>(null)

    const loadUnits = useCallback(async () => {
        if (!profile) return
        setLoading(true)
        try {
            const data = await ProjectService.getOverdueUnits(profile)
            setUnits(data)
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

    return (
        <div className="p-6">
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <i className="fas fa-clock text-error"></i>
                    Overdue Units
                </h1>
                <p className="text-gray-500">Manage units that have exceeded their hold period.</p>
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
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
