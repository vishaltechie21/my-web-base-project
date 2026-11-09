import React, { useState, useMemo } from 'react'

export interface DataTableColumn<T> {
  key: keyof T | string
  header: string
  icon?: string // FontAwesome icon class (e.g. 'fa-user')
  render?: (value: any, item: T, index: number) => React.ReactNode
  sortable?: boolean
  className?: string
}

export interface DataTableBulkAction<T> {
  label: string
  onClick: (selectedItems: T[]) => void
  icon?: string
}

interface DataTableProps<T> {
  title: string
  subtitle?: string
  data: T[]
  columns: DataTableColumn<T>[]
  onRowClick?: (item: T) => void
  
  // Custom Actions / Components in Header
  headerActions?: React.ReactNode

  // Bulk Actions
  bulkActions?: DataTableBulkAction<T>[]
  
  // Initial settings
  defaultItemsPerPage?: number
  itemsPerPageOptions?: number[]
  
  // Custom search logic
  searchPlaceholder?: string
  searchKeys?: (keyof T | string)[]
  
  // Table visual styling customization
  containerClassName?: string
}

export default function DataTable<T extends { id: string | number }>({
  title,
  subtitle,
  data,
  columns,
  onRowClick,
  headerActions,
  bulkActions,
  defaultItemsPerPage = 10,
  itemsPerPageOptions = [5, 10, 20, 50],
  searchPlaceholder = 'Search...',
  searchKeys = [],
  containerClassName = ''
}: DataTableProps<T>) {
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(defaultItemsPerPage)
  
  // Selection State (for Bulk Actions)
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set())
  const [isBulkDropdownOpen, setIsBulkDropdownOpen] = useState(false)
  const [isShowItemsDropdownOpen, setIsShowItemsDropdownOpen] = useState(false)

  // 1. Filter data based on search query
  const filteredData = useMemo(() => {
    if (!searchQuery) return data

    const query = searchQuery.toLowerCase()
    return data.filter(item => {
      // If specific search keys are provided, search only those
      const keysToSearch = searchKeys.length > 0 ? searchKeys : Object.keys(item)
      
      return keysToSearch.some(key => {
        const val = (item as any)[key]
        if (val === null || val === undefined) return false
        return String(val).toLowerCase().includes(query)
      })
    })
  }, [data, searchQuery, searchKeys])

  // Reset page to 1 when search or page size changes
  React.useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, itemsPerPage])

  // 2. Pagination Calculations
  const totalItems = filteredData.length
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1
  
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    const end = start + itemsPerPage
    return filteredData.slice(start, end)
  }, [filteredData, currentPage, itemsPerPage])

  const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1
  const endIndex = Math.min(currentPage * itemsPerPage, totalItems)

  // 3. Selection Handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const allCurrentIds = paginatedData.map(item => item.id)
      setSelectedIds(new Set([...selectedIds, ...allCurrentIds]))
    } else {
      const allCurrentIds = paginatedData.map(item => item.id)
      const nextSelection = new Set(selectedIds)
      allCurrentIds.forEach(id => nextSelection.delete(id))
      setSelectedIds(nextSelection)
    }
  }

  const handleSelectItem = (id: string | number) => {
    const nextSelection = new Set(selectedIds)
    if (nextSelection.has(id)) {
      nextSelection.delete(id)
    } else {
      nextSelection.add(id)
    }
    setSelectedIds(nextSelection)
  }

  const isAllSelectedOnCurrentPage = useMemo(() => {
    if (paginatedData.length === 0) return false
    return paginatedData.every(item => selectedIds.has(item.id))
  }, [paginatedData, selectedIds])

  const isSomeSelectedOnCurrentPage = useMemo(() => {
    if (paginatedData.length === 0) return false
    const currentSelectedCount = paginatedData.filter(item => selectedIds.has(item.id)).length
    return currentSelectedCount > 0 && currentSelectedCount < paginatedData.length
  }, [paginatedData, selectedIds])

  const selectedItemsObjectList = useMemo(() => {
    return data.filter(item => selectedIds.has(item.id))
  }, [data, selectedIds])

  return (
    <div className={`bg-white rounded-2xl border border-neutral-100 shadow-sm flex flex-col ${containerClassName}`}>
      {/* Table Header Section */}
      <div className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-neutral-50">
        <div>
          <h2 className="text-base font-bold text-neutral-800 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0 inline-block" />
            {title}
          </h2>
          <p className="text-[11px] text-neutral-400 font-semibold mt-1">
            {subtitle || `Showing ${startIndex}–${endIndex} of ${totalItems} items`}
          </p>
        </div>

        {/* Toolbar (Search, Bulk actions, items count dropdown) */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative min-w-[200px] sm:min-w-[240px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full text-xs bg-neutral-50/50 hover:bg-neutral-50 focus:bg-white text-neutral-800 placeholder-neutral-400 font-medium pl-8 pr-3 py-2 rounded-xl border border-neutral-200/80 focus:border-teal-400/80 focus:ring-1 focus:ring-teal-400/20 transition-all outline-none"
            />
            <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-[10px]" />
          </div>

          {/* Bulk Actions Dropdown */}
          {bulkActions && bulkActions.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setIsBulkDropdownOpen(!isBulkDropdownOpen)}
                className={`flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl border border-neutral-200/80 hover:bg-neutral-50 transition-all cursor-pointer ${
                  selectedIds.size > 0 ? 'bg-teal-50/40 text-teal-700 border-teal-200/60' : 'text-neutral-600'
                }`}
              >
                <i className="fas fa-list-check text-[10px]" />
                <span>Bulk Select</span>
                {selectedIds.size > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-teal-600 text-white text-[9px] font-extrabold leading-none">
                    {selectedIds.size}
                  </span>
                )}
                <i className="fas fa-chevron-down text-[8px] text-neutral-400" />
              </button>

              {isBulkDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setIsBulkDropdownOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-48 bg-white border border-neutral-100 rounded-xl shadow-lg py-1 z-30 animate-in fade-in slide-in-from-top-1 duration-150">
                    <p className="px-3 py-1.5 text-[9px] font-extrabold text-neutral-400 uppercase tracking-wider border-b border-neutral-50">
                      Actions ({selectedIds.size} selected)
                    </p>
                    {bulkActions.map((action, idx) => (
                      <button
                        key={idx}
                        disabled={selectedIds.size === 0}
                        onClick={() => {
                          action.onClick(selectedItemsObjectList)
                          setSelectedIds(new Set())
                          setIsBulkDropdownOpen(false)
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-neutral-700 hover:bg-neutral-50 flex items-center gap-2 disabled:opacity-50 disabled:hover:bg-transparent transition-colors font-medium"
                      >
                        {action.icon && <i className={`fas ${action.icon} text-[10px] text-neutral-400`} />}
                        {action.label}
                      </button>
                    ))}
                    {selectedIds.size > 0 && (
                      <button
                        onClick={() => {
                          setSelectedIds(new Set())
                          setIsBulkDropdownOpen(false)
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-rose-600 hover:bg-rose-50/50 flex items-center gap-2 border-t border-neutral-50 font-bold"
                      >
                        <i className="fas fa-times text-[10px]" />
                        Deselect All
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Show Items Selector */}
          <div className="relative">
            <button
              onClick={() => setIsShowItemsDropdownOpen(!isShowItemsDropdownOpen)}
              className="flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl border border-neutral-200/80 hover:bg-neutral-50 text-neutral-600 transition-all cursor-pointer"
            >
              <i className="fas fa-layer-group text-[10px] text-neutral-400" />
              <span>Show: <strong className="text-neutral-800">{itemsPerPage} items</strong></span>
              <i className="fas fa-chevron-down text-[8px] text-neutral-400" />
            </button>

            {isShowItemsDropdownOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setIsShowItemsDropdownOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-32 bg-white border border-neutral-100 rounded-xl shadow-lg py-1 z-30 animate-in fade-in slide-in-from-top-1 duration-150">
                  {itemsPerPageOptions.map((opt) => (
                    <button
                      key={opt}
                      onClick={() => {
                        setItemsPerPage(opt)
                        setIsShowItemsDropdownOpen(false)
                      }}
                      className={`w-full text-left px-3.5 py-1.5 text-xs flex items-center justify-between font-medium transition-colors ${
                        itemsPerPage === opt ? 'bg-teal-50/50 text-teal-700 font-bold' : 'text-neutral-600 hover:bg-neutral-50'
                      }`}
                    >
                      <span>{opt} items</span>
                      {itemsPerPage === opt && <i className="fas fa-check text-[8px]" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {headerActions}
        </div>
      </div>

      {/* Table Element Wrapper */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-neutral-100 text-[10px] uppercase font-extrabold text-neutral-400 tracking-wider bg-neutral-50/20">
              {/* Checkbox Header */}
              {bulkActions && bulkActions.length > 0 && (
                <th className="py-3 px-5 w-10">
                  <div className="flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={isAllSelectedOnCurrentPage}
                      ref={el => {
                        if (el) {
                          el.indeterminate = isSomeSelectedOnCurrentPage
                        }
                      }}
                      onChange={handleSelectAll}
                      className="h-3.5 w-3.5 rounded border-neutral-300 text-teal-600 focus:ring-teal-500/20 outline-none cursor-pointer"
                    />
                  </div>
                </th>
              )}

              {/* Columns Headers */}
              {columns.map((col, idx) => (
                <th key={idx} className={`py-3 px-4 font-bold border-b border-neutral-100 ${col.className || ''}`}>
                  <div className="flex items-center gap-1.5">
                    {col.icon && <i className={`fas ${col.icon} text-[10px] text-neutral-400/80`} />}
                    <span>{col.header}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          
          <tbody className="divide-y divide-neutral-100 text-xs font-semibold text-neutral-600">
            {paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (bulkActions ? 1 : 0)} className="py-12 text-center text-neutral-400 font-medium bg-neutral-50/5">
                  <i className="fas fa-folder-open text-3xl text-neutral-200 mb-3 block" />
                  No records match your filters
                </td>
              </tr>
            ) : (
              paginatedData.map((item, rowIdx) => {
                const isSelected = selectedIds.has(item.id)
                
                return (
                  <tr
                    key={item.id}
                    onClick={() => onRowClick?.(item)}
                    className={`hover:bg-neutral-50/40 transition-colors duration-150 group ${
                      onRowClick ? 'cursor-pointer' : ''
                    } ${isSelected ? 'bg-teal-50/10' : ''}`}
                  >
                    {/* Checkbox Cell */}
                    {bulkActions && bulkActions.length > 0 && (
                      <td className="py-2.5 px-5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleSelectItem(item.id)}
                            className="h-3.5 w-3.5 rounded border-neutral-300 text-teal-600 focus:ring-teal-500/20 outline-none cursor-pointer"
                          />
                        </div>
                      </td>
                    )}

                    {/* Columns Cells */}
                    {columns.map((col, colIdx) => {
                      const rawValue = (item as any)[col.key]
                      const cellContent = col.render ? col.render(rawValue, item, rowIdx) : String(rawValue ?? '')

                      return (
                        <td key={colIdx} className={`py-2.5 px-4 ${col.className || ''}`}>
                          {cellContent}
                        </td>
                      )
                    })}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-neutral-100 p-4 text-xs font-bold text-neutral-400 bg-neutral-50/10">
          <span>
            Showing <strong className="text-neutral-700 font-extrabold">{startIndex}</strong> to <strong className="text-neutral-700 font-extrabold">{endIndex}</strong> of <strong className="text-neutral-700 font-extrabold">{totalItems}</strong> items
          </span>

          <div className="flex items-center gap-1.5">
            {/* Prev Button */}
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="w-8 h-8 rounded-xl border border-neutral-200/80 flex items-center justify-center hover:bg-neutral-50 disabled:opacity-40 transition-all cursor-pointer bg-white"
            >
              <i className="fas fa-chevron-left text-[9px] text-neutral-500"></i>
            </button>

            {/* Page Buttons */}
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
              const isFirstOrLast = page === 1 || page === totalPages
              const isWithinRange = Math.abs(page - currentPage) <= 1

              if (isFirstOrLast || isWithinRange) {
                return (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`w-8 h-8 rounded-xl font-bold flex items-center justify-center transition-all cursor-pointer ${
                      currentPage === page
                        ? 'bg-teal-600 text-white border border-teal-600 shadow-[0_2px_4px_rgba(32,174,155,0.2)]'
                        : 'border border-neutral-200/80 text-neutral-600 hover:bg-neutral-50 bg-white'
                    }`}
                  >
                    {page}
                  </button>
                )
              } else if (
                (page === 2 && currentPage > 3) ||
                (page === totalPages - 1 && currentPage < totalPages - 2)
              ) {
                return <span key={page} className="px-1 text-neutral-300 select-none">...</span>
              }
              return null
            })}

            {/* Next Button */}
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="w-8 h-8 rounded-xl border border-neutral-200/80 flex items-center justify-center hover:bg-neutral-50 disabled:opacity-40 transition-all cursor-pointer bg-white"
            >
              <i className="fas fa-chevron-right text-[9px] text-neutral-500"></i>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

