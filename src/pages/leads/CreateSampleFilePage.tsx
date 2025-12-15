import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import {
  COLUMN_DEFINITIONS,
  REQUIRED_COLUMNS,
  ALL_COLUMNS,
  addSampleFileFormat,
  validateFormatName,
  type SampleFileData
} from '../../utils/sampleFileFormats'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { useProfile } from '../../hooks/useProfile'

export default function CreateSampleFilePage() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const [formatName, setFormatName] = useState('')
  const [selectedColumns, setSelectedColumns] = useState<string[]>(() => [...REQUIRED_COLUMNS])
  const [nameError, setNameError] = useState<string | null>(null)
  const [hasFormChanges, setHasFormChanges] = useState(false)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const pendingNavigationRef = useRef<{ to: string; options?: unknown } | null>(null)

  // Track form changes
  useEffect(() => {
    const hasChanges = formatName.trim().length > 0 || selectedColumns.length > REQUIRED_COLUMNS.length
    setHasFormChanges(hasChanges)
  }, [formatName, selectedColumns])

  // Validate format name on change
  useEffect(() => {
    // Clear error if empty
    if (formatName.trim().length === 0) {
      setNameError(null)
      return
    }

    // Check length first (before trimming) - show error if exceeds 30
    if (formatName.length > 30) {
      setNameError('File name must be 30 characters or fewer')
      return
    }

    // Validate format name (checks alphabet requirement and uniqueness)
    const validation = validateFormatName(formatName)
    if (!validation.isValid && validation.error) {
      setNameError(validation.error)
    } else {
      setNameError(null)
    }
  }, [formatName])

  // Handle format name input with 30 character limit - prevent any input after 30
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value
    
    // Strictly enforce 30 character limit - don't accept any character after 30
    if (value.length > 30) {
      // Prevent the input by keeping the previous value
      value = formatName
      e.target.value = value
      setNameError('File name must be 30 characters or fewer')
      return
    }
    
    setFormatName(value)
  }
  
  // Handle keydown to prevent typing after 30 characters
  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Allow backspace, delete, arrow keys, etc. even at 30 characters
    const allowedKeys = [
      'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
      'Home', 'End', 'Tab', 'Enter'
    ]
    
    // If at 30 characters and trying to type (not using allowed keys), prevent it and show error
    if (formatName.length >= 30 && !allowedKeys.includes(e.key) && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      setNameError('File name must be 30 characters or fewer')
    }
  }
  
  // Handle input event to catch any characters that might slip through
  const handleNameInput = (e: React.FormEvent<HTMLInputElement>) => {
    const input = e.currentTarget
    if (input.value.length > 30) {
      input.value = formatName // Reset to previous value
      setNameError('File name must be 30 characters or fewer')
    }
  }
  
  // Handle paste to prevent exceeding 30 characters
  const handleNamePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedText = e.clipboardData.getData('text')
    const currentValue = formatName
    const newValue = currentValue + pastedText
    
    if (newValue.length > 30) {
      e.preventDefault()
      // Don't accept any characters if it would exceed 30
      setNameError('File name must be 30 characters or fewer')
    }
  }

  // Toggle column selection
  const handleColumnToggle = (column: string) => {
    // Required columns cannot be toggled
    if (REQUIRED_COLUMNS.includes(column as typeof REQUIRED_COLUMNS[number])) {
      return
    }

    setSelectedColumns(prev => {
      if (prev.includes(column)) {
        return prev.filter(col => col !== column)
      }
      return [...prev, column]
    })
  }

  // Remove column from preview (only optional columns)
  const handleRemoveColumn = (column: string) => {
    if (REQUIRED_COLUMNS.includes(column as typeof REQUIRED_COLUMNS[number])) {
      return
    }
    setSelectedColumns(prev => prev.filter(col => col !== column))
  }

  // Handle drag start
  const handleDragStart = (index: number) => {
    setDraggedIndex(index)
  }

  // Handle drag over
  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverIndex(index)
  }

  // Handle drag leave
  const handleDragLeave = () => {
    setDragOverIndex(null)
  }

  // Handle drop to reorder columns
  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault()
    
    if (draggedIndex === null || draggedIndex === dropIndex) {
      setDraggedIndex(null)
      setDragOverIndex(null)
      return
    }

    const newColumns = [...selectedColumns]
    const draggedColumn = newColumns[draggedIndex]
    
    // Remove the dragged column from its original position
    newColumns.splice(draggedIndex, 1)
    
    // Calculate the correct insertion index
    // If dragging forward (draggedIndex < dropIndex), the dropIndex needs adjustment
    // because removing the item shifts all subsequent indices down by 1
    let insertIndex = dropIndex
    if (draggedIndex < dropIndex) {
      insertIndex = dropIndex - 1
    }
    
    // Insert it at the new position
    newColumns.splice(insertIndex, 0, draggedColumn)
    
    setSelectedColumns(newColumns)
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Handle drag end
  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Handle form submission
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault()
    }

    // Validate format name
    const validation = validateFormatName(formatName)
    if (!validation.isValid) {
      setNameError(validation.error || 'File name is required')
      return
    }

    // Ensure required columns are included
    const finalColumns = Array.from(new Set([...REQUIRED_COLUMNS, ...selectedColumns]))

    try {
      addSampleFileFormat(formatName, finalColumns)
      
      await Swal.fire({
        icon: 'success',
        title: 'Created',
        text: 'Custom sample file format created successfully',
        timer: 2000,
        showConfirmButton: false
      })

      setHasFormChanges(false)
      
      // Navigate to import leads page
      const targetPath = pendingNavigationRef.current?.to || getRoleBasedRoute('/leads/import', profile?.role)
      navigate(targetPath, pendingNavigationRef.current?.options as { replace?: boolean } | undefined)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to create sample file format'
      setNameError(errorMessage)
      
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: errorMessage
      })
    }
  }

  // Handle cancel/back
  const handleCancel = () => {
    navigate(getRoleBasedRoute('/leads/import', profile?.role))
  }

  // Use unsaved changes prompt
  useUnsavedChangesPrompt({
    active: hasFormChanges,
    message: 'You have unsaved changes. Do you want to save or discard them before leaving?',
    confirmText: 'Save Format',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      pendingNavigationRef.current = { to: typeof to === 'string' ? to : getRoleBasedRoute('/leads/import', profile?.role), options }
      await handleSubmit()
      return false
    },
    onDeny: async (to, options) => {
      setFormatName('')
      setSelectedColumns([...REQUIRED_COLUMNS])
      setNameError(null)
      setHasFormChanges(false)
      pendingNavigationRef.current = null
      
      const targetPath = typeof to === 'string' ? to : getRoleBasedRoute('/leads/import', profile?.role)
      navigate(targetPath, options)
      return false
    },
    beforeUnload: true
  })

  // Get selected headers for preview
  const selectedHeaders = selectedColumns.map(col => COLUMN_DEFINITIONS[col] || col)

  // Check if create button should be disabled
  const isCreateDisabled = !formatName.trim() || nameError !== null || selectedColumns.length === 0

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Page Header */}
      <div className="mb-8">
        <div className="flex items-center mb-2">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-file-excel text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Create Sample File Format</h1>
            <p className="text-neutral-600 text-lg">Create a custom Excel sample file format for lead imports</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <form id="sample-file-form" onSubmit={handleSubmit}>
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          {/* Format Name Section */}
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
              <i className="fas fa-tag w-5 h-5 mr-2 text-neutral-600"></i>
              Format Name
            </h2>
            <div>
              <label htmlFor="format-name" className="block text-sm font-medium text-neutral-700 mb-2">
                Enter a name for this format
              </label>
              <input
                id="format-name"
                type="text"
                value={formatName}
                onChange={handleNameChange}
                onKeyDown={handleNameKeyDown}
                onInput={handleNameInput}
                onPaste={handleNamePaste}
                placeholder="e.g., Basic Lead Import"
                className={`w-full px-4 py-2 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                  nameError ? 'border-error' : 'border-neutral-300'
                }`}
                maxLength={30}
              />
              <div className="mt-1 flex items-center justify-between">
                <div>
                  {nameError && (
                    <p className="text-sm text-error">{nameError}</p>
                  )}
                </div>
                <p className="text-sm text-neutral-500">{formatName.length}/30</p>
              </div>
            </div>
          </div>

          {/* Available Columns Section */}
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
              <i className="fas fa-list w-5 h-5 mr-2 text-neutral-600"></i>
              Available Columns
            </h2>
            <p className="text-sm text-neutral-600 mb-4">
              Click on columns to add them to your format. Required columns (First Name, Mobile) are pre-selected. You can drag and drop columns in the preview table to reorder them.
            </p>
            <div className="flex flex-wrap gap-3">
              {ALL_COLUMNS.map(column => {
                const isSelected = selectedColumns.includes(column)
                const isRequired = REQUIRED_COLUMNS.includes(column as typeof REQUIRED_COLUMNS[number])
                const header = COLUMN_DEFINITIONS[column] || column

                return (
                  <button
                    key={column}
                    type="button"
                    onClick={() => handleColumnToggle(column)}
                    disabled={isRequired}
                    className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                      isRequired
                        ? 'bg-primary text-white cursor-not-allowed'
                        : isSelected
                        ? 'bg-primary text-white hover:bg-primary-dark'
                        : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                    }`}
                  >
                    {isRequired && <i className="fas fa-lock mr-2"></i>}
                    {header}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Selected Columns Preview */}
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
              <i className="fas fa-table w-5 h-5 mr-2 text-neutral-600"></i>
              Selected Columns Preview
            </h2>
            <div className="bg-neutral-50 rounded-lg border border-neutral-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-neutral-100">
                      {selectedHeaders.map((header, index) => {
                        const column = selectedColumns[index]
                        const isRequired = REQUIRED_COLUMNS.includes(column as typeof REQUIRED_COLUMNS[number])
                        const isDragging = draggedIndex === index
                        const isDragOver = dragOverIndex === index
                        
                        return (
                          <th
                            key={column}
                            draggable
                            onDragStart={() => handleDragStart(index)}
                            onDragOver={(e) => handleDragOver(e, index)}
                            onDragLeave={handleDragLeave}
                            onDrop={(e) => handleDrop(e, index)}
                            onDragEnd={handleDragEnd}
                            className={`px-4 py-3 text-left text-sm font-semibold text-neutral-700 border-b border-neutral-200 relative group cursor-move select-none transition-all ${
                              isDragging ? 'opacity-50 scale-95' : ''
                            } ${
                              isDragOver ? 'bg-primary-100 border-primary-300 border-l-4' : ''
                            } hover:bg-neutral-200`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <i className="fas fa-grip-vertical text-neutral-400 hover:text-neutral-600"></i>
                                <span>{header}</span>
                              </div>
                              {!isRequired && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveColumn(column)}
                                  className="ml-2 opacity-0 group-hover:opacity-100 transition-opacity text-error hover:text-error-dark"
                                  title="Remove column"
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <i className="fas fa-times"></i>
                                </button>
                              )}
                            </div>
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      {selectedHeaders.map((_, index) => (
                        <td key={index} className="px-4 py-3 text-sm text-neutral-600 border-b border-neutral-200">
                          {/* Empty cell for preview */}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-2 text-sm text-neutral-500">
              {selectedColumns.length} column{selectedColumns.length !== 1 ? 's' : ''} selected
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-4 pt-6 border-t border-neutral-200">
            <button
              type="button"
              onClick={handleCancel}
              className="px-6 py-3 border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreateDisabled}
              className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium shadow-sm hover:shadow-md"
            >
              Create Sample File Format
            </button>
          </div>
        </div>
      </form>
       {/* Validation Guidelines Section */}
       <div className="mb-8">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
              <i className="fas fa-info-circle w-5 h-5 mr-2 text-neutral-600"></i>
              Validation Guidelines
            </h2>
            <div className="bg-info-light border border-info/20 rounded-lg p-6">
              <h3 className="text-base font-semibold text-neutral-900 mb-4">Column Validation Rules:</h3>
              <ul className="space-y-3 text-sm text-neutral-700">
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">First Name:</strong> Required field. Cannot be empty.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span>
                    <strong className="text-neutral-900">Mobile/Phone:</strong>
                    {' '}
                    Required field. If starting with +91, it must have exactly 10 digits after +91 (e.g., +919876543210). Otherwise, the mobile number must be exactly 10 digits.
                  </span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Email:</strong> Optional. If provided, must be a valid email format (e.g., user@example.com).</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Title:</strong> Optional. Maximum 30 characters allowed.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Description:</strong> Optional. Maximum 200 characters allowed.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Is Deal:</strong> Optional. Must be either <strong className="text-neutral-900">true</strong> or <strong className="text-neutral-900">false</strong> (case-insensitive). No other values accepted.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Street:</strong> Optional. If provided, must include at least one alphabetic character.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">City:</strong> Optional. If provided, must contain only alphabets and spaces.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">State:</strong> Optional. If provided, must contain only alphabets and spaces.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Country:</strong> Optional. If provided, must contain only alphabets and spaces.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Postal Code:</strong> Optional. If provided, must be exactly 6 digits.</span>
                </li>
                <li className="flex items-start">
                  <i className="fas fa-check-circle text-success mr-2 mt-0.5"></i>
                  <span><strong className="text-neutral-900">Alternate Number (Mobile):</strong> Optional. If provided and starts with +91, must have exactly 10 digits after +91. Otherwise, must be exactly 10 digits.</span>
                </li>
              </ul>
            </div>
          </div>

    </div>
  )
}

