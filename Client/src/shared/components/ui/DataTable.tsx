import React, { useState, useMemo, useEffect } from 'react'
import { EmptyState } from './EmptyState'
import { TableSkeleton } from './TableSkeleton'
import { useFormSurface } from './form-surface'
import { TABLE_HEADER } from '@shared/components/workbench/tokens'
import { ResponsiveMobileCards, type ResponsiveTableColumn } from './ResponsiveTable'

export type TableDensity = 'compact' | 'comfortable'

export interface DataTableColumn<T> {
  key: keyof T | string
  header: string
  icon?: string // FontAwesome icon class (e.g. 'fa-user')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  render?: (value: any, item: T, index: number) => React.ReactNode
  cell?: (item: T) => React.ReactNode
  sortable?: boolean
  className?: string
  headerClassName?: string
  widthClassName?: string
  align?: 'left' | 'center' | 'right'
  // Optional metadata when mobileFallback is enabled
  isTitle?: boolean
  isBadge?: boolean
  inDl?: boolean
  renderDl?: (item: T, index: number) => React.ReactNode
}

export interface DataTableBulkAction<T> {
  label: string
  onClick: (selectedItems: T[]) => void
  icon?: string
}

export interface DataTableProps<T> {
  title?: string
  subtitle?: string
  titleBadge?: React.ReactNode
  data?: T[]
  rows?: T[]
  columns: DataTableColumn<T>[]
  keyExtractor?: (item: T, index: number) => string
  onRowClick?: (item: T) => void

  // Custom Actions / Components in Header
  headerActions?: React.ReactNode
  showHeader?: boolean

  // Bulk Actions
  bulkActions?: DataTableBulkAction<T>[]

  // Row Actions column
  rowActions?: (item: T, index: number) => React.ReactNode
  rowActionsHeader?: string
  rowActionsClassName?: string

  // Pagination & Load More
  defaultItemsPerPage?: number
  itemsPerPageOptions?: number[]
  paginationMode?: 'pages' | 'loadMore'
  showItemsPerPageSelector?: boolean

  // Search
  showSearch?: boolean
  searchPlaceholder?: string
  searchKeys?: (keyof T | string)[]

  // Loading & Empty State
  loading?: boolean
  skeletonRows?: number
  emptyState?: React.ReactNode
  emptyTitle?: string
  emptyDescription?: string
  emptyIcon?: string

  // Layout, Sticky Header & Density
  stickyHeader?: boolean
  maxHeightClassName?: string
  density?: TableDensity
  defaultDensity?: TableDensity
  onDensityChange?: (density: TableDensity) => void
  showDensityToggle?: boolean
  striped?: boolean
  fixedLayout?: boolean
  rowClassName?: (item: T, index: number) => string
  containerClassName?: string

  // Mobile fallback via ResponsiveTable
  mobileFallback?: boolean
  renderMobileCard?: (item: T, index: number) => React.ReactNode

  // Backward compatibility aliases
  searchable?: boolean
  emptyMessage?: string
}

