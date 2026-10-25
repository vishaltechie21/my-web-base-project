import { useNavigate } from 'react-router-dom'
import type { WorkingShift, AttendanceStatus, AttendanceSource } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import { StatCard } from '../dashboard/components/StatCard'

export interface AttendanceDisplayRecord {
  id: string
  employee: CrmUserProfile
  date: string
  check_in_time: string | null
  check_out_time: string | null
  total_work_hours: number | null
  status: AttendanceStatus | 'no_attendance'
  remarks: string | null
  attendance_source: AttendanceSource | null
  isLate?: boolean
}

interface AttendanceRecordsTableProps {
  /** Filtered + paginated records to display */
  paginatedRecords: AttendanceDisplayRecord[]
  /** Filtered records (for count display) */
  filteredRecords: AttendanceDisplayRecord[]
  /** Total number of records (for count display) */
  totalRecordsCount: number
  /** Is date range filter active? */
  isDateRangeActive: boolean

  // Stats for summary cards
  totalEmployees: number
  todayPresent: number
  todayAbsent: number
  todayOnLeave: number
  todayLate: number

  // Card drag-and-drop state
  cardOrder: string[]
  draggedIndex: number | null
  dragOverIndex: number | null
  onDragStart: (e: React.DragEvent, index: number) => void
  onDragOver: (e: React.DragEvent, index: number) => void
  onDragEnd: () => void
  onDrop: (e: React.DragEvent, index: number) => void

  // Status filter
  selectedStatusFilter: string
  onStatusFilterChange: (filter: string) => void

  // Items per page
  itemsPerPage: number
  isPaginating: boolean
  onItemsPerPageChange: (n: number) => void

  // Available shifts for the shift filter dropdown
  availableShifts: WorkingShift[]
  selectedShiftIds: string[]
  showShiftDropdown: boolean
  shiftDropdownRef: React.RefObject<HTMLDivElement | null>
  onShiftFilterToggle: () => void
  onShiftSelect: (shiftId: string) => void
  onShiftClear: () => void

  // Pagination
  currentPage: number
  totalPages: number
  totalItems: number
  onPageChange: (page: number) => void
}

/** Truncate remarks helper */
function truncateRemarks(text: string | null, maxChars = 20): { display: string; isTruncated: boolean } {
  if (!text) return { display: '-', isTruncated: false }
  if (text.length <= maxChars) return { display: text, isTruncated: false }
  return { display: text.slice(0, maxChars) + '...', isTruncated: true }
}

