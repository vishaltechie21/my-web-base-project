import React, { useState, useEffect } from 'react'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import type { LeadStatusMetadata } from '../../services/organizationLeadStatusService'
import type { CrmUserProfile } from '../../types/user'

interface LeadStatusManagementProps {
    organization: CrmUserProfile
    onClose: () => void
    onUpdateStatuses: (organizationId: string, statuses: string[]) => void
}

export default function LeadStatusManagement({
    organization,
    onClose,
    onUpdateStatuses
}: LeadStatusManagementProps) {
    const [selectedStatuses, setSelectedStatuses] = useState<string[]>([])
    const [loading, setLoading] = useState(true)

    // Load current statuses
    useEffect(() => {
        const loadStatuses = async () => {
            try {
                const statuses = await OrganizationLeadStatusService.getOrganizationStatuses(organization.id)
                setSelectedStatuses(statuses.filter((s: string) => !OrganizationLeadStatusService.getDefaultStatuses().includes(s)))
                setLoading(false)
            } catch (err) {
                console.error('Error loading statuses:', err)
                setLoading(false)
            }
        }
        loadStatuses()
    }, [organization.id])

    const handleStatusToggle = (status: string) => {
        setSelectedStatuses((prev: string[]) =>
            prev.includes(status)
                ? prev.filter((s: string) => s !== status)
                : [...prev, status]
        )
    }

    const handleSave = async () => {
        await onUpdateStatuses(organization.id, selectedStatuses)
        onClose()
    }

    if (loading) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <div className="absolute inset-0 backdrop-blur-sm transition-opacity" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }} onClick={onClose} aria-hidden="true" />
                <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full p-6">
                    <p className="text-center text-neutral-600">Loading statuses...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 backdrop-blur-sm transition-opacity"
                style={{
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    backdropFilter: 'blur(4px)'
                }}
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Modal */}
            <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[95vh] overflow-hidden transform transition-all flex flex-col">
                {/* Header */}
                <div className="bg-gradient-to-r from-primary to-primary-dark px-6 py-4 text-white flex-shrink-0">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-xl font-bold">Manage Lead Statuses</h2>
                            <p className="text-primary-light text-sm font-medium mt-1">{organization.name}</p>
                        </div>
                        <button
                            onClick={onClose}
                            className="text-white hover:text-neutral-200 transition-colors cursor-pointer"
                        >
                            <i className="fas fa-times text-xl"></i>
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="p-6 overflow-y-auto flex-1 min-h-0 bg-neutral-50">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {OrganizationLeadStatusService.getAvailableStatusOptions().map((statusMeta) => {
                            const isSelected = selectedStatuses.includes(statusMeta.status)
                            return (
                                <div
                                    key={statusMeta.status}
                                    className={`flex items-start space-x-3 p-4 border rounded-xl transition-all duration-200 cursor-pointer ${isSelected
                                        ? 'bg-white border-primary shadow-md'
                                        : 'bg-white border-neutral-200 hover:border-primary-light'
                                        }`}
                                    onClick={() => handleStatusToggle(statusMeta.status)}
                                >
                                    <div className={`mt-1 h-5 w-5 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-primary border-primary' : 'bg-white border-neutral-300'
                                        }`}>
                                        {isSelected && <i className="fas fa-check text-white text-[10px]"></i>}
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2">
                                            <i className={`fas ${statusMeta.icon} ${isSelected ? 'text-primary' : 'text-neutral-400'} text-xs`}></i>
                                            <label className={`text-sm font-semibold cursor-pointer ${isSelected ? 'text-neutral-900' : 'text-neutral-700'}`}>
                                                {statusMeta.status}
                                            </label>
                                        </div>
                                        <p className="text-[10px] text-neutral-500 mt-1 uppercase tracking-wider font-medium">
                                            {statusMeta.category.replace(/_/g, ' ')}
                                        </p>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-white border-t border-neutral-200 flex items-center justify-end space-x-3">
                    <button
                        onClick={onClose}
                        className="px-6 py-2 bg-neutral-100 text-neutral-700 text-sm font-semibold rounded-lg hover:bg-neutral-200 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        className="px-6 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-dark transition-colors shadow-lg shadow-primary/20 cursor-pointer"
                    >
                        Save Statuses
                    </button>
                </div>
            </div>
        </div>
    )
}
