import { useState, useEffect, useCallback } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { ProjectService } from '../../../services/projectService'
import { formatDatePreserveInput } from '../../../utils/dateFormat'
import type { OverduePriceUnit } from '../../../types/project'

export default function OverduePriceUnits() {
    const { data: profile } = useProfile()
    const [units, setUnits] = useState<OverduePriceUnit[]>([])
    const [loading, setLoading] = useState(true)

    const loadUnits = useCallback(async () => {
        if (!profile) return
        setLoading(true)
        try {
            const data = await ProjectService.getOverduePriceUnits(profile)
            setUnits(data)
        } catch (error) {
            console.error('Error loading overdue price units:', error)
        } finally {
            setLoading(false)
        }
    }, [profile])

    useEffect(() => {
        loadUnits()
    }, [loadUnits])

    const formatCurrency = (value: number | null) => {
        if (value === null || value === undefined) return '—'
        return `₹${Number(value).toLocaleString('en-IN')}`
    }

    return (
        <div className="p-6">
            <div className="mb-6">
                <div className="flex items-center mb-2">
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                        <i className="fas fa-indian-rupee-sign text-white text-xl"></i>
                    </div>
                    <h1 className="text-4xl font-bold text-neutral-800">Overdue Price Units</h1>
                </div>
                <p className="text-neutral-600 text-lg">Booked units that have passed their overdue price date without update.</p>
            </div>

            {loading ? (
                <div className="flex justify-center py-12">
                    <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
                </div>
            ) : units.length === 0 ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500 border border-dashed border-gray-300">
                    No overdue price units found.
                </div>
            ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Unit Number
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Project
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Block
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Overdue Price Date
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Original Price
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Overdue Price
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {units.map(unit => (
                                    <tr key={unit.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className="text-sm font-semibold text-gray-900">{unit.plot_number}</span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className="text-sm text-gray-700">{unit.project_name || '—'}</span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className="text-sm text-gray-700">{unit.block_name || '—'}</span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className="text-sm font-medium text-red-600">
                                                {unit.overdue_price_date ? formatDatePreserveInput(unit.overdue_price_date) : '—'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className="text-sm text-gray-700">{formatCurrency(unit.price)}</span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className="text-sm font-semibold text-orange-600">{formatCurrency(unit.overdue_price)}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
                        <p className="text-sm text-gray-500">
                            Showing {units.length} overdue price unit{units.length !== 1 ? 's' : ''}
                        </p>
                    </div>
                </div>
            )}
        </div>
    )
}
