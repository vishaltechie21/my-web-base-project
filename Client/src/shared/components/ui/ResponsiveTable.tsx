import React from 'react'

export interface ResponsiveTableColumn<T> {
  key: string
  header: React.ReactNode
  /**
   * Custom cell renderer for desktop table.
   * If not provided, will read item[key].
   */
  render?: (item: T, index: number) => React.ReactNode
  /**
   * Class name for table th / td
   */
  className?: string
  /**
   * Whether this column is the primary title in mobile card header (e.g., Name, Date, Title)
   */
  isTitle?: boolean
  /**
   * Whether this column is the status badge in mobile card header (top right)
   */
  isBadge?: boolean
  /**
   * Whether this column should be displayed in the 3-column or multi-column mobile dl list
   */
  inDl?: boolean
  /**
   * Optional custom dl item renderer for mobile cards
   */
  renderDl?: (item: T, index: number) => React.ReactNode
}

export interface ResponsiveTableProps<T> {
  data: T[]
  columns: ResponsiveTableColumn<T>[]
  keyExtractor: (item: T, index: number) => string
  /**
   * Optional custom mobile card renderer.
   * If provided, overrides default mobile card presentation.
   */
  renderMobileCard?: (item: T, index: number) => React.ReactNode
  /**
   * Fallback when data is empty
   */
  emptyState?: React.ReactNode
  /**
   * Container styling overrides
   */
  className?: string
  /**
   * Optional row click handler
   */
  onRowClick?: (item: T, index: number) => void
}

function readTableField<T>(item: T, key: string): React.ReactNode {
  return ((item as Record<string, unknown>)[key] as React.ReactNode) ?? '-'
}

/**
 * Reusable mobile card renderer extracted from ResponsiveTable so DataTable
 * and ResponsiveTable share a single mobile card presentation.
 */
export function ResponsiveMobileCards<T>({
  data,
  columns,
  keyExtractor,
  renderMobileCard,
  onRowClick,
}: Pick<
  ResponsiveTableProps<T>,
  'data' | 'columns' | 'keyExtractor' | 'renderMobileCard' | 'onRowClick'
>) {
  const titleCol = columns.find((c) => c.isTitle) ?? columns[0]
  const badgeCol = columns.find((c) => c.isBadge)
  const dlCols = columns.filter((c) => c.inDl)

  return (
    <div className="md:hidden space-y-2.5 p-3">
      {data.map((item, index) => {
        if (renderMobileCard) {
          return (
            <React.Fragment key={keyExtractor(item, index)}>
              {renderMobileCard(item, index)}
            </React.Fragment>
          )
        }

        return (
          <div
            key={keyExtractor(item, index)}
            onClick={() => onRowClick?.(item, index)}
            className={`p-3 bg-white rounded-xl border border-neutral-200 shadow-2xs transition-colors ${
              onRowClick ? 'active:bg-neutral-50 cursor-pointer' : ''
            }`}
          >
            {/* Header: Title + Badge */}
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="font-semibold text-neutral-900 text-xs min-w-0 flex-1">
                {titleCol ? (titleCol.render ? titleCol.render(item, index) : readTableField(item, titleCol.key)) : '-'}
              </div>
              {badgeCol && (
                <div className="shrink-0 text-xs">
                  {badgeCol.render ? badgeCol.render(item, index) : ((item as Record<string, unknown>)[badgeCol.key] as React.ReactNode) ?? null}
                </div>
              )}
            </div>

            {/* 3-column / multi-column DL */}
            {dlCols.length > 0 && (
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-neutral-100 text-xs">
                {dlCols.map((col) => (
                  <div key={col.key} className="min-w-0">
                    <dt className="text-neutral-600 text-[10px] uppercase font-bold tracking-wider mb-0.5 truncate">
                      {col.header}
                    </dt>
                    <dd className="font-medium text-neutral-800 text-xs truncate">
                      {col.renderDl
                        ? col.renderDl(item, index)
                        : col.render
                        ? col.render(item, index)
                        : readTableField(item, col.key)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * ResponsiveTable:
 * Renders a full desktop <table> on medium-and-up screens (`hidden md:block overflow-x-auto`),
 * and a compact, touch-friendly card list on mobile screens (`md:hidden space-y-2.5`).
 */
export function ResponsiveTable<T extends object>({
  data,
  columns,
  keyExtractor,
  renderMobileCard,
  emptyState,
  className = '',
  onRowClick,
}: ResponsiveTableProps<T>) {
  if (!data || data.length === 0) {
    return (
      <div className={className}>
        {emptyState ?? (
          <div className="py-8 text-center text-xs text-neutral-600">
            No records found
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={className}>
      {/* ── Desktop Table (md+) ── */}
      <div className="hidden md:block overflow-x-auto" style={{ scrollbarWidth: 'thin' }}>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50/80">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-3 px-4 text-xs font-semibold text-neutral-700 whitespace-nowrap ${
                    col.className || ''
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {data.map((item, index) => (
              <tr
                key={keyExtractor(item, index)}
                onClick={() => onRowClick?.(item, index)}
                className={`transition-colors hover:bg-neutral-50/80 ${
                  onRowClick ? 'cursor-pointer' : ''
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-3 px-4 text-sm text-neutral-800 ${col.className || ''}`}
                  >
                    {col.render ? col.render(item, index) : readTableField(item, col.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Mobile Card List (< md) ── */}
      <ResponsiveMobileCards
        data={data}
        columns={columns}
        keyExtractor={keyExtractor}
        renderMobileCard={renderMobileCard}
        onRowClick={onRowClick}
      />
    </div>
  )
}

export default ResponsiveTable
