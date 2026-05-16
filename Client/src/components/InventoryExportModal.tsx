import React, { useState, useMemo } from 'react'
import { EXPORTABLE_FIELDS } from '../utils/inventoryImportExport'
import type { Block } from '../types/project'

interface InventoryExportModalProps {
  isOpen: boolean
  onClose: () => void
  onExport: (selectedFields: string[], selectedBlockIds: string[]) => void
  blocks: Block[]
}

const InventoryExportModal: React.FC<InventoryExportModalProps> = ({
  isOpen,
  onClose,
  onExport,
  blocks
}) => {
  const [selectedFields, setSelectedFields] = useState<string[]>(
    EXPORTABLE_FIELDS.map(f => f.key)
  )
  
  // Initialize with all block IDs + 'other' (for unassigned units)
  const allBlockIds = useMemo(() => [
    ...blocks.map(b => b.id),
    'other'
  ], [blocks])

  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>(allBlockIds)

  if (!isOpen) return null

  const handleToggleField = (key: string) => {
    setSelectedFields(prev =>
      prev.includes(key)
        ? prev.filter(k => k !== key)
        : [...prev, key]
    )
  }

  const handleToggleBlock = (id: string) => {
    setSelectedBlockIds(prev =>
      prev.includes(id)
        ? prev.filter(bId => bId !== id)
        : [...prev, id]
    )
  }

  const handleSelectAllFields = () => {
    setSelectedFields(EXPORTABLE_FIELDS.map(f => f.key))
  }

  const handleDeselectAllFields = () => {
    setSelectedFields([])
  }

  const handleSelectAllBlocks = () => {
    setSelectedBlockIds(allBlockIds)
  }

  const handleDeselectAllBlocks = () => {
    setSelectedBlockIds([])
  }

  const handleExportClick = () => {
    onExport(selectedFields, selectedBlockIds)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-primary text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
              <i className="fas fa-file-excel text-xl text-white"></i>
            </div>
            <div>
              <h2 className="text-xl font-bold">Export Inventory</h2>
              <p className="text-white/80 text-xs">
                Select specific blocks and fields to export to Excel
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/80 hover:text-white transition-colors p-2 rounded-lg hover:bg-white/10"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-grow custom-scrollbar">
          {/* Blocks Selection Section */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-neutral-800 flex items-center gap-2">
                <i className="fas fa-layer-group text-primary"></i>
                1. Select Blocks to Include
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={handleSelectAllBlocks}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  Select All Blocks
                </button>
                <span className="text-neutral-300">|</span>
                <button
                  onClick={handleDeselectAllBlocks}
                  className="text-xs font-bold text-neutral-500 hover:underline"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {blocks.map((block) => (
                <label
                  key={block.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all duration-200 cursor-pointer group ${
                    selectedBlockIds.includes(block.id)
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                      : 'border-neutral-100 hover:border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={selectedBlockIds.includes(block.id)}
                      onChange={() => handleToggleBlock(block.id)}
                    />
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all duration-200 ${
                      selectedBlockIds.includes(block.id)
                        ? 'bg-primary border-primary scale-110 shadow-sm'
                        : 'border-neutral-300 bg-white group-hover:border-neutral-400'
                    }`}>
                      {selectedBlockIds.includes(block.id) && (
                        <i className="fas fa-check text-[10px] text-white"></i>
                      )}
                    </div>
                  </div>
                  <span className={`text-sm font-medium transition-colors duration-200 ${
                    selectedBlockIds.includes(block.id) ? 'text-primary font-bold' : 'text-neutral-600'
                  }`}>
                    {block.name}
                  </span>
                </label>
              ))}
              <label
                className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all duration-200 cursor-pointer group ${
                  selectedBlockIds.includes('other')
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                    : 'border-neutral-100 hover:border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selectedBlockIds.includes('other')}
                    onChange={() => handleToggleBlock('other')}
                  />
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all duration-200 ${
                    selectedBlockIds.includes('other')
                      ? 'bg-primary border-primary scale-110 shadow-sm'
                      : 'border-neutral-300 bg-white group-hover:border-neutral-400'
                  }`}>
                    {selectedBlockIds.includes('other') && (
                      <i className="fas fa-check text-[10px] text-white"></i>
                    )}
                  </div>
                </div>
                <span className={`text-sm font-medium transition-colors duration-200 ${
                  selectedBlockIds.includes('other') ? 'text-primary font-bold' : 'text-neutral-600'
                }`}>
                  Other (No Block)
                </span>
              </label>
            </div>
          </div>

          <hr className="mb-8 border-neutral-100" />

          {/* Fields Selection Section */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-neutral-800 flex items-center gap-2">
                <i className="fas fa-list-check text-primary"></i>
                2. Select Fields to Export
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={handleSelectAllFields}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  Select All Fields
                </button>
                <span className="text-neutral-300">|</span>
                <button
                  onClick={handleDeselectAllFields}
                  className="text-xs font-bold text-neutral-500 hover:underline"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pr-2">
              {EXPORTABLE_FIELDS.map((field) => (
                <label
                  key={field.key}
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all duration-200 cursor-pointer group ${
                    selectedFields.includes(field.key)
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                      : 'border-neutral-100 hover:border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={selectedFields.includes(field.key)}
                      onChange={() => handleToggleField(field.key)}
                    />
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all duration-200 ${
                      selectedFields.includes(field.key)
                        ? 'bg-primary border-primary scale-110 shadow-sm'
                        : 'border-neutral-300 bg-white group-hover:border-neutral-400'
                    }`}>
                      {selectedFields.includes(field.key) && (
                        <i className="fas fa-check text-[10px] text-white"></i>
                      )}
                    </div>
                  </div>
                  <span className={`text-sm font-medium transition-colors duration-200 ${
                    selectedFields.includes(field.key) ? 'text-primary font-bold' : 'text-neutral-600'
                  }`}>
                    {field.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between shrink-0">
          <div className="text-sm text-neutral-500">
            {selectedBlockIds.length === 0 ? (
              <span className="text-error font-semibold">Please select at least one block</span>
            ) : selectedFields.length === 0 ? (
              <span className="text-error font-semibold">Please select at least one field</span>
            ) : (
              <span>Ready to export data</span>
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-6 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-200 transition-all duration-200 rounded-xl"
            >
              Cancel
            </button>
            <button
              onClick={handleExportClick}
              disabled={selectedFields.length === 0 || selectedBlockIds.length === 0}
              className="px-8 py-2.5 bg-success text-white rounded-xl font-bold hover:bg-success-dark transition-all duration-200 shadow-lg shadow-success/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <i className="fas fa-file-export"></i>
              Export to Excel
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default InventoryExportModal