/** Format date string for display */
function formatRecordDate(dateStr: string): string {
  const dateObj = new Date(dateStr)
  if (isNaN(dateObj.getTime())) return dateStr
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** Check if date is today */
function isToday(dateStr: string): boolean {
  const todayStr = new Date().toISOString().split('T')[0]
  return dateStr === todayStr
}

/**
 * Team/Org/HR attendance records table showing attendance display records
 * with stat summary cards above it.
 */
export default function AttendanceRecordsTable({
  paginatedRecords,
  filteredRecords,
  totalRecordsCount,
  isDateRangeActive,
  totalEmployees,
  todayPresent,
  todayAbsent,
  todayOnLeave,
  todayLate,
  cardOrder,
  draggedIndex,
  dragOverIndex,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  selectedStatusFilter,
  onStatusFilterChange,
  itemsPerPage,
  isPaginating,
  onItemsPerPageChange,
  availableShifts,
  selectedShiftIds,
  showShiftDropdown,
  shiftDropdownRef,
  onShiftFilterToggle,
  onShiftSelect,
  onShiftClear,
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
}: AttendanceRecordsTableProps) {
  const navigate = useNavigate()

  return (
    <>
      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-6 mb-6">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'total':
              return (
                <StatCard
                  key={key}
                  title={isDateRangeActive ? 'Employees in Scope' : 'Total Employees'}
                  value={totalEmployees}
                  icon="fas fa-users"
                  variant="primary"
                  onClick={() => onStatusFilterChange('all')}
                  draggable={true}
                  onDragStart={(e) => onDragStart(e, index)}
                  onDragOver={(e) => onDragOver(e, index)}
                  onDragEnd={onDragEnd}
                  onDrop={(e) => onDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'present':
              return (
                <StatCard
                  key={key}
                  title={isDateRangeActive ? 'Present Records' : 'Today Present'}
                  value={todayPresent}
                  icon="fas fa-check-circle"
                  variant="success"
                  onClick={() =>
                    onStatusFilterChange(selectedStatusFilter === 'present' ? 'all' : 'present')
                  }
                  isActive={selectedStatusFilter === 'present'}
                  draggable={true}
                  onDragStart={(e) => onDragStart(e, index)}
                  onDragOver={(e) => onDragOver(e, index)}
                  onDragEnd={onDragEnd}
                  onDrop={(e) => onDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'absent':
              return (
                <StatCard
                  key={key}
                  title={isDateRangeActive ? 'Absent Records' : 'Today Absent'}
                  value={todayAbsent}
                  icon="fas fa-times-circle"
                  variant="error"
                  onClick={() =>
                    onStatusFilterChange(selectedStatusFilter === 'absent' ? 'all' : 'absent')
                  }
                  isActive={selectedStatusFilter === 'absent'}
                  draggable={true}
                  onDragStart={(e) => onDragStart(e, index)}
                  onDragOver={(e) => onDragOver(e, index)}
                  onDragEnd={onDragEnd}
                  onDrop={(e) => onDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'leave':
              return (
                <StatCard
                  key={key}
                  title={isDateRangeActive ? 'Leave Records' : 'On Leave Today'}
                  value={todayOnLeave}
                  icon="fas fa-calendar-times"
                  variant="warning"
                  onClick={() =>
                    onStatusFilterChange(selectedStatusFilter === 'on_leave' ? 'all' : 'on_leave')
                  }
                  isActive={selectedStatusFilter === 'on_leave'}
                  draggable={true}
                  onDragStart={(e) => onDragStart(e, index)}
                  onDragOver={(e) => onDragOver(e, index)}
                  onDragEnd={onDragEnd}
                  onDrop={(e) => onDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'late':
              return (
                <StatCard
                  key={key}
                  title={isDateRangeActive ? 'Late Records' : 'Today Late'}
                  value={todayLate}
                  icon="fas fa-clock"
                  variant="error"
                  onClick={() =>
                    onStatusFilterChange(selectedStatusFilter === 'late' ? 'all' : 'late')
                  }
                  isActive={selectedStatusFilter === 'late'}
                  draggable={true}
                  onDragStart={(e) => onDragStart(e, index)}
                  onDragOver={(e) => onDragOver(e, index)}
                  onDragEnd={onDragEnd}
                  onDrop={(e) => onDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            default:
              return null
          }
        })}
      </div>

      {/* Attendance Records Table Card */}
      <div className="bg-background-secondary p-2.5 sm:p-6 rounded-xl sm:rounded-lg shadow-sm sm:shadow-lg border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-3 sm:mb-4">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-lg font-bold text-neutral-900">Attendance Records</h2>
                {totalRecordsCount > 0 && (
                  <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 bg-primary/10 text-primary rounded-full">
                    {filteredRecords.length}
                  </span>
                )}
              </div>
              {totalRecordsCount > 0 && (
                <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5 hidden sm:block">
                  Showing {filteredRecords.length} of {totalRecordsCount} {isDateRangeActive ? 'record' : 'employee'}
                  {totalRecordsCount !== 1 ? 's' : ''}
                </p>
              )}
            </div>
          </div>

          {totalRecordsCount > 0 && (
            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3">
              {/* Items per page selector */}
              <div className="flex items-center space-x-1.5 sm:space-x-2 bg-primary/5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-primary/10">
                <label className="text-[11px] sm:text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <i className="fas fa-list-ul text-primary text-[10px] sm:text-xs"></i>
                  <span className="text-[11px] sm:text-xs">Show:</span>
                </label>
                <select
                  value={itemsPerPage}
                  onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
                  disabled={isPaginating}
                  className="px-1.5 py-0.5 bg-white border border-primary/30 rounded text-xs font-medium text-neutral-800 shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary h-7 sm:h-8"
                >
                  <option value={10}>10 items</option>
                  <option value={20}>20 items</option>
                  <option value={50}>50 items</option>
                  <option value={100}>100 items</option>
                </select>
              </div>

              {/* Shift filter dropdown */}
              {availableShifts.length > 0 && (
                <div className="relative" ref={shiftDropdownRef}>
                  <button
                    onClick={onShiftFilterToggle}
                    className={`inline-flex items-center px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 border h-7 sm:h-8 ${
                      selectedShiftIds.length > 0
                        ? 'bg-primary/10 text-primary border-primary'
                        : 'bg-white text-primary border-primary/40 hover:border-primary hover:text-primary'
                    }`}
                  >
                    <i className="fas fa-business-time mr-1 sm:mr-1.5 text-xs"></i>
                    Shifts
                    {selectedShiftIds.length > 0 && (
                      <span className="ml-1 sm:ml-1.5 bg-primary text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                        {selectedShiftIds.length}
                      </span>
                    )}
                    <i
                      className={`fas fa-chevron-down ml-1 sm:ml-1.5 text-[10px] transition-transform duration-200 ${
                        showShiftDropdown ? 'rotate-180' : ''
                      }`}
                    ></i>
                  </button>

                  {showShiftDropdown && (
                    <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-neutral-200 rounded-xl shadow-xl z-50 overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100 bg-neutral-50">
                        <span className="text-sm font-semibold text-neutral-700">Filter by Shift</span>
                        {selectedShiftIds.length > 0 && (
                          <button
                            onClick={onShiftClear}
                            className="text-xs text-error hover:text-error/80 font-medium transition-colors"
                          >
                            Clear all
                          </button>
                        )}
                      </div>

                      <div className="max-h-60 overflow-y-auto py-1">
                        {/* Unassigned option */}
                        <label className="flex items-center gap-3 px-4 py-2.5 hover:bg-primary/5 cursor-pointer transition-colors">
                          <input
                            type="checkbox"
                            checked={selectedShiftIds.includes('__unassigned__')}
                            onChange={() => onShiftSelect('__unassigned__')}
                            className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary/50 cursor-pointer"
                          />
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 bg-neutral-400 rounded-full"></span>
                            <span className="text-sm text-neutral-600 italic">Unassigned</span>
                          </div>
                        </label>

                        {availableShifts.map((shift) => (
                          <label
                            key={shift.id}
                            className="flex items-center gap-3 px-4 py-2.5 hover:bg-primary/5 cursor-pointer transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={selectedShiftIds.includes(shift.id)}
                              onChange={() => onShiftSelect(shift.id)}
                              className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary/50 cursor-pointer"
                            />
                            <div className="flex flex-col">
                              <span className="text-sm font-medium text-neutral-800">
                                {shift.shift_name}
                              </span>
                              <span className="text-xs text-neutral-500">
                                {(() => {
                                  const [h, m] = shift.start_time.split(':')
                                  const hr = parseInt(h ?? '0', 10)
                                  const ampm = hr >= 12 ? 'PM' : 'AM'
                                  const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                                  return `${dh}:${m ?? '00'} ${ampm}`
                                })()} –{' '}
                                {(() => {
                                  const [h, m] = shift.end_time.split(':')
                                  const hr = parseInt(h ?? '0', 10)
                                  const ampm = hr >= 12 ? 'PM' : 'AM'
                                  const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                                  return `${dh}:${m ?? '00'} ${ampm}`
                                })()}
                              </span>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {filteredRecords.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-users text-neutral-400 text-2xl"></i>
            </div>
            <p className="text-neutral-600 text-lg mb-2">No {isDateRangeActive ? 'records' : 'employees'} found</p>
            {totalRecordsCount > 0 && (
              <p className="text-sm text-neutral-500">Try adjusting your filters or search terms</p>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table (md+) */}
            <div
              className="hidden md:block overflow-x-auto -mx-6 px-6"
              style={{ WebkitOverflowScrolling: 'touch', scrollbarWidth: 'thin' }}
              onTouchStart={(e) => {
                const target = e.currentTarget
                const startX = e.touches[0].clientX
                const scrollLeft = target.scrollLeft

                const onTouchMove = (moveEvent: TouchEvent) => {
                  const x = moveEvent.touches[0].clientX
                  const walk = (startX - x) * 2
                  target.scrollLeft = scrollLeft + walk
                }

                const onTouchEnd = () => {
                  document.removeEventListener('touchmove', onTouchMove)
                  document.removeEventListener('touchend', onTouchEnd)
                }

                document.addEventListener('touchmove', onTouchMove, { passive: false })
                document.addEventListener('touchend', onTouchEnd)
              }}
            >
              <table className="w-full min-w-[900px]">
                <thead>
                  <tr className="border-b-2 border-neutral-300 bg-neutral-50">
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Employee
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Date
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Check In
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Check Out
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Work Hours
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Status
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Remarks
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Source
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRecords.map((record, index) => {
                    const employee = record.employee
                    const isLate = record.isLate
                    const rowBgColor = record.status !== 'absent' && record.status !== 'no_attendance'
                      ? 'bg-success/5'
                      : index % 2 === 0
                        ? 'bg-white'
                        : 'bg-neutral-50/50'

                    return (
                      <tr
                        key={record.id}
                        onClick={() => navigate(`/hrms/attendance/employee/${employee.id}`)}
                        className={`border-b border-neutral-200 hover:bg-primary/5 transition-colors cursor-pointer ${rowBgColor}`}
                      >
                        <td className="py-4 px-5">
                          <div className="flex items-center min-w-[180px]">
                            {employee?.profile_image ? (
                              <img
                                src={employee.profile_image}
                                alt={employee.name}
                                className="w-10 h-10 rounded-full mr-3 object-cover flex-shrink-0"
                                onError={(e) => {
                                  const target = e.target as HTMLImageElement
                                  target.style.display = 'none'
                                }}
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mr-3 flex-shrink-0">
                                <i className="fas fa-user text-primary text-sm"></i>
                              </div>
                            )}
                            <div className="min-w-0">
                              <span className="font-semibold text-neutral-900 block truncate">
                                {employee?.name || 'Unknown'}
                              </span>
                              {employee?.employee_id && (
                                <span className="text-xs text-primary truncate block font-medium">
                                  ID: {employee.employee_id}
                                </span>
                              )}
                              {employee?.email && (
                                <span className="text-xs text-neutral-500 truncate block">
                                  {employee.email}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          <div>
                            <div className="font-medium text-neutral-900 text-sm">
                              {formatRecordDate(record.date)}
                            </div>
                            {isToday(record.date) && (
                              <span className="text-xs text-primary font-medium">Today</span>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          {record.check_in_time ? (
                            <span
                              className={`font-semibold text-sm ${isLate ? 'text-error' : 'text-neutral-900'}`}
                            >
                              {new Date(record.check_in_time).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}
                              {isLate && (
                                <span className="ml-1 text-xs text-error font-normal">(Late)</span>
                              )}
                            </span>
                          ) : (
                            <span className="text-neutral-400 italic text-sm">Not checked in</span>
                          )}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          {record.check_out_time ? (
                            <span className="font-semibold text-neutral-900 text-sm">
                              {new Date(record.check_out_time).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </span>
                          ) : (
                            <span className="text-neutral-400 italic text-sm">Not checked out</span>
                          )}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          {record.total_work_hours ? (
                            <span className="font-bold text-primary text-sm">
                              {record.total_work_hours.toFixed(1)}h
                            </span>
                          ) : (
                            <span className="text-neutral-400 text-sm">-</span>
                          )}
                        </td>
                        <td className="py-4 px-5 capitalize whitespace-nowrap">
                          {record.status !== 'no_attendance' ? (
                            <span
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-block ${
                                record.status === 'present'
                                  ? 'bg-success/10 text-success'
                                  : record.status === 'absent'
                                    ? 'bg-error/10 text-error'
                                    : record.status === 'on_leave'
                                      ? 'bg-warning/10 text-warning'
                                      : 'bg-info/10 text-info'
                              }`}
                            >
                              {record.status.replace('_', ' ')}
                            </span>
                          ) : (
                            <span className="px-3 py-1.5 rounded-md text-xs font-semibold bg-neutral-100 text-neutral-500 inline-block">
                              No attendance
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium px-2 py-1 rounded-lg ${
                              record.remarks?.includes('Early')
                                ? 'bg-success/10 text-success'
                                : record.remarks?.includes('Late')
                                  ? 'bg-error/10 text-error'
                                  : record.remarks?.includes('On Time')
                                    ? 'bg-info/10 text-info'
                                    : 'text-neutral-600'
                            }`}
                            title={record.remarks || ''}
                          >
                            {truncateRemarks(record.remarks).display}
                          </span>
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          {record.attendance_source ? (
                            <div className="flex items-center">
                              <i
                                className={`fas ${
                                  record.attendance_source === 'biometric'
                                    ? 'fa-fingerprint'
                                    : record.attendance_source === 'mobile_app'
                                      ? 'fa-mobile-alt'
                                      : 'fa-edit'
                                } text-neutral-500 mr-2 text-sm`}
                              ></i>
                              <span className="text-xs text-neutral-600 capitalize">
                                {record.attendance_source.replace('_', ' ')}
                              </span>
                            </div>
                          ) : (
                            <span className="text-sm text-neutral-400">-</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-2">
              {paginatedRecords.map((record) => {
                const employee = record.employee
                const isLate = record.isLate

                return (
                  <div
                    key={`mob-rec-${record.id}`}
                    onClick={() => navigate(`/hrms/attendance/employee/${employee.id}`)}
                    className="p-2.5 bg-white rounded-xl border border-neutral-200/90 shadow-2xs hover:border-primary/40 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    {/* Header: Employee Info + Status Badge */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center min-w-0 flex-1">
                        {employee?.profile_image ? (
                          <img
                            src={employee.profile_image}
                            alt={employee.name}
                            className="w-7 h-7 rounded-full mr-2 object-cover flex-shrink-0 border border-neutral-200"
                            onError={(e) => {
                              const target = e.target as HTMLImageElement
                              target.style.display = 'none'
                            }}
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mr-2 flex-shrink-0">
                            <i className="fas fa-user text-primary text-[10px]"></i>
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-neutral-900 text-xs truncate">
                            {employee?.name || 'Unknown'}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-neutral-500 truncate">
                            {employee?.employee_id && (
                              <span className="text-primary font-medium shrink-0">ID: {employee.employee_id}</span>
                            )}
                            {employee?.email && (
                              <span className="truncate">{employee.email}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize shrink-0 tracking-tight ${
                          record.status === 'present'
                            ? 'bg-success/15 text-success'
                            : record.status === 'absent'
                            ? 'bg-error/15 text-error'
                            : record.status === 'on_leave'
                            ? 'bg-warning/15 text-warning'
                            : record.status === 'no_attendance'
                            ? 'bg-neutral-100 text-neutral-500'
                            : 'bg-info/15 text-info'
                        }`}
                      >
                        {record.status === 'no_attendance' ? 'No attendance' : record.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* 3-column pill: Check In / Check Out / Hours */}
                    <dl className="grid grid-cols-3 gap-1 py-1.5 px-2 bg-neutral-50 rounded-lg border border-neutral-100 text-center text-xs">
                      <div>
                        <dt className="text-neutral-400 text-[9px] uppercase font-bold tracking-wider">In</dt>
                        <dd className="text-[11px] mt-0.5">
                          {record.check_in_time ? (
                            <span className={`font-semibold ${isLate ? 'text-error' : 'text-neutral-800'}`}>
                              {new Date(record.check_in_time).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}
                              {isLate && <span className="ml-0.5 text-[9px] text-error font-bold">(L)</span>}
                            </span>
                          ) : (
                            <span className="text-neutral-400 italic text-[10px]">-</span>
                          )}
                        </dd>
                      </div>
                      <div className="border-x border-neutral-200/60">
                        <dt className="text-neutral-400 text-[9px] uppercase font-bold tracking-wider">Out</dt>
                        <dd className="text-[11px] mt-0.5">
                          {record.check_out_time ? (
                            <span className="font-semibold text-neutral-800">
                              {new Date(record.check_out_time).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </span>
                          ) : (
                            <span className="text-neutral-400 italic text-[10px]">-</span>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-neutral-400 text-[9px] uppercase font-bold tracking-wider">Hours</dt>
                        <dd className="text-[11px] mt-0.5">
                          {record.total_work_hours ? (
                            <span className="font-bold text-primary">{record.total_work_hours.toFixed(1)}h</span>
                          ) : (
                            <span className="text-neutral-400 text-[10px]">-</span>
                          )}
                        </dd>
                      </div>
                    </dl>

                    {/* Footer: Date + Source + Remarks + Chevron */}
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-neutral-500">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="font-medium text-neutral-700 shrink-0">
                          {formatRecordDate(record.date)}
                        </span>
                        {isToday(record.date) && (
                          <span className="px-1.5 py-0.2 text-[9px] font-bold text-primary bg-primary/10 rounded shrink-0">
                            Today
                          </span>
                        )}
                        {record.remarks && (
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-medium truncate max-w-[110px] ${
                              record.remarks?.includes('Early')
                                ? 'bg-success/10 text-success'
                                : record.remarks?.includes('Late')
                                ? 'bg-error/10 text-error'
                                : record.remarks?.includes('On Time')
                                ? 'bg-info/10 text-info'
                                : 'text-neutral-600 bg-neutral-100'
                            }`}
                          >
                            {truncateRemarks(record.remarks, 15).display}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {record.attendance_source && (
                          <span className="flex items-center gap-1 text-[10px] text-neutral-400 capitalize">
                            <i
                              className={`fas ${
                                record.attendance_source === 'biometric'
                                  ? 'fa-fingerprint'
                                  : record.attendance_source === 'mobile_app'
                                  ? 'fa-mobile-alt'
                                  : 'fa-edit'
                              } text-[9px]`}
                            ></i>
                            <span className="hidden sm:inline">{record.attendance_source.replace('_', ' ')}</span>
                          </span>
                        )}
                        <i className="fas fa-chevron-right text-[9px] text-neutral-300"></i>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}

        {/* Pagination Controls */}
        {totalItems > 0 && (
          <div className="px-3 sm:px-6 py-3 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-1 sm:space-x-2">
                <button
                  onClick={() => onPageChange(1)}
                  disabled={currentPage === 1 || isPaginating}
                  className="hidden sm:inline-flex px-2.5 py-1 text-xs sm:text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-double-left mr-1"></i>
                  First
                </button>
                <button
                  onClick={() => onPageChange(Math.max(currentPage - 1, 1))}
                  disabled={currentPage === 1 || isPaginating}
                  className="px-2.5 py-1 text-xs sm:text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-left sm:mr-1"></i>
                  <span className="hidden sm:inline">Previous</span>
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-xs sm:text-sm text-neutral-600 font-medium">
                  Page {currentPage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center space-x-1 sm:space-x-2">
                <button
                  onClick={() => onPageChange(Math.min(currentPage + 1, totalPages))}
                  disabled={currentPage === totalPages || isPaginating}
                  className="px-2.5 py-1 text-xs sm:text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <span className="hidden sm:inline">Next</span>
                  <i className="fas fa-angle-right sm:ml-1"></i>
                </button>
                <button
                  onClick={() => onPageChange(totalPages)}
                  disabled={currentPage === totalPages || isPaginating}
                  className="hidden sm:inline-flex px-2.5 py-1 text-xs sm:text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Last
                  <i className="fas fa-angle-double-right ml-1"></i>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
