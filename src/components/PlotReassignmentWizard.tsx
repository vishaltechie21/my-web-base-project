import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { Plot, Block } from '../types/project'
import Swal from 'sweetalert2'

interface PlotReassignmentWizardProps {
  isOpen: boolean
  plots: Plot[]
  blocks: Block[]
  onClose: () => void
  onComplete: (reassignments: PlotReassignment[]) => Promise<void>
}

export interface PlotReassignment {
  plotId: string
  blockId: string | null
  newGridRow: number
  newGridCol: number
}

const PLOT_STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  available: {
    bg: 'bg-success',
    text: 'text-white',
    border: 'border-success'
  },
  sold: {
    bg: 'bg-error',
    text: 'text-white',
    border: 'border-error'
  },
  hold: {
    bg: 'bg-warning',
    text: 'text-white',
    border: 'border-warning'
  },
  strong_hold: {
    bg: 'bg-chart-purple',
    text: 'text-white',
    border: 'border-chart-purple'
  }
}

const STATUS_LABELS: Record<string, string> = {
  available: 'Available',
  sold: 'Sold',
  hold: 'Hold',
  strong_hold: 'Strong Hold'
}

type WizardStep = 1 | 2 | 3 | 4

export default function PlotReassignmentWizard({
  isOpen,
  plots,
  blocks,
  onClose,
  onComplete
}: PlotReassignmentWizardProps) {
  const [currentStep, setCurrentStep] = useState<WizardStep>(1)
  const [selectedPlotIds, setSelectedPlotIds] = useState<Set<string>>(new Set())
  const [reassignments, setReassignments] = useState<Map<string, PlotReassignment>>(new Map())
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [bulkBlockId, setBulkBlockId] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Filter plots by status
  const filteredPlots = useMemo(() => {
    if (statusFilter === 'all') {
      return plots.filter(p => !p.block_id) // Only unassigned plots
    }
    return plots.filter(p => !p.block_id && p.status === statusFilter)
  }, [plots, statusFilter])

  // Reset wizard when opened
  useEffect(() => {
    if (isOpen) {
      setCurrentStep(1)
      setSelectedPlotIds(new Set())
      setReassignments(new Map())
      setStatusFilter('all')
      setBulkBlockId('')
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }

    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleCancel()
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen])

  const handleCancel = () => {
    if (currentStep === 1) {
      onClose()
    } else {
      setCurrentStep(prev => (prev - 1) as WizardStep)
    }
  }

  const handlePlotToggle = (plotId: string) => {
    setSelectedPlotIds(prev => {
      const newSet = new Set(prev)
      if (newSet.has(plotId)) {
        newSet.delete(plotId)
        // Remove reassignment if plot is deselected
        setReassignments(prevReassignments => {
          const newReassignments = new Map(prevReassignments)
          newReassignments.delete(plotId)
          return newReassignments
        })
      } else {
        newSet.add(plotId)
      }
      return newSet
    })
  }

  const handleSelectAll = () => {
    if (selectedPlotIds.size === filteredPlots.length) {
      setSelectedPlotIds(new Set())
      setReassignments(new Map())
    } else {
      setSelectedPlotIds(new Set(filteredPlots.map(p => p.id)))
    }
  }

  const handleBulkAssign = () => {
    if (!bulkBlockId) {
      return
    }

    const block = blocks.find(b => b.id === bulkBlockId)
    if (!block) {
      return
    }

    // Check if selected plots exceed block capacity
    if (selectedPlotIds.size > block.number_of_plots) {
      void Swal.fire({
        title: 'Capacity Exceeded',
        text: `Cannot assign ${selectedPlotIds.size} plots to block "${block.name}". Block capacity is ${block.number_of_plots} plots.`,
        icon: 'warning',
        confirmButtonText: 'OK'
      })
      return
    }

    // Assign all selected plots to the selected block
    const newReassignments = new Map(reassignments)
    let gridIndex = 0

    selectedPlotIds.forEach(plotId => {
      const plot = plots.find(p => p.id === plotId)
      if (!plot) return

      // Stop if we've exceeded block capacity
      if (gridIndex >= block.number_of_plots) {
        return
      }

      const row = Math.floor(gridIndex / block.grid_cols)
      const col = gridIndex % block.grid_cols

      // Check if grid position is within block bounds
      if (row < block.grid_rows && col < block.grid_cols && gridIndex < block.number_of_plots) {
        newReassignments.set(plotId, {
          plotId,
          blockId: bulkBlockId,
          newGridRow: row,
          newGridCol: col
        })
        gridIndex++
      }
    })

    setReassignments(newReassignments)
    setCurrentStep(3) // Go to preview step
  }

  const handleIndividualBlockChange = (plotId: string, blockId: string) => {
    const block = blocks.find(b => b.id === blockId)
    if (!block) return

    // Find next available grid position in this block
    const existingAssignments = Array.from(reassignments.values())
      .filter(r => r.blockId === blockId)
      .map(r => ({ row: r.newGridRow, col: r.newGridCol }))

    let gridIndex = 0
    let found = false

    while (!found && gridIndex < block.number_of_plots) {
      const row = Math.floor(gridIndex / block.grid_cols)
      const col = gridIndex % block.grid_cols

      const isOccupied = existingAssignments.some(pos => pos.row === row && pos.col === col)
      if (!isOccupied && row < block.grid_rows && col < block.grid_cols) {
        setReassignments(prev => {
          const newReassignments = new Map(prev)
          newReassignments.set(plotId, {
            plotId,
            blockId,
            newGridRow: row,
            newGridCol: col
          })
          return newReassignments
        })
        found = true
      }
      gridIndex++
    }
  }

  const handleRemoveReassignment = (plotId: string) => {
    setReassignments(prev => {
      const newReassignments = new Map(prev)
      newReassignments.delete(plotId)
      return newReassignments
    })
  }

  const handleNext = () => {
    if (currentStep === 1) {
      if (selectedPlotIds.size === 0) {
        return // Can't proceed without selecting plots
      }
      setCurrentStep(2)
    } else if (currentStep === 2) {
      if (reassignments.size === 0) {
        return // Can't proceed without assignments
      }
      setCurrentStep(3)
    } else if (currentStep === 3) {
      setCurrentStep(4)
    }
  }

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => (prev - 1) as WizardStep)
    }
  }

  const handleConfirm = async () => {
    setIsSubmitting(true)
    try {
      await onComplete(Array.from(reassignments.values()))
      onClose()
    } catch (error) {
      console.error('Error completing reassignment:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  const stepIndicator = (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4].map((step) => {
            const isActive = step === currentStep
            const isCompleted = step < currentStep
            return (
              <div key={step} className="flex items-center">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-primary text-white shadow-lg'
                      : isCompleted
                        ? 'bg-success text-white'
                        : 'bg-neutral-100 text-neutral-500'
                  }`}
                >
                  <i className={`fas ${isCompleted ? 'fa-check' : `fa-${step === 1 ? 'list' : step === 2 ? 'exchange-alt' : step === 3 ? 'eye' : 'check-circle'}`} text-sm`}></i>
                </div>
                {step < 4 && (
                  <div className={`h-px w-8 ${isCompleted ? 'bg-success' : 'bg-neutral-200'}`}></div>
                )}
              </div>
            )
          })}
        </div>
        <div className="text-sm text-neutral-500">
          Step {currentStep} of 4
        </div>
      </div>
      <div className="flex items-center gap-2 mt-2">
        <span className={`text-sm font-medium ${currentStep === 1 ? 'text-primary' : 'text-neutral-500'}`}>
          Select Plots
        </span>
        <i className="fas fa-chevron-right text-xs text-neutral-400"></i>
        <span className={`text-sm font-medium ${currentStep === 2 ? 'text-primary' : currentStep > 2 ? 'text-success' : 'text-neutral-500'}`}>
          Assign Blocks
        </span>
        <i className="fas fa-chevron-right text-xs text-neutral-400"></i>
        <span className={`text-sm font-medium ${currentStep === 3 ? 'text-primary' : currentStep > 3 ? 'text-success' : 'text-neutral-500'}`}>
          Preview
        </span>
        <i className="fas fa-chevron-right text-xs text-neutral-400"></i>
        <span className={`text-sm font-medium ${currentStep === 4 ? 'text-primary' : 'text-neutral-500'}`}>
          Confirm
        </span>
      </div>
    </div>
  )

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={currentStep === 1 ? handleCancel : undefined}
        aria-hidden="true"
      />

      {/* Dialog */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col transform transition-all">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary-light rounded-full flex items-center justify-center">
                <i className="fas fa-exchange-alt text-primary text-lg" aria-hidden></i>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-neutral-900">
                  Reassign Plots to Blocks
                </h3>
                <p className="text-sm text-neutral-600 mt-1">
                  {plots.length} unassigned {plots.length === 1 ? 'plot' : 'plots'} found
                </p>
              </div>
            </div>
            <button
              onClick={handleCancel}
              className="p-2 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Close"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="px-6 py-4 border-b border-neutral-200 flex-shrink-0">
          {stepIndicator}
        </div>

        {/* Content */}
        <div className="px-6 py-4 flex-1 overflow-y-auto">
          {/* Step 1: Select Plots */}
          {currentStep === 1 && (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h4 className="text-base font-semibold text-neutral-900">
                  Select Plots to Reassign
                </h4>
                <div className="flex items-center gap-3">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-1.5 text-sm border border-neutral-300 rounded-lg bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  >
                    <option value="all">All Statuses</option>
                    <option value="available">Available</option>
                    <option value="hold">Hold</option>
                    <option value="strong_hold">Strong Hold</option>
                    <option value="sold">Sold</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10 rounded-lg transition-colors cursor-pointer"
                  >
                    {selectedPlotIds.size === filteredPlots.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
              </div>

              {filteredPlots.length === 0 ? (
                <div className="text-center py-8 text-neutral-500">
                  <i className="fas fa-inbox text-3xl mb-2"></i>
                  <p>No unassigned plots found</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto">
                  {filteredPlots.map((plot) => {
                    const isSelected = selectedPlotIds.has(plot.id)
                    const statusColors = PLOT_STATUS_COLORS[plot.status] || {
                      bg: 'bg-neutral-100',
                      text: 'text-neutral-700',
                      border: 'border-neutral-300'
                    }

                    return (
                      <button
                        key={plot.id}
                        type="button"
                        onClick={() => handlePlotToggle(plot.id)}
                        className={`text-left p-3 border-2 rounded-lg transition-all cursor-pointer ${
                          isSelected
                            ? 'border-primary bg-primary/5'
                            : 'border-neutral-200 hover:border-neutral-300'
                        }`}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1">
                            <div className="font-semibold text-neutral-900 mb-1">
                              {plot.plot_number}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  statusColors.bg
                                } ${statusColors.text}`}
                              >
                                {STATUS_LABELS[plot.status] || plot.status}
                              </span>
                              {plot.plot_size && (
                                <span className="text-xs text-neutral-600">{plot.plot_size}</span>
                              )}
                            </div>
                          </div>
                          <div
                            className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                              isSelected
                                ? 'bg-primary border-primary'
                                : 'border-neutral-300 bg-white'
                            }`}
                          >
                            {isSelected && <i className="fas fa-check text-white text-xs"></i>}
                          </div>
                        </div>
                        {plot.unit_location && (
                          <p className="text-xs text-neutral-600 mt-1">{plot.unit_location}</p>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}

              {selectedPlotIds.size > 0 && (
                <div className="mt-4 p-3 bg-primary/10 border border-primary/20 rounded-lg">
                  <p className="text-sm text-primary font-medium">
                    <i className="fas fa-info-circle mr-2"></i>
                    {selectedPlotIds.size} {selectedPlotIds.size === 1 ? 'plot' : 'plots'} selected
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Assign Blocks */}
          {currentStep === 2 && (
            <div>
              <h4 className="text-base font-semibold text-neutral-900 mb-4">
                Assign Blocks to Selected Plots
              </h4>

              {blocks.length === 0 && (
                <div className="mb-4 p-4 bg-warning-light border border-warning rounded-lg">
                  <div className="flex items-start gap-3">
                    <i className="fas fa-exclamation-triangle text-warning text-lg mt-0.5"></i>
                    <div>
                      <p className="text-sm font-medium text-neutral-900 mb-1">
                        No Blocks Available
                      </p>
                      <p className="text-xs text-neutral-700">
                        Please create blocks first before reassigning plots.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Bulk Assignment */}
              <div className="mb-6 p-4 bg-neutral-50 border border-neutral-200 rounded-lg">
                <h5 className="text-sm font-semibold text-neutral-900 mb-3">
                  <i className="fas fa-layer-group mr-2 text-primary"></i>
                  Bulk Assignment
                </h5>
                <div className="flex items-center gap-3">
                  <select
                    value={bulkBlockId}
                    onChange={(e) => setBulkBlockId(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  >
                    <option value="">Select a block...</option>
                    {blocks.map((block) => (
                      <option key={block.id} value={block.id}>
                        {block.name} ({block.number_of_plots} units, {block.grid_rows}×{block.grid_cols} grid)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleBulkAssign}
                    disabled={!bulkBlockId || selectedPlotIds.size === 0}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <i className="fas fa-check mr-2"></i>
                    Assign All Selected
                  </button>
                </div>
                <p className="text-xs text-neutral-600 mt-2">
                  Assigns all selected plots to the chosen block automatically
                </p>
              </div>

              {/* Individual Assignment */}
              <div>
                <h5 className="text-sm font-semibold text-neutral-900 mb-3">
                  <i className="fas fa-edit mr-2 text-primary"></i>
                  Individual Assignment
                </h5>
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {Array.from(selectedPlotIds).map((plotId) => {
                    const plot = plots.find(p => p.id === plotId)
                    if (!plot) return null

                    const currentReassignment = reassignments.get(plotId)

                    return (
                      <div
                        key={plotId}
                        className="p-3 border border-neutral-200 rounded-lg bg-white"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="font-medium text-neutral-900 mb-1">
                              {plot.plot_number}
                            </div>
                            <div className="text-xs text-neutral-600">
                              Current: Unassigned (Grid: {plot.grid_row}, {plot.grid_col})
                            </div>
                          </div>
                          <select
                            value={currentReassignment?.blockId || ''}
                            onChange={(e) => {
                              if (e.target.value) {
                                handleIndividualBlockChange(plotId, e.target.value)
                              } else {
                                handleRemoveReassignment(plotId)
                              }
                            }}
                            className="ml-4 px-3 py-1.5 text-sm border border-neutral-300 rounded-lg bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                          >
                            <option value="">Keep Unassigned</option>
                            {blocks.map((block) => (
                              <option key={block.id} value={block.id}>
                                {block.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        {currentReassignment && (
                          <div className="mt-2 text-xs text-success">
                            <i className="fas fa-check-circle mr-1"></i>
                            Will be assigned to {blocks.find(b => b.id === currentReassignment.blockId)?.name} 
                            {' '}at grid position ({currentReassignment.newGridRow}, {currentReassignment.newGridCol})
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Preview */}
          {currentStep === 3 && (
            <div>
              <h4 className="text-base font-semibold text-neutral-900 mb-4">
                Preview Changes
              </h4>

              <div className="space-y-4">
                {Array.from(reassignments.entries()).map(([plotId, reassignment]) => {
                  const plot = plots.find(p => p.id === plotId)
                  const block = blocks.find(b => b.id === reassignment.blockId)
                  if (!plot || !block) return null

                  return (
                    <div
                      key={plotId}
                      className="p-4 border border-neutral-200 rounded-lg bg-white"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="font-semibold text-neutral-900 mb-2">
                            Plot: {plot.plot_number}
                          </div>
                          <div className="space-y-1 text-sm">
                            <div className="text-neutral-600">
                              <span className="font-medium">From:</span> Unassigned (Grid: {plot.grid_row}, {plot.grid_col})
                            </div>
                            <div className="text-success">
                              <span className="font-medium">To:</span> {block.name} (Grid: {reassignment.newGridRow}, {reassignment.newGridCol})
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveReassignment(plotId)}
                          className="ml-4 p-2 text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer"
                        >
                          <i className="fas fa-times"></i>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {reassignments.size === 0 && (
                <div className="text-center py-8 text-neutral-500">
                  <i className="fas fa-exclamation-circle text-3xl mb-2"></i>
                  <p>No reassignments configured</p>
                </div>
              )}
            </div>
          )}

          {/* Step 4: Confirm */}
          {currentStep === 4 && (
            <div>
              <h4 className="text-base font-semibold text-neutral-900 mb-4">
                Confirm Reassignment
              </h4>

              <div className="p-4 bg-info-light border border-info rounded-lg mb-4">
                <div className="flex items-start gap-3">
                  <i className="fas fa-info-circle text-info text-lg mt-0.5"></i>
                  <div>
                    <p className="text-sm font-medium text-neutral-900 mb-1">
                      Ready to reassign {reassignments.size} {reassignments.size === 1 ? 'plot' : 'plots'}
                    </p>
                    <p className="text-xs text-neutral-700">
                      This will update the block assignments and grid positions for the selected plots. 
                      The changes will be saved immediately.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {Array.from(reassignments.values()).slice(0, 5).map((reassignment) => {
                  const plot = plots.find(p => p.id === reassignment.plotId)
                  const block = blocks.find(b => b.id === reassignment.blockId)
                  if (!plot || !block) return null

                  return (
                    <div key={reassignment.plotId} className="p-3 bg-neutral-50 border border-neutral-200 rounded-lg text-sm">
                      <span className="font-medium text-neutral-900">{plot.plot_number}</span>
                      {' → '}
                      <span className="text-success font-medium">{block.name}</span>
                      {' '}
                      <span className="text-neutral-600">
                        ({reassignment.newGridRow}, {reassignment.newGridCol})
                      </span>
                    </div>
                  )
                })}
                {reassignments.size > 5 && (
                  <div className="text-sm text-neutral-600 text-center py-2">
                    ... and {reassignments.size - 5} more
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-200 bg-neutral-50 rounded-b-lg flex items-center justify-between flex-shrink-0">
          <button
            onClick={handleCancel}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 transition-colors cursor-pointer"
          >
            {currentStep === 1 ? 'Cancel' : 'Back'}
          </button>
          <div className="flex gap-3">
            {currentStep < 4 && (
              <button
                onClick={handleNext}
                disabled={
                  (currentStep === 1 && selectedPlotIds.size === 0) ||
                  (currentStep === 2 && reassignments.size === 0) ||
                  (currentStep === 3 && reassignments.size === 0)
                }
                className="px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
                <i className="fas fa-arrow-right ml-2"></i>
              </button>
            )}
            {currentStep === 4 && (
              <button
                onClick={handleConfirm}
                disabled={isSubmitting || reassignments.size === 0}
                className="px-4 py-2 text-sm font-medium bg-success text-white rounded-lg hover:bg-success-dark focus:outline-none focus:ring-2 focus:ring-success focus:ring-offset-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Processing...
                  </>
                ) : (
                  <>
                    <i className="fas fa-check mr-2"></i>
                    Confirm & Reassign
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}

