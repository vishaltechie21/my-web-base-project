import { useState, useEffect } from 'react'
import { useProfile } from '../hooks/useProfile'
import { ProjectService } from '../services/projectService'
import type { Plot, CreatePlotData, UpdatePlotData, PlotStatus } from '../types/project'
import Swal from 'sweetalert2'

interface PlotDetailsModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: () => void
  projectId: string
  plot: Plot | null
  gridRow: number
  gridCol: number
}

const PLOT_STATUSES: Array<{ value: PlotStatus; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'hold', label: 'Hold' },
  { value: 'strong_hold', label: 'Strong Hold' },
  { value: 'sold', label: 'Sold' }
]

export default function PlotDetailsModal({
  isOpen,
  onClose,
  onSave,
  projectId,
  plot,
  gridRow,
  gridCol
}: PlotDetailsModalProps) {
  const { data: profile } = useProfile()
  const [formData, setFormData] = useState<{
    plot_number: string
    status: PlotStatus
    sold_to: string
    sold_by: string
    plot_size: string
    price: string
  }>({
    plot_number: '',
    status: 'available',
    sold_to: '',
    sold_by: '',
    plot_size: '',
    price: ''
  })
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [submitting, setSubmitting] = useState(false)

  // Initialize form data when plot changes
  useEffect(() => {
    if (plot) {
      setFormData({
        plot_number: plot.plot_number || '',
        status: plot.status,
        sold_to: plot.sold_to || '',
        sold_by: plot.sold_by || '',
        plot_size: plot.plot_size || '',
        price: plot.price ? String(plot.price) : ''
      })
    } else {
      // Reset form for new plot
      setFormData({
        plot_number: '',
        status: 'available',
        sold_to: '',
        sold_by: '',
        plot_size: '',
        price: ''
      })
    }
    setErrors({})
  }, [plot, isOpen])

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen])

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  const updateField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }))
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<string, string>> = {}

    if (!formData.plot_number.trim()) {
      newErrors.plot_number = 'Plot number is required'
    }

    if (formData.status === 'sold') {
      if (!formData.sold_to.trim()) {
        newErrors.sold_to = 'Sold To is required when status is Sold'
      }
      if (!formData.sold_by.trim()) {
        newErrors.sold_by = 'Sold By is required when status is Sold'
      }
    }

    // Validate price if provided
    if (formData.price && isNaN(Number(formData.price))) {
      newErrors.price = 'Price must be a valid number'
    } else if (formData.price && Number(formData.price) < 0) {
      newErrors.price = 'Price cannot be negative'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleClose = () => {
    if (submitting) {
      void Swal.fire({
        title: 'Please wait',
        text: 'We are still saving the plot. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    // Check if form has changes
    const hasChanges = plot
      ? formData.plot_number !== (plot.plot_number || '') ||
        formData.status !== plot.status ||
        formData.sold_to !== (plot.sold_to || '') ||
        formData.sold_by !== (plot.sold_by || '') ||
        formData.plot_size !== (plot.plot_size || '') ||
        formData.price !== (plot.price ? String(plot.price) : '')
      : formData.plot_number.trim() !== '' ||
        formData.status !== 'available' ||
        formData.sold_to.trim() !== '' ||
        formData.sold_by.trim() !== '' ||
        formData.plot_size.trim() !== '' ||
        formData.price.trim() !== ''

    if (!hasChanges) {
      onClose()
      return
    }

    void Swal.fire({
      title: 'Discard changes?',
      text: 'Entered details will be lost if you close without saving.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Discard',
      cancelButtonText: 'Continue Editing',
      reverseButtons: true,
      focusCancel: true
    }).then((result) => {
      if (result.isConfirmed) {
        onClose()
      }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm() || !profile) {
      return
    }

    setSubmitting(true)

    try {
      const priceValue = formData.price.trim() ? Number(formData.price) : null

      if (plot) {
        // Update existing plot
        const updateData: UpdatePlotData = {
          plot_number: formData.plot_number.trim(),
          status: formData.status,
          sold_to: formData.status === 'sold' ? formData.sold_to.trim() : null,
          sold_by: formData.status === 'sold' ? formData.sold_by.trim() : null,
          plot_size: formData.plot_size.trim() || null,
          price: priceValue
        }

        await ProjectService.updatePlot(plot.id, updateData, profile)
        void Swal.fire({
          title: 'Success!',
          text: 'Plot details updated successfully.',
          icon: 'success',
          confirmButtonText: 'OK'
        })
      } else {
        // Create new plot
        const createData: CreatePlotData = {
          plot_number: formData.plot_number.trim(),
          grid_row: gridRow,
          grid_col: gridCol,
          status: formData.status,
          sold_to: formData.status === 'sold' ? formData.sold_to.trim() : null,
          sold_by: formData.status === 'sold' ? formData.sold_by.trim() : null,
          plot_size: formData.plot_size.trim() || null,
          price: priceValue
        }

        await ProjectService.createPlot(projectId, createData, profile)
        void Swal.fire({
          title: 'Success!',
          text: 'Plot created successfully.',
          icon: 'success',
          confirmButtonText: 'OK'
        })
      }

      onSave()
      onClose()
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save plot'
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!plot || !profile) return

    const result = await Swal.fire({
      title: 'Delete Plot?',
      text: `Are you sure you want to delete plot "${plot.plot_number}"? This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      setSubmitting(true)
      await ProjectService.deletePlot(plot.id, profile)
      void Swal.fire({
        title: 'Success!',
        text: 'Plot deleted successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })
      onSave()
      onClose()
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete plot'
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  const isSold = formData.status === 'sold'

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity cursor-pointer"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-background-secondary rounded-lg shadow-2xl w-full max-w-md mx-4 max-h-[90vh] overflow-hidden transform transition-all">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <div>
            <h2 className="text-2xl font-semibold text-neutral-800">
              {plot ? 'Edit Plot' : 'Add Plot'}
            </h2>
            <p className="text-sm text-neutral-500 mt-1">
              Grid Position: Row {gridRow + 1}, Col {gridCol + 1}
            </p>
          </div>
          <button
            onClick={handleClose}
            disabled={submitting}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[calc(90vh-120px)]">
          <div className="p-6 space-y-4 overflow-y-auto">
            {/* Plot Number */}
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Plot Number <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={formData.plot_number}
                onChange={(e) => updateField('plot_number', e.target.value)}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                  errors.plot_number
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-primary'
                }`}
                placeholder="e.g., Plot No. 1, A-101"
                required
                disabled={submitting}
              />
              {errors.plot_number && (
                <p className="text-error text-xs mt-1">{errors.plot_number}</p>
              )}
            </div>

            {/* Plot Status */}
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Plot Status <span className="text-error">*</span>
              </label>
              <select
                value={formData.status}
                onChange={(e) => updateField('status', e.target.value as PlotStatus)}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                  errors.status
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-primary'
                }`}
                required
                disabled={submitting}
              >
                {PLOT_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
              {errors.status && (
                <p className="text-error text-xs mt-1">{errors.status}</p>
              )}
            </div>

            {/* Sold To - Conditional */}
            {isSold && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Sold To <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  value={formData.sold_to}
                  onChange={(e) => updateField('sold_to', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                    errors.sold_to
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-primary'
                  }`}
                  placeholder="Buyer name"
                  required={isSold}
                  disabled={submitting}
                />
                {errors.sold_to && (
                  <p className="text-error text-xs mt-1">{errors.sold_to}</p>
                )}
              </div>
            )}

            {/* Sold By - Conditional */}
            {isSold && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Sold By <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  value={formData.sold_by}
                  onChange={(e) => updateField('sold_by', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                    errors.sold_by
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-primary'
                  }`}
                  placeholder="Agent/Salesperson name"
                  required={isSold}
                  disabled={submitting}
                />
                {errors.sold_by && (
                  <p className="text-error text-xs mt-1">{errors.sold_by}</p>
                )}
              </div>
            )}

            {/* Plot Size */}
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Plot Size
              </label>
              <input
                type="text"
                value={formData.plot_size}
                onChange={(e) => updateField('plot_size', e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="e.g., 1200 sq ft, 100 sq m"
                disabled={submitting}
              />
            </div>

            {/* Price */}
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Price
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-600 font-medium">
                  ₹
                </span>
                <input
                  type="number"
                  value={formData.price}
                  onChange={(e) => updateField('price', e.target.value)}
                  className={`w-full pl-8 pr-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                    errors.price
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-primary'
                  }`}
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                  disabled={submitting}
                />
              </div>
              {errors.price && (
                <p className="text-error text-xs mt-1">{errors.price}</p>
              )}
              {formData.price && !errors.price && (
                <p className="text-neutral-500 text-xs mt-1">
                  {Number(formData.price).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                  })}
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between p-6 border-t border-neutral-200 bg-neutral-50">
            <div>
              {plot && plot.status !== 'sold' && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={submitting}
                  className="px-4 py-2 text-error hover:bg-error-light rounded-md transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <i className="fas fa-trash mr-2"></i>
                  Delete
                </button>
              )}
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-6 py-2 border border-neutral-300 text-neutral-700 hover:bg-neutral-100 rounded-md transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2 bg-primary text-white hover:bg-primary-dark rounded-md transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {submitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    Saving...
                  </>
                ) : (
                  <>
                    <i className="fas fa-save"></i>
                    Save
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

