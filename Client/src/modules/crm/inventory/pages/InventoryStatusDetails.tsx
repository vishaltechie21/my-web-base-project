import { useState, useEffect } from 'react'
import { TableHeader } from '@shared/components/ui/TableHeader'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { inventoryDashboardService, type UnitDetail } from '@crm/inventory/api/inventoryDashboardService'
import { UI_TERMINOLOGY } from '@shared/constants/terminology'
import Loader from '@shared/components/Loader'
import { Button } from '@shared/components/ui/Button'

export default function InventoryStatusDetails() {
    const { data: profile } = useProfile()
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()
    const status = searchParams.get('status')
    const days = searchParams.get('days') !== null ? Number(searchParams.get('days')) : undefined
    const [units, setUnits] = useState<UnitDetail[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        async function fetchDetails() {
            if (!profile || !status) return
            setLoading(true)
            try {
                const data = await inventoryDashboardService(profile).getStatusUnits(status, days)
                setUnits(data)
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to fetch details')
            } finally {
                setLoading(false)
            }
        }
        fetchDetails()
    }, [profile, status, days])

    const getStatusBadge = (status: string) => {
        const styles: Record<string, string> = {
            'available': 'bg-emerald-100 text-emerald-700 border-emerald-200',
            'hold': 'bg-amber-100 text-amber-700 border-amber-200',
            'strong_hold': 'bg-purple-100 text-purple-700 border-purple-200',
            'sold': 'bg-blue-100 text-blue-700 border-blue-200',
            'registry': 'bg-red-100 text-red-700 border-red-200'
        }
        return styles[status] || 'bg-gray-100 text-gray-700 border-gray-200'
    }

    const formatStatus = (s: string) => {
        if (s === 'sold') return UI_TERMINOLOGY.SOLD;
        return s.replace('_', ' ').toUpperCase();
    }

    const statusDisplayName =
        status === 'totalUnits' ? 'Total' :
            status === 'availableUnits' ? 'Available' :
                status === 'bookedUnits' ? UI_TERMINOLOGY.SOLD :
                    status === 'holdUnits' ? 'On Hold' :
                        status === 'strongHoldUnits' ? 'Strong Hold' :
                            status === 'soldUnits' ? 'Registered' :
                                status?.replace(/Units$/, '').replace(/([A-Z])/, ' $1').trim()

    if (loading) return <Loader label="Loading unit details..." />

    return (
        <div className="mx-auto w-full max-w-7xl pb-12 p-4">
            <div className="mb-8 flex items-center justify-between">
                <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      icon="fas fa-arrow-left"
                      aria-label="Back to Dashboard"
                      onClick={() => navigate(-1)}
                    />
                    <h1 className="text-3xl font-bold text-neutral-800 capitalize">
                        {days === 0 ? "Today's " : days !== undefined ? `Recent ` : "Total "}
                        {statusDisplayName} Units
                    </h1>
                    <p className="text-neutral-500 mt-1">
                        {days === 0 ? "Units updated today" : days !== undefined ? `Units updated in the last ${days} days` : "Detailed list of units currently"} in {
                            status === 'totalUnits' ? 'all' :
                                status === 'availableUnits' ? 'available' :
                                    status === 'bookedUnits' ? UI_TERMINOLOGY.SOLD.toLowerCase() :
                                        status === 'holdUnits' ? 'on hold' :
                                            status === 'strongHoldUnits' ? 'strong hold' :
                                                status === 'soldUnits' ? 'registered' :
                                                    status?.replace(/Units$/, '').replace(/([A-Z])/, ' $1').toLowerCase().trim()
                        } status
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    {days !== undefined && status && (
                        <button
                            onClick={() => navigate(`/inventory/details?status=${status}`)}
                            className="bg-white px-4 py-3 rounded-2xl shadow-sm border border-neutral-100 text-sm font-semibold text-primary hover:bg-primary/5 transition-colors"
                        >
                            View All Current {statusDisplayName}
                        </button>
                    )}
                    <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-neutral-100 min-w-[140px] relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-1 h-full bg-primary/20"></div>
                        <span className="text-sm font-semibold text-neutral-500 uppercase tracking-wider block">
                            {days !== undefined ? "Period Count" : "Total Count"}
                        </span>
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-neutral-800">{units.length}</span>
                            {days !== undefined && (
                                <span className="text-[10px] font-bold text-primary bg-primary/5 px-1.5 py-0.5 rounded tracking-tight">
                                    FILTERED BY TIME RANGE
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {error ? (
                <div className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl">
                    {error}
                </div>
            ) : (
                <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
                    <TableHeader title="Units" subtitle={`${units.length} unit${units.length !== 1 ? 's' : ''}`} />
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-neutral-50 border-b border-neutral-100">
                                    <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Plot Number</th>
                                    <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Project</th>
                                    <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Block</th>
                                    <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Status</th>
                                    {status !== 'availableUnits' && (
                                        <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">
                                            {status === 'bookedUnits' ? 'Booked Date' : 
                                             status === 'soldUnits' ? 'Registry Date' : 
                                             status === 'strongHoldUnits' ? 'Strong Hold Date' : 
                                             status === 'holdUnits' ? 'Hold Date' :
                                             'Status Date'}
                                        </th>
                                    )}
                                    <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Last Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100">
                                {units.map((unit) => (
                                    <tr 
                                        key={unit.id} 
                                        className="hover:bg-neutral-50 transition-colors"
                                    >
                                        <td className="px-6 py-4 font-bold text-neutral-800">{unit.plot_number}</td>
                                        <td className="px-6 py-4 text-neutral-600">{unit.project_name}</td>
                                        <td className="px-6 py-4">
                                            {unit.block_name ? (
                                                <span className="text-neutral-600">{unit.block_name}</span>
                                            ) : (
                                                <span className="text-neutral-400 italic text-sm">No Block</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${getStatusBadge(unit.status)}`}>
                                                {formatStatus(unit.status).toUpperCase()}
                                            </span>
                                        </td>
                                        {status !== 'availableUnits' && (
                                            <td className="px-6 py-4 text-neutral-600 text-sm">
                                                {unit.status === 'sold' ? (unit.sold_date ? new Date(unit.sold_date).toLocaleDateString() : 'N/A') :
                                                 unit.status === 'registry' ? (unit.registry_date ? new Date(unit.registry_date).toLocaleDateString() : 'N/A') :
                                                 unit.status === 'hold' || unit.status === 'strong_hold' ? (unit.last_action_date ? new Date(unit.last_action_date).toLocaleDateString() : 'N/A') :
                                                 'N/A'}
                                            </td>
                                        )}
                                        <td className="px-6 py-4 text-neutral-500 text-sm">
                                            {unit.last_action_date ? new Date(unit.last_action_date).toLocaleDateString() : 'N/A'}
                                        </td>
                                    </tr>
                                ))}
                                {units.length === 0 && (
                                    <tr>
                                        <td colSpan={status === 'availableUnits' ? 5 : 6} className="px-6 py-12 text-center text-neutral-500 italic">
                                            {days !== undefined
                                                ? `No ${statusDisplayName?.toLowerCase()} units were updated in this time range.`
                                                : 'No units found for this status.'}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    )
}
