import { useState, useEffect, useMemo } from 'react'
import Swal from 'sweetalert2'
import update from 'immutability-helper'
import type { Block, CreateBlockData } from '../types/project'
import { calculateGridDimensions } from '../utils/gridCalculations'

interface UnitDistributionModalProps {
    isOpen: boolean
    onClose: () => void
    onConfirm: (
        blockUpdates: Record<string, number>, // blockId -> newCount
        newBlocks: CreateBlockData[]
    ) => void
    projectTotal: number
    existingBlocks: Block[]
    // Current edits from parent to initialize properly
    initialBlockCounts: Record<string, number>
    initialNewBlocks: CreateBlockData[]
}

export default function UnitDistributionModal({
    isOpen,
    onClose,
    onConfirm,
    projectTotal,
    existingBlocks,
    initialBlockCounts,
    initialNewBlocks
}: UnitDistributionModalProps) {
    // Local state for edits
    const [blockCounts, setBlockCounts] = useState<Record<string, number>>({})
    const [newBlocks, setNewBlocks] = useState<CreateBlockData[]>([])

    // State for adding a new block within the modal
    const [showAddBlock, setShowAddBlock] = useState(false)
    const [newBlockName, setNewBlockName] = useState('')
    const [newBlockCount, setNewBlockCount] = useState<number | ''>('')

    // Initialize state when modal opens
    useEffect(() => {
        if (isOpen) {
            setBlockCounts({ ...initialBlockCounts })
            setNewBlocks([...initialNewBlocks])
            setShowAddBlock(false)
            setNewBlockName('')
            setNewBlockCount('')
        }
    }, [isOpen, initialBlockCounts, initialNewBlocks])

    // Calculate stats
    const currentTotal = useMemo(() => {
        let sum = 0
        // Sum existing blocks
        existingBlocks.forEach(block => {
            sum += (blockCounts[block.id] !== undefined ? blockCounts[block.id] : block.number_of_plots)
        })
        // Sum new blocks
        newBlocks.forEach(block => {
            sum += block.number_of_plots
        })
        return sum
    }, [existingBlocks, blockCounts, newBlocks])

    const remaining = projectTotal - currentTotal

    const handleBlockCountChange = (blockId: string, value: string) => {
        const numValue = parseInt(value) || 0
        setBlockCounts(prev => ({
            ...prev,
            [blockId]: numValue
        }))
    }

    const handleNewBlockCountChange = (index: number, value: string) => {
        const numValue = parseInt(value) || 0
        setNewBlocks(prev => update(prev, {
            [index]: {
                number_of_plots: { $set: numValue }
            }
        }))
    }

    const handleAddNewBlock = () => {
        if (!newBlockName.trim()) {
            return
        }
        const count = typeof newBlockCount === 'number' ? newBlockCount : 0

        // Auto calculate grid
        const { rows, cols } = calculateGridDimensions(count)

        setNewBlocks(prev => [...prev, {
            name: newBlockName.trim(),
            number_of_plots: count,
            grid_rows: rows,
            grid_cols: cols
        }])

        setNewBlockName('')
        setNewBlockCount('')
        setShowAddBlock(false)
    }

    const handleRemoveNewBlock = (index: number) => {
        setNewBlocks(prev => prev.filter((_, i) => i !== index))
    }

    const handleConfirm = () => {
        if (remaining !== 0) {
            // Ideally should be disabled, but strict check here
            return
        }

        // Prepare updates
        // For new blocks, we need to ensure grid dimensions are updated if counts changed
        const processedNewBlocks = newBlocks.map(b => {
            const { rows, cols } = calculateGridDimensions(b.number_of_plots)
            return {
                ...b,
                grid_rows: rows,
                grid_cols: cols
            }
        })

        onConfirm(blockCounts, processedNewBlocks)
    }

    const autoFillRemaining = () => {
        if (remaining > 0) {
            // Suggest adding a new block with remaining
            setNewBlockName('Phase X')
            setNewBlockCount(remaining)
            setShowAddBlock(true)
        }
    }

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-[60] overflow-y-auto">
            <div className="flex min-h-screen items-center justify-center p-4">
                {/* Backdrop */}
                <div
                    className="fixed inset-0 bg-black/50 transition-opacity"
                    onClick={onClose}
                />

                {/* Modal */}
                <div className="relative w-full max-w-2xl transform rounded-lg bg-white p-6 shadow-xl transition-all">
                    <div className="mb-6 flex items-center justify-between">
                        <h3 className="text-xl font-semibold text-gray-900">Distribute Units</h3>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-500">
                            <span className="sr-only">Close</span>
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    <div className="space-y-6">
                        {/* Stats Cards */}
                        <div className="grid grid-cols-3 gap-4">
                            <div className="rounded-lg bg-gray-50 p-4 text-center">
                                <div className="text-sm font-medium text-gray-500">Project Total</div>
                                <div className="text-2xl font-bold text-gray-900">{projectTotal}</div>
                            </div>
                            <div className="rounded-lg bg-blue-50 p-4 text-center">
                                <div className="text-sm font-medium text-blue-600">Assigned</div>
                                <div className="text-2xl font-bold text-blue-700">{currentTotal}</div>
                            </div>
                            <div className={`rounded-lg p-4 text-center ${remaining === 0 ? 'bg-green-50' : 'bg-amber-50'}`}>
                                <div className={`text-sm font-medium ${remaining === 0 ? 'text-green-600' : 'text-amber-600'}`}>
                                    {remaining === 0 ? 'Balanced' : (remaining > 0 ? 'Exceeding' : 'Remaining')}
                                </div>
                                <div className={`text-2xl font-bold ${remaining === 0 ? 'text-green-700' : 'text-amber-700'}`}>
                                    {remaining}
                                </div>
                            </div>
                        </div>

                        <div className="text-sm text-gray-500">
                            Adjust block sizes to match the project total.
                        </div>

                        {/* List */}
                        <div className="max-h-60 overflow-y-auto rounded-md border border-gray-200">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Block Name</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">Units</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 bg-white">
                                    {existingBlocks.map(block => (
                                        <tr key={block.id}>
                                            <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                                                {block.name}
                                            </td>
                                            <td className="whitespace-nowrap px-6 py-4 text-right text-sm text-gray-500">
                                                <input
                                                    type="number"
                                                    className="w-24 rounded border border-gray-300 px-2 py-1 text-right focus:border-indigo-500 focus:outline-none"
                                                    value={blockCounts[block.id] !== undefined ? blockCounts[block.id] : block.number_of_plots}
                                                    onChange={(e) => handleBlockCountChange(block.id, e.target.value)}
                                                    min="0"
                                                />
                                            </td>
                                            <td className="whitespace-nowrap px-6 py-4 text-right text-sm text-gray-500">
                                                <span className="text-xs text-gray-400">Existing</span>
                                            </td>
                                        </tr>
                                    ))}
                                    {newBlocks.map((block, index) => (
                                        <tr key={`new-${index}`}>
                                            <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-blue-600">
                                                {block.name} (New)
                                            </td>
                                            <td className="whitespace-nowrap px-6 py-4 text-right text-sm text-gray-500">
                                                <input
                                                    type="number"
                                                    className="w-24 rounded border border-gray-300 px-2 py-1 text-right focus:border-indigo-500 focus:outline-none"
                                                    value={block.number_of_plots}
                                                    onChange={(e) => handleNewBlockCountChange(index, e.target.value)}
                                                    min="0"
                                                />
                                            </td>
                                            <td className="whitespace-nowrap px-6 py-4 text-right text-sm text-gray-500">
                                                <button
                                                    onClick={() => handleRemoveNewBlock(index)}
                                                    className="text-red-500 hover:text-red-700"
                                                >
                                                    Remove
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Add Block */}
                        {!showAddBlock ? (
                            <div className="flex justify-between">
                                <button
                                    onClick={() => setShowAddBlock(true)}
                                    className="flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-500"
                                >
                                    <svg className="mr-1 h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                                    </svg>
                                    Add New Block
                                </button>
                                {remaining > 0 && (
                                    <button
                                        onClick={autoFillRemaining}
                                        className="text-sm font-medium text-green-600 hover:text-green-500"
                                    >
                                        + Create "Remaining" Block ({remaining})
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="rounded-md bg-gray-50 p-4">
                                <div className="mb-4 text-sm font-medium text-gray-900">Add New Section</div>
                                <div className="flex items-end gap-4">
                                    <div className="flex-1">
                                        <label className="mb-1 block text-xs text-gray-500">Name</label>
                                        <input
                                            type="text"
                                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                                            placeholder="e.g. Phase 2"
                                            value={newBlockName}
                                            onChange={(e) => setNewBlockName(e.target.value)}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-500">Units</label>
                                        <input
                                            type="number"
                                            className="w-24 rounded border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                                            value={newBlockCount}
                                            onChange={(e) => setNewBlockCount(parseInt(e.target.value) || '')}
                                            placeholder={remaining > 0 ? remaining.toString() : "0"}
                                        />
                                    </div>
                                    <button
                                        onClick={handleAddNewBlock}
                                        disabled={!newBlockName.trim()}
                                        className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                                    >
                                        Add
                                    </button>
                                    <button
                                        onClick={() => setShowAddBlock(false)}
                                        className="rounded px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="mt-8 flex justify-end gap-3">
                        <button
                            onClick={onClose}
                            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleConfirm}
                            disabled={remaining !== 0}
                            className="rounded-md border border-transparent bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-300"
                        >
                            Apply Changes
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