export default function DataTable<T extends { id: string | number }>({
  title,
  subtitle,
  titleBadge,
  data,
  rows,
  columns,
  keyExtractor,
  onRowClick,
  headerActions,
  showHeader = true,
  bulkActions,
  rowActions,
  rowActionsHeader = 'Actions',
  rowActionsClassName = '',
  defaultItemsPerPage = 10,
  itemsPerPageOptions = [5, 10, 20, 50],
  paginationMode = 'pages',
  showItemsPerPageSelector = true,
  showSearch = true,
  searchable,
  searchPlaceholder = 'Search...',
  searchKeys = [],
  loading = false,
  skeletonRows = 6,
  emptyState,
  emptyTitle: initialEmptyTitle,
  emptyDescription,
  emptyMessage,
  emptyIcon = 'fa-folder-open',
  stickyHeader = false,
  maxHeightClassName = '',
  density: controlledDensity,
  defaultDensity = 'comfortable',
  onDensityChange,
  showDensityToggle = false,
  striped = false,
  fixedLayout = false,
  rowClassName,
  containerClassName = '',
  mobileFallback = false,
  renderMobileCard,
}: DataTableProps<T>) {
  const inSearchTab = useFormSurface() === 'search'
  const emptyTitle = initialEmptyTitle || emptyMessage || 'No records match your filters'
  const isSearchActive = searchable !== undefined ? searchable : showSearch
  const sourceData = useMemo(() => rows ?? data ?? [], [rows, data])

  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(defaultItemsPerPage)
  const [visibleCount, setVisibleCount] = useState(defaultItemsPerPage)
  const [internalDensity, setInternalDensity] = useState<TableDensity>(defaultDensity)

  const activeDensity = controlledDensity ?? internalDensity
  const isCompact = activeDensity === 'compact'

  const toggleDensity = () => {
    const next: TableDensity = activeDensity === 'compact' ? 'comfortable' : 'compact'
    if (controlledDensity === undefined) {
      setInternalDensity(next)
    }
    onDensityChange?.(next)
  }

  // Selection State (for Bulk Actions)
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set())
  const [isBulkDropdownOpen, setIsBulkDropdownOpen] = useState(false)
  const [isShowItemsDropdownOpen, setIsShowItemsDropdownOpen] = useState(false)

  // 1. Filter data based on internal search query
  const filteredData = useMemo(() => {
    if (!isSearchActive || !searchQuery.trim()) return sourceData

    const query = searchQuery.toLowerCase().trim()
    return sourceData.filter((item) => {
      const keysToSearch = searchKeys.length > 0 ? searchKeys : (Object.keys(item) as (keyof T)[])
      return keysToSearch.some((key) => {
        const val = (item as Record<string, unknown>)[String(key)]
        if (val === null || val === undefined) return false
        if (typeof val === 'object') {
          return JSON.stringify(val).toLowerCase().includes(query)
        }
        return String(val).toLowerCase().includes(query)
      })
    })
  }, [sourceData, searchQuery, searchKeys, isSearchActive])

  useEffect(() => {
    setCurrentPage(1)
    setVisibleCount(itemsPerPage)
  }, [searchQuery, itemsPerPage, sourceData.length])

  // 2. Pagination / Load More calculations
  const totalItems = filteredData.length
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const displayedData = useMemo(() => {
    if (paginationMode === 'loadMore') {
      return filteredData.slice(0, visibleCount)
    }
    const start = (safeCurrentPage - 1) * itemsPerPage
    return filteredData.slice(start, start + itemsPerPage)
  }, [filteredData, paginationMode, visibleCount, safeCurrentPage, itemsPerPage])

  const startIndex =
    totalItems === 0 ? 0 : paginationMode === 'loadMore' ? 1 : (safeCurrentPage - 1) * itemsPerPage + 1
  const endIndex =
    paginationMode === 'loadMore'
      ? Math.min(visibleCount, totalItems)
      : Math.min(safeCurrentPage * itemsPerPage, totalItems)

  // 3. Selection Handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const allCurrentIds = displayedData.map((item) => item.id)
      setSelectedIds(new Set([...selectedIds, ...allCurrentIds]))
    } else {
      const allCurrentIds = displayedData.map((item) => item.id)
      const nextSelection = new Set(selectedIds)
      allCurrentIds.forEach((id) => nextSelection.delete(id))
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
    if (displayedData.length === 0) return false
    return displayedData.every((item) => selectedIds.has(item.id))
  }, [displayedData, selectedIds])

  const isSomeSelectedOnCurrentPage = useMemo(() => {
    if (displayedData.length === 0) return false
    const currentSelectedCount = displayedData.filter((item) => selectedIds.has(item.id)).length
    return currentSelectedCount > 0 && currentSelectedCount < displayedData.length
  }, [displayedData, selectedIds])

  const selectedItemsObjectList = useMemo(() => {
    return sourceData.filter((item) => selectedIds.has(item.id))
  }, [sourceData, selectedIds])

  const responsiveColumns = useMemo<ResponsiveTableColumn<T>[]>(() => {
    const cols: ResponsiveTableColumn<T>[] = columns.map((col, idx) => ({
      key: String(col.key),
      header: col.header,
      className: col.className,
      isTitle: col.isTitle ?? idx === 0,
      isBadge: col.isBadge,
      inDl: col.inDl ?? idx > 0,
      renderDl: col.renderDl,
      render: (item, rowIdx) => {
        if (col.cell) return col.cell(item)
        const rawVal = (item as Record<string, unknown>)[String(col.key)]
        return col.render ? col.render(rawVal, item, rowIdx) : ((rawVal ?? '—') as React.ReactNode)
      },
    }))

    if (rowActions) {
      cols.push({
        key: '__actions__',
        header: rowActionsHeader,
        inDl: true,
        render: (item, rowIdx) => rowActions(item, rowIdx),
      })
    }
    return cols
  }, [columns, rowActions, rowActionsHeader])

  const resolveKey = (item: T, idx: number) =>
    keyExtractor ? keyExtractor(item, idx) : String(item.id ?? idx)

  const getAlignmentClass = (align?: 'left' | 'center' | 'right') => {
    if (align === 'right') return 'text-right'
    if (align === 'center') return 'text-center'
    return 'text-left'
  }

  const getHeaderJustifyClass = (align?: 'left' | 'center' | 'right') => {
    if (align === 'right') return 'justify-end'
    if (align === 'center') return 'justify-center'
    return 'justify-start'
  }

  const headerPaddingClass = isCompact ? 'py-2.5 px-3.5' : 'py-3 px-4'
  const cellPaddingClass = isCompact ? 'py-2 px-3.5' : 'py-3 px-4'
  const hasHeaderToolbar =
    isSearchActive ||
    Boolean(bulkActions && bulkActions.length > 0) ||
    showItemsPerPageSelector ||
    showDensityToggle ||
    Boolean(headerActions)

  return (
    <div
      className={`bg-white rounded-2xl border border-neutral-200/80 shadow-2xs flex flex-col overflow-hidden ${containerClassName}`}
    >
      {/* Table Header Section */}
      {showHeader && (title || subtitle || titleBadge || hasHeaderToolbar) && (
        <div className="px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-neutral-100">
          {(title || subtitle || titleBadge) && (
            <div className="min-w-0">
              {title && (
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full bg-primary-500 shrink-0 inline-block"
                      aria-hidden="true"
                    />
                    <span>{title}</span>
                  </h2>
                  {titleBadge}
                </div>
              )}
              <p className="text-xs text-neutral-600 font-medium mt-0.5">
                {subtitle || `Showing ${startIndex}–${endIndex} of ${totalItems} items`}
              </p>
            </div>
          )}

          {hasHeaderToolbar && (
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {/* Optional Table Search Input */}
              {isSearchActive && (
                <div className="relative min-w-[200px] sm:min-w-[220px]">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="w-full text-xs bg-neutral-50 hover:bg-white focus:bg-white text-neutral-800 placeholder-neutral-500 font-medium pl-8 pr-3 py-1.5 rounded-lg border border-neutral-300 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all outline-none"
                  />
                  <i
                    className="fas fa-search absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500 text-[11px]"
                    aria-hidden="true"
                  />
                </div>
              )}

              {/* Density Toggle */}
              {showDensityToggle && (
                <button
                  type="button"
                  onClick={toggleDensity}
                  aria-pressed={isCompact}
                  aria-label={`Switch to ${isCompact ? 'comfortable' : 'compact'} row spacing`}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                    isCompact
                      ? 'bg-primary-50 text-primary-800 border-primary-200'
                      : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-50'
                  }`}
                >
                  <i
                    className={`fas ${isCompact ? 'fa-compress-alt' : 'fa-expand-alt'} text-[11px]`}
                    aria-hidden="true"
                  />
                  <span>{isCompact ? 'Compact' : 'Comfortable'}</span>
                </button>
              )}

              {/* Bulk Actions Dropdown */}
              {bulkActions && bulkActions.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsBulkDropdownOpen(!isBulkDropdownOpen)}
                    className={`flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                      selectedIds.size > 0
                        ? 'bg-primary-50 text-primary-800 border-primary-200'
                        : 'border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    <i className="fas fa-list-check text-[11px]" aria-hidden="true" />
                    <span>Bulk Select</span>
                    {selectedIds.size > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-primary-600 text-white text-[10px] font-bold leading-none">
                        {selectedIds.size}
                      </span>
                    )}
                    <i className="fas fa-chevron-down text-[9px] text-neutral-500" aria-hidden="true" />
                  </button>

                  {isBulkDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setIsBulkDropdownOpen(false)} />
                      <div className="absolute right-0 mt-1.5 w-48 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-30">
                        <p className="px-3 py-1.5 text-[10px] font-bold text-neutral-600 uppercase tracking-wider border-b border-neutral-100">
                          Actions ({selectedIds.size} selected)
                        </p>
                        {bulkActions.map((action, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={selectedIds.size === 0}
                            onClick={() => {
                              action.onClick(selectedItemsObjectList)
                              setSelectedIds(new Set())
                              setIsBulkDropdownOpen(false)
                            }}
                            className="w-full text-left px-3 py-2 text-xs text-neutral-700 hover:bg-neutral-50 flex items-center gap-2 disabled:opacity-50 disabled:hover:bg-transparent transition-colors font-medium cursor-pointer"
                          >
                            {action.icon && <i className={`fas ${action.icon} text-[11px] text-neutral-500`} aria-hidden="true" />}
                            {action.label}
                          </button>
                        ))}
                        {selectedIds.size > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedIds(new Set())
                              setIsBulkDropdownOpen(false)
                            }}
                            className="w-full text-left px-3 py-2 text-xs text-rose-700 hover:bg-rose-50 flex items-center gap-2 border-t border-neutral-100 font-semibold cursor-pointer"
                          >
                            <i className="fas fa-times text-[11px]" aria-hidden="true" />
                            Deselect All
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Show Items Selector */}
              {showItemsPerPageSelector && paginationMode === 'pages' && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsShowItemsDropdownOpen(!isShowItemsDropdownOpen)}
                    className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    <i className="fas fa-layer-group text-[11px] text-neutral-500" aria-hidden="true" />
                    <span>
                      Show: <strong className="text-neutral-900">{itemsPerPage}</strong>
                    </span>
                    <i className="fas fa-chevron-down text-[9px] text-neutral-500" aria-hidden="true" />
                  </button>

                  {isShowItemsDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setIsShowItemsDropdownOpen(false)} />
                      <div className="absolute right-0 mt-1.5 w-32 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-30">
                        {itemsPerPageOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setItemsPerPage(opt)
                              setIsShowItemsDropdownOpen(false)
                            }}
                            className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between font-medium transition-colors cursor-pointer ${
                              itemsPerPage === opt ? 'bg-primary-50 text-primary-800 font-bold' : 'text-neutral-700 hover:bg-neutral-50'
                            }`}
                          >
                            <span>{opt} items</span>
                            {itemsPerPage === opt && <i className="fas fa-check text-[10px]" aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {headerActions}
            </div>
          )}
        </div>
      )}

      {/* Loading / Empty / Data Body */}
      {loading ? (
        <TableSkeleton
          rows={skeletonRows}
          columns={Math.max(columns.length, 4)}
          compact={isCompact}
          showHeader
        />
      ) : displayedData.length === 0 ? (
        emptyState ?? (
          <EmptyState
            icon={emptyIcon}
            title={emptyTitle}
            description={emptyDescription}
            compact={isCompact}
          />
        )
      ) : (
        <>
          {/* Desktop Table View */}
          <div
            className={`${mobileFallback ? 'hidden md:block' : ''} overflow-x-auto ${maxHeightClassName}`}
            style={{ scrollbarWidth: 'thin' }}
          >
            <table className={`w-full text-left border-collapse ${fixedLayout ? 'table-fixed' : ''}`}>
              <thead className={stickyHeader ? 'sticky top-0 z-10 shadow-[0_1px_0_0_rgba(0,0,0,0.06)]' : ''}>
                <tr
                  className={`border-b border-neutral-200 text-[11px] uppercase font-bold tracking-wider ${
                    inSearchTab ? TABLE_HEADER : 'text-neutral-600 bg-neutral-50'
                  }`}
                >
                  {bulkActions && bulkActions.length > 0 && (
                    <th className={`${headerPaddingClass} w-10`}>
                      <div className="flex items-center justify-center">
                        <input
                          type="checkbox"
                          checked={isAllSelectedOnCurrentPage}
                          ref={(el) => {
                            if (el) {
                              el.indeterminate = isSomeSelectedOnCurrentPage
                            }
                          }}
                          onChange={handleSelectAll}
                          aria-label="Select all rows on current page"
                          className="h-3.5 w-3.5 rounded border-neutral-300 text-primary-600 focus:ring-primary-500/20 outline-none cursor-pointer"
                        />
                      </div>
                    </th>
                  )}

                  {columns.map((col, idx) => (
                    <th
                      key={String(col.key) || idx}
                      className={`${headerPaddingClass} font-bold border-b border-neutral-200 whitespace-nowrap ${getAlignmentClass(col.align)} ${col.widthClassName || ''} ${col.headerClassName || col.className || ''}`}
                    >
                      <div className={`flex items-center gap-1.5 ${getHeaderJustifyClass(col.align)}`}>
                        {col.icon && (
                          <i
                            className={`fas ${col.icon} text-[10px] ${inSearchTab ? 'opacity-70' : 'text-neutral-500'}`}
                            aria-hidden="true"
                          />
                        )}
                        <span>{col.header}</span>
                      </div>
                    </th>
                  ))}

                  {rowActions && (
                    <th
                      className={`${headerPaddingClass} font-bold border-b border-neutral-200 whitespace-nowrap ${rowActionsClassName}`}
                    >
                      {rowActionsHeader}
                    </th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-neutral-100 text-xs sm:text-[13px] text-neutral-700">
                {displayedData.map((item, rowIdx) => {
                  const isSelected = selectedIds.has(item.id)
                  const stripeClass =
                    striped && rowIdx % 2 === 1 ? 'bg-neutral-50/40' : 'bg-white'
                  const customRowClass = rowClassName ? rowClassName(item, rowIdx) : ''

                  return (
                    <tr
                      key={resolveKey(item, rowIdx)}
                      onClick={() => onRowClick?.(item)}
                      className={`hover:bg-primary-50/80 transition-colors duration-150 group ${
                        onRowClick ? 'cursor-pointer' : ''
                      } ${isSelected ? 'bg-primary-50/40' : customRowClass || stripeClass}`}
                    >
                      {bulkActions && bulkActions.length > 0 && (
                        <td className={`${cellPaddingClass}`} onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectItem(item.id)}
                              aria-label={`Select row ${resolveKey(item, rowIdx)}`}
                              className="h-3.5 w-3.5 rounded border-neutral-300 text-primary-600 focus:ring-primary-500/20 outline-none cursor-pointer"
                            />
                          </div>
                        </td>
                      )}

                      {columns.map((col, colIdx) => {
                        const rawValue = (item as Record<string, unknown>)[String(col.key)]
                        const cellContent = col.cell
                          ? col.cell(item)
                          : col.render
                          ? col.render(rawValue, item, rowIdx)
                          : String(rawValue ?? '')

                        return (
                          <td
                            key={String(col.key) || colIdx}
                            className={`${cellPaddingClass} align-middle ${getAlignmentClass(col.align)} ${col.widthClassName || ''} ${col.className || ''}`}
                          >
                            {cellContent}
                          </td>
                        )
                      })}

                      {rowActions && (
                        <td
                          className={`${cellPaddingClass} align-middle ${rowActionsClassName}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {rowActions(item, rowIdx)}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Fallback via ResponsiveTable */}
          {mobileFallback && (
            <ResponsiveMobileCards
              data={displayedData}
              columns={responsiveColumns}
              keyExtractor={resolveKey}
              renderMobileCard={renderMobileCard}
              onRowClick={onRowClick ? (item) => onRowClick(item) : undefined}
            />
          )}

          {/* Pagination / Load More Footer */}
          {paginationMode === 'loadMore' && visibleCount < totalItems ? (
            <div className="flex items-center justify-between border-t border-neutral-100 px-4 py-3 text-xs font-medium text-neutral-600 bg-neutral-50/40">
              <span>
                Showing <strong className="text-neutral-900">{displayedData.length}</strong> of{' '}
                <strong className="text-neutral-900">{totalItems}</strong> items
              </span>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + itemsPerPage)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <i className="fas fa-plus text-[10px]" aria-hidden="true" />
                Load more ({totalItems - visibleCount} remaining)
              </button>
            </div>
          ) : paginationMode === 'pages' && totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 px-4 py-3 text-xs font-semibold text-neutral-600 bg-neutral-50/30">
              <span>
                Showing <strong className="text-neutral-900">{startIndex}</strong> to{' '}
                <strong className="text-neutral-900">{endIndex}</strong> of{' '}
                <strong className="text-neutral-900">{totalItems}</strong> items
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                  disabled={safeCurrentPage === 1}
                  aria-label="Previous page"
                  className="w-8 h-8 rounded-lg border border-neutral-300 flex items-center justify-center hover:bg-neutral-50 disabled:opacity-40 transition-all cursor-pointer bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <i className="fas fa-chevron-left text-[10px] text-neutral-700" aria-hidden="true" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                  const isFirstOrLast = page === 1 || page === totalPages
                  const isWithinRange = Math.abs(page - safeCurrentPage) <= 1

                  if (isFirstOrLast || isWithinRange) {
                    return (
                      <button
                        key={page}
                        type="button"
                        onClick={() => setCurrentPage(page)}
                        aria-label={`Page ${page}`}
                        aria-current={safeCurrentPage === page ? 'page' : undefined}
                        className={`w-8 h-8 rounded-lg font-bold flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                          safeCurrentPage === page
                            ? 'bg-primary-600 text-white border border-primary-600 shadow-2xs'
                            : 'border border-neutral-300 text-neutral-700 hover:bg-neutral-50 bg-white'
                        }`}
                      >
                        {page}
                      </button>
                    )
                  }
                  if (
                    (page === 2 && safeCurrentPage > 3) ||
                    (page === totalPages - 1 && safeCurrentPage < totalPages - 2)
                  ) {
                    return (
                      <span key={page} className="px-1 text-neutral-500 select-none">
                        ...
                      </span>
                    )
                  }
                  return null
                })}

                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                  disabled={safeCurrentPage === totalPages}
                  aria-label="Next page"
                  className="w-8 h-8 rounded-lg border border-neutral-300 flex items-center justify-center hover:bg-neutral-50 disabled:opacity-40 transition-all cursor-pointer bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <i className="fas fa-chevron-right text-[10px] text-neutral-700" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
