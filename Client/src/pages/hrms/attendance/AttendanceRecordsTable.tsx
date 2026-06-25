import { useNavigate } from 'react-router-dom'
import type { AttendanceRecord, WorkingShift } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import { StatCard } from '../dashboard/components/StatCard'

interface AttendanceRecordsTableProps {
  /** All employees in scope */
  employees: CrmUserProfile[]
  /** Filtered + paginated employees to display */
  paginatedEmployees: CrmUserProfile[]
  /** Filtered employees (for count display) */
  filteredEmployees: CrmUserProfile[]
  /** Today attendance map keyed by user_id */
  employeeTodayAttendance: Map<string, AttendanceRecord>
  /** IDs of employees on leave today */
  todayOnLeaveIds: Set<string>
  /** IDs of employees who are late today */
  todayLateIds: Set<string>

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

/**
 * Team/Org/HR attendance records table showing today's attendance for all employees
 * with stat summary cards above it.
 */
export default function AttendanceRecordsTable({
  employees,
  paginatedEmployees,
  filteredEmployees,
  employeeTodayAttendance,
  todayLateIds,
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
      <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-6">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'total':
              return (
                <StatCard
                  key={key}
                  title="Total Employees"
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
                  title="Today Present"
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
                  title="Today Absent"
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
                  title="On Leave Today"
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
                  title="Today Late"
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
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-neutral-900">Attendance Records</h2>

          {employees.length > 0 && (
            <div className="flex items-center space-x-3">
              <p className="text-sm text-neutral-600">
                Showing {filteredEmployees.length} of {employees.length} employee
                {employees.length !== 1 ? 's' : ''}
              </p>

              {/* Items per page selector */}
              <div className="flex items-center space-x-3 bg-primary/5 px-4 py-2 rounded-lg">
                <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                  <i className="fas fa-list-ul text-primary"></i>
                  Show:
                </label>
                <select
                  value={itemsPerPage}
                  onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
                  disabled={isPaginating}
                  className="px-4 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
                    className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 border-2 ${
                      selectedShiftIds.length > 0
                        ? 'bg-primary/10 text-primary border-primary'
                        : 'bg-white text-primary border-primary hover:border-primary hover:text-primary'
                    }`}
                  >
                    <i className="fas fa-business-time mr-2"></i>
                    Shifts
                    {selectedShiftIds.length > 0 && (
                      <span className="ml-2 bg-primary text-white text-xs px-2 py-0.5 rounded-full font-bold">
                        {selectedShiftIds.length}
                      </span>
                    )}
                    <i
                      className={`fas fa-chevron-down ml-2 text-xs transition-transform duration-200 ${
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

        {filteredEmployees.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-users text-neutral-400 text-2xl"></i>
            </div>
            <p className="text-neutral-600 text-lg mb-2">No employees found</p>
            {employees.length > 0 && (
              <p className="text-sm text-neutral-500">Try adjusting your filters or search terms</p>
            )}
          </div>
        ) : (
          <div
            className="overflow-x-auto -mx-6 px-6"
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
                {paginatedEmployees.map((employee, index) => {
                  const todayRecord = employeeTodayAttendance.get(employee.id)
                  const today = new Date()
                  today.setHours(0, 0, 0, 0)
                  const isLate = todayLateIds.has(employee.id)
                  const rowBgColor = todayRecord
                    ? 'bg-success/5'
                    : index % 2 === 0
                      ? 'bg-white'
                      : 'bg-neutral-50/50'

                  return (
                    <tr
                      key={employee.id}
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
                            {today.toLocaleDateString('en-US', {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </div>
                          <span className="text-xs text-primary font-medium">Today</span>
                        </div>
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap">
                        {todayRecord?.check_in_time ? (
                          <span
                            className={`font-semibold text-sm ${isLate ? 'text-error' : 'text-neutral-900'}`}
                          >
                            {new Date(todayRecord.check_in_time).toLocaleTimeString('en-US', {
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
                        {todayRecord?.check_out_time ? (
                          <span className="font-semibold text-neutral-900 text-sm">
                            {new Date(todayRecord.check_out_time).toLocaleTimeString('en-US', {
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
                        {todayRecord?.total_work_hours ? (
                          <span className="font-bold text-primary text-sm">
                            {todayRecord.total_work_hours.toFixed(1)}h
                          </span>
                        ) : (
                          <span className="text-neutral-400 text-sm">-</span>
                        )}
                      </td>
                      <td className="py-4 px-5 capitalize whitespace-nowrap">
                        {todayRecord ? (
                          <span
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-block ${
                              todayRecord.status === 'present'
                                ? 'bg-success/10 text-success'
                                : todayRecord.status === 'absent'
                                  ? 'bg-error/10 text-error'
                                  : todayRecord.status === 'on_leave'
                                    ? 'bg-warning/10 text-warning'
                                    : 'bg-info/10 text-info'
                            }`}
                          >
                            {todayRecord.status.replace('_', ' ')}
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
                            todayRecord?.remarks?.includes('Early')
                              ? 'bg-green-600/10 text-success'
                              : todayRecord?.remarks?.includes('Late')
                                ? 'bg-red-600/10 text-error'
                                : todayRecord?.remarks?.includes('On Time')
                                  ? 'bg-blue-600/10 text-blue-600'
                                  : 'text-neutral-600'
                          }`}
                          title={todayRecord?.remarks || ''}
                        >
                          {truncateRemarks(todayRecord?.remarks || null).display}
                        </span>
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap">
                        {todayRecord ? (
                          <div className="flex items-center">
                            <i
                              className={`fas ${
                                todayRecord.attendance_source === 'biometric'
                                  ? 'fa-fingerprint'
                                  : todayRecord.attendance_source === 'mobile_app'
                                    ? 'fa-mobile-alt'
                                    : 'fa-edit'
                              } text-neutral-500 mr-2 text-sm`}
                            ></i>
                            <span className="text-xs text-neutral-600 capitalize">
                              {todayRecord.attendance_source.replace('_', ' ')}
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
        )}

        {/* Pagination Controls */}
        {totalItems > 0 && (
          <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => onPageChange(1)}
                  disabled={currentPage === 1 || isPaginating}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-double-left mr-1"></i>
                  First
                </button>
                <button
                  onClick={() => onPageChange(Math.max(currentPage - 1, 1))}
                  disabled={currentPage === 1 || isPaginating}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-left mr-1"></i>
                  Previous
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-sm text-neutral-600">
                  Page {currentPage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => onPageChange(Math.min(currentPage + 1, totalPages))}
                  disabled={currentPage === totalPages || isPaginating}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                  <i className="fas fa-angle-right ml-1"></i>
                </button>
                <button
                  onClick={() => onPageChange(totalPages)}
                  disabled={currentPage === totalPages || isPaginating}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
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
