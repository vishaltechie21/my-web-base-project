import { useState, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useProfile } from '../hooks/useProfile'
import { ProjectService } from '../services/projectService'
import type { Plot, CreatePlotData, UpdatePlotData, PlotStatus } from '../types/project'
import { NumberInput } from './NumberInput'
import Swal from 'sweetalert2'

interface PlotDetailsModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: () => void
  projectId: string
  plot: Plot | null
  gridRow: number
  gridCol: number
  blockId?: string
}

const PLOT_STATUSES: Array<{ value: PlotStatus; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'hold', label: 'Hold' },
  { value: 'strong_hold', label: 'Strong Hold' },
  { value: 'sold', label: 'Sold' }
]

const UNIT_SIZE_UNITS = ['sq ft', 'sq yd', 'sq m', 'gaj'] as const
type UnitSizeUnit = (typeof UNIT_SIZE_UNITS)[number]

export default function PlotDetailsModal({
  isOpen,
  onClose,
  onSave,
  projectId,
  plot,
  gridRow,
  gridCol,
  blockId
}: PlotDetailsModalProps) {
  const { data: profile } = useProfile()
  const [formData, setFormData] = useState<{
    plot_number: string
    status: PlotStatus
    sold_to: string
    sold_by: string
    price: string
  }>({
    plot_number: '',
    status: 'available',
    sold_to: '',
    sold_by: '',
    price: ''
  })
  const [plotSizeValue, setPlotSizeValue] = useState('')
  const [plotSizeUnit, setPlotSizeUnit] = useState<UnitSizeUnit>('sq ft')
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
        price: plot.price ? String(plot.price) : ''
      })
      if (plot.plot_size) {
        const sizeMatch = plot.plot_size.match(/^([\d.]+)/)
        const numericPart = sizeMatch ? sizeMatch[1] : ''
        const unitPart = plot.plot_size.replace(numericPart, '').trim()
        setPlotSizeValue(numericPart)
        setPlotSizeUnit(
          UNIT_SIZE_UNITS.includes(unitPart as UnitSizeUnit) ? (unitPart as UnitSizeUnit) : 'sq ft'
        )
      } else {
        setPlotSizeValue('')
        setPlotSizeUnit('sq ft')
      }
    } else {
      // Reset form for new plot
      setFormData({
        plot_number: '',
        status: 'available',
        sold_to: '',
        sold_by: '',
        price: ''
      })
      setPlotSizeValue('')
      setPlotSizeUnit('sq ft')
    }
    setErrors({})
  }, [plot, isOpen])

  const updateField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }))
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<string, string>> = {}

    const unitNumber = formData.plot_number.trim()

    if (!unitNumber) {
      newErrors.plot_number = 'Unit number is required'
    } else {
      const invalidPattern = /[^a-zA-Z0-9\s\-]/ // allow alphanumeric, spaces, hyphen
      if (invalidPattern.test(unitNumber)) {
        newErrors.plot_number = 'Unit number can only contain letters, numbers, spaces, and hyphen (-)'
      }

      if (/[\s\-]{2,}/.test(unitNumber)) {
        newErrors.plot_number = 'Unit number cannot contain repeated separators'
      }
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

  const handleClose = useCallback(() => {
    if (submitting) {
      void Swal.fire({
        title: 'Please wait',
        text: 'We are still saving the unit. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    // Check if form has changes
    const currentPlotSize = plotSizeValue.trim()
      ? `${plotSizeValue.trim()} ${plotSizeUnit}`
      : ''

    const hasChanges = plot
      ? formData.plot_number !== (plot.plot_number || '') ||
        formData.status !== plot.status ||
        formData.sold_to !== (plot.sold_to || '') ||
        formData.sold_by !== (plot.sold_by || '') ||
        currentPlotSize !== (plot.plot_size || '') ||
        formData.price !== (plot.price ? String(plot.price) : '')
      : formData.plot_number.trim() !== '' ||
        formData.status !== 'available' ||
        formData.sold_to.trim() !== '' ||
        formData.sold_by.trim() !== '' ||
        plotSizeValue.trim() !== '' ||
        formData.price.trim() !== ''

    if (!hasChanges) {
      onClose()
      return
    }

    void Swal.fire({
      title: 'Unsaved Changes',
      text: 'You have unsaved changes. Do you want to save or discard them before leaving?',
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Save Changes',
      denyButtonText: 'Discard Changes',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#6366f1',
      denyButtonColor: '#ef4444',
      allowOutsideClick: false,
      allowEscapeKey: false,
      reverseButtons: true,
      focusCancel: true,
      didOpen: () => {
        const container = document.querySelector('.swal2-container') as HTMLElement | null
        if (container) {
          container.style.zIndex = '10000'
        }
      }
    }).then(async (result) => {
      if (result.isConfirmed) {
        // Save changes
        const formElement = document.querySelector('form') as HTMLFormElement | null
        if (formElement) {
          formElement.requestSubmit()
        }
      } else if (result.isDenied) {
        // Discard changes
        onClose()
      }
      // If cancelled, do nothing - stay in modal
    })
  }, [submitting, plot, formData, onClose, plotSizeValue, plotSizeUnit])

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
  }, [isOpen, handleClose])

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm() || !profile) {
      return
    }

    setSubmitting(true)

    try {
      const priceValue = formData.price.trim() ? Number(formData.price) : undefined
      const plotSizeString = plotSizeValue.trim()
        ? `${plotSizeValue.trim()} ${plotSizeUnit}`
        : undefined

      if (plot) {
        // Update existing plot
        const updateData: UpdatePlotData = {
          plot_number: formData.plot_number.trim(),
          status: formData.status,
          sold_to: formData.status === 'sold' ? formData.sold_to.trim() : undefined,
          sold_by: formData.status === 'sold' ? formData.sold_by.trim() : undefined,
          plot_size: plotSizeString,
          price: priceValue || undefined
        }

        await ProjectService.updatePlot(plot.id, updateData, profile)
        void Swal.fire({
          title: 'Success!',
        text: 'Unit details updated successfully.',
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
          block_id: blockId || undefined,
          sold_to: formData.status === 'sold' ? formData.sold_to.trim() : undefined,
          sold_by: formData.status === 'sold' ? formData.sold_by.trim() : undefined,
          plot_size: plotSizeString,
          price: priceValue
        }

        await ProjectService.createPlot(projectId, createData, profile)
        void Swal.fire({
          title: 'Success!',
        text: 'Unit created successfully.',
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
      title: 'Delete Unit?',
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
        text: 'Unit deleted successfully.',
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

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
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
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full transform transition-all">
        {/* Header */}
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">
                {plot ? 'Edit Unit' : 'Add Unit'}
              </h2>
              <p className="text-success-light text-sm mt-1">
                Grid Position: Row {gridRow + 1}, Col {gridCol + 1}
              </p>
            </div>
            <button
              onClick={handleClose}
              disabled={submitting}
              className="text-white hover:text-neutral-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[80vh]">
          <div className="p-6 space-y-4 overflow-y-auto">
            {/* Unit Number */}
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Number <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={formData.plot_number}
                onChange={(e) => updateField('plot_number', e.target.value)}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                  errors.plot_number
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
                }`}
                placeholder="e.g., Unit No. 1, A-101"
                required
                disabled={submitting}
              />
              {errors.plot_number && (
                <p className="text-error text-xs mt-1">{errors.plot_number}</p>
              )}
            </div>

            {/* Unit Status */}
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Status <span className="text-error">*</span>
              </label>
              <select
                value={formData.status}
                onChange={(e) => updateField('status', e.target.value as PlotStatus)}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                  errors.status
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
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
                      : 'border-neutral-300 focus:ring-success'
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
                      : 'border-neutral-300 focus:ring-success'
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

            {/* Unit Size */}
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Size
              </label>
              <div className="flex items-center gap-3">
                <NumberInput
                  value={plotSizeValue}
                  onChange={(e) => {
                    const sanitized = e.target.value.replace(/[^0-9.]/g, '')
                    setPlotSizeValue(sanitized)
                  }}
                  className="flex-1 px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
                  placeholder="e.g., 1200"
                  min="0"
                  step="0.01"
                  disabled={submitting}
                />
                <select
                  value={plotSizeUnit}
                  onChange={(e) => setPlotSizeUnit(e.target.value as UnitSizeUnit)}
                  className="px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success bg-white text-sm font-medium"
                  disabled={submitting}
                >
                  {UNIT_SIZE_UNITS.map(unit => (
                    <option key={unit} value={unit}>
                      {unit.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Enter numeric value and select measurement unit.
              </p>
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
                <NumberInput
                  value={formData.price}
                  onChange={(e) => updateField('price', e.target.value)}
                  className={`w-full pl-8 pr-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                    errors.price
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-success'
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
          <div className="flex items-center justify-between space-x-3 px-6 py-4 border-t border-neutral-200">
            <div>
              {plot && plot.status !== 'sold' && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={submitting}
                  className="px-4 py-2 text-error hover:text-error-dark transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                >
                  <i className="fas fa-trash mr-2"></i>
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-600 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Saving...
                  </>
                ) : (
                  <>
                    <i className="fas fa-save mr-2"></i>
                {plot ? 'Update Unit' : 'Create Unit'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )

  // Render modal using portal to document body
  return createPortal(modalContent, document.body)
}

