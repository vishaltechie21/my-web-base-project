import { useEffect } from 'react'
import { createPortal } from 'react-dom'

interface PlotHandlingModalProps {
  isOpen: boolean
  existingPlotsCount: number
  onSelectOption: (option: 'keep' | 'reassign' | 'clear') => void
  onCancel: () => void
}

export default function PlotHandlingModal({
  isOpen,
  existingPlotsCount,
  onSelectOption,
  onCancel
}: PlotHandlingModalProps) {
  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel()
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      // Prevent body scroll when dialog is open
      document.body.style.overflow = 'hidden'
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onCancel])

  if (!isOpen) return null

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onCancel}
        aria-hidden="true"
      />

      {/* Dialog */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full transform transition-all">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-warning-light rounded-full flex items-center justify-center">
              <i className="fas fa-exclamation-triangle text-warning text-lg" aria-hidden></i>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-neutral-900">
                Existing Plots Detected
              </h3>
              <p className="text-sm text-neutral-600 mt-1">
                This project has {existingPlotsCount} existing {existingPlotsCount === 1 ? 'plot' : 'plots'}
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="px-6 py-4">
          <p className="text-sm text-neutral-700 mb-4">
            You're about to add blocks/sections to this project. How would you like to handle the existing plots?
          </p>

          <div className="space-y-3">
            {/* Option A: Keep Unassigned */}
            <button
              onClick={() => onSelectOption('keep')}
              className="w-full text-left p-4 border-2 border-neutral-200 rounded-lg hover:border-primary hover:bg-primary/5 transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 bg-info-light rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 group-hover:bg-info">
                  <i className="fas fa-info-circle text-info text-sm"></i>
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-neutral-900 mb-1">Keep Existing Plots Unassigned</h4>
                  <p className="text-xs text-neutral-600">
                    Plots will remain unassigned and shown separately. You can organize them into blocks later if needed.
                  </p>
                </div>
              </div>
            </button>

            {/* Option B: Reassign to Blocks */}
            <button
              onClick={() => onSelectOption('reassign')}
              className="w-full text-left p-4 border-2 border-neutral-200 rounded-lg hover:border-primary hover:bg-primary/5 transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 bg-primary-light rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 group-hover:bg-primary">
                  <i className="fas fa-exchange-alt text-primary text-sm"></i>
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-neutral-900 mb-1">Reassign to Blocks</h4>
                  <p className="text-xs text-neutral-600">
                    You'll be guided through a wizard to assign existing plots to the new blocks you create.
                  </p>
                </div>
              </div>
            </button>

            {/* Option C: Clear and Start Fresh */}
            <button
              onClick={() => onSelectOption('clear')}
              className="w-full text-left p-4 border-2 border-error/30 rounded-lg hover:border-error hover:bg-error/5 transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 bg-error-light rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 group-hover:bg-error">
                  <i className="fas fa-trash-alt text-error text-sm"></i>
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-neutral-900 mb-1">
                    Clear and Start Fresh
                    <span className="ml-2 text-xs font-normal text-error">⚠️ Destructive</span>
                  </h4>
                  <p className="text-xs text-neutral-600">
                    This will permanently delete all {existingPlotsCount} existing plots. This action cannot be undone!
                  </p>
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="px-6 py-4 bg-neutral-50 rounded-b-lg flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 transition-colors duration-200 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )

  // Render modal using portal to document body
  return createPortal(modalContent, document.body)
}

