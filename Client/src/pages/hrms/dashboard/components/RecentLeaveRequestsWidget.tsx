import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { LeaveRequest } from '../../../../types/hrms'
import Avatar from '../../../../components/Avatar'

interface Props {
  leaveRequests: LeaveRequest[]
  loading?: boolean
  onApprove?: (id: string) => void
  onReject?: (id: string) => void
  canApprove?: boolean
}

const PAGE_SIZE = 5

function getStatusClass(status: string) {
  const s = status?.toLowerCase()
  if (s === 'approved') return 'hrms-status-pill hrms-status-approved'
  if (s === 'rejected') return 'hrms-status-pill hrms-status-rejected'
  return 'hrms-status-pill hrms-status-pending'
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function RecentLeaveRequestsWidget({ leaveRequests, loading, onApprove, onReject, canApprove }: Props) {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [openMenu, setOpenMenu] = useState<string | null>(null)

  const totalPages = Math.max(1, Math.ceil(leaveRequests.length / PAGE_SIZE))
  const safePageData = leaveRequests.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const startEntry = leaveRequests.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const endEntry = Math.min(page * PAGE_SIZE, leaveRequests.length)

  return (
    <div className="hrms-widget overflow-hidden" style={{ padding: 0 }}>
      {/* Header */}
      <div className="hrms-widget-header" style={{ padding: '1rem 1.25rem 0.75rem' }}>
        <span className="hrms-widget-title">
          <span className="hrms-widget-title-icon"><i className="fas fa-file-alt" /></span>
          Recent Leave Requests
        </span>
        <button className="hrms-widget-action" onClick={() => navigate('/hrms/leaves?tab=requests')}>
          View All Requests
        </button>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : leaveRequests.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-neutral-400">
          <i className="fas fa-file-alt text-3xl mb-3 opacity-30" />
          <p className="text-sm">No leave requests found</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="hrms-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Leave Type</th>
                <th>From</th>
                <th>To</th>
                <th>Days</th>
                <th>Status</th>
                <th>Requested On</th>
                {canApprove && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {safePageData.map((req) => (
                <tr key={req.id}>
                  {/* Employee */}
                  <td>
                    <div className="flex items-center gap-2.5 min-w-[150px]">
                      <div className="hrms-avatar">
                        <Avatar
                          name={req.user?.name || 'Employee'}
                          imageSrc={req.user?.profileimage ?? null}
                          size="sm"
                        />
                      </div>
                      <div>
                        <p className="font-semibold text-neutral-800 text-xs leading-tight truncate max-w-[110px]">
                          {req.user?.name || 'Employee'}
                        </p>
                        {req.user?.department && (
                          <p className="text-neutral-400 text-[10px] truncate max-w-[110px]">
                            {req.user.department}
                            {req.user.designation ? ` · ${req.user.designation}` : ''}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Leave type */}
                  <td>
                    <span className="hrms-leave-type-badge">
                      {req.leave_type?.name || '—'}
                    </span>
                  </td>

                  {/* From / To */}
                  <td className="text-neutral-700 text-xs">{req.is_short_leave ? formatDate(req.sl_date) : formatDate(req.start_date)}</td>
                  <td className="text-neutral-700 text-xs">{req.is_short_leave ? formatDate(req.sl_date) : formatDate(req.end_date)}</td>

                  {/* Days */}
                  <td>
                    <span className="text-xs font-semibold text-neutral-800">{req.is_short_leave ? 0.5 : (req.total_days ?? '—')}</span>
                  </td>

                  {/* Status */}
                  <td>
                    <span className={getStatusClass(req.status || 'pending')}>
                      {req.status || 'Pending'}
                    </span>
                  </td>

                  {/* Requested on */}
                  <td className="text-neutral-500 text-xs">{formatDate(req.created_at)}</td>

                  {/* Action */}
                  {canApprove && (
                    <td className="relative">
                      <button
                        className="w-7 h-7 rounded-lg border border-neutral-200 bg-white flex items-center justify-center text-neutral-500 hover:border-primary hover:text-primary transition-colors cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenu(openMenu === req.id ? null : req.id)
                        }}
                      >
                        <i className="fas fa-ellipsis-v text-xs" />
                      </button>

                      {openMenu === req.id && (
                        <div
                          className="absolute right-0 top-8 z-50 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 min-w-[130px]"
                          onMouseLeave={() => setOpenMenu(null)}
                        >
                          {req.status === 'pending' && onApprove && (
                            <button
                              className="w-full text-left px-4 py-2 text-xs font-semibold text-success hover:bg-success-light transition-colors"
                              onClick={() => { onApprove(req.id); setOpenMenu(null) }}
                            >
                              <i className="fas fa-check mr-2" />Approve
                            </button>
                          )}
                          {req.status === 'pending' && onReject && (
                            <button
                              className="w-full text-left px-4 py-2 text-xs font-semibold text-error hover:bg-error-light transition-colors"
                              onClick={() => { onReject(req.id); setOpenMenu(null) }}
                            >
                              <i className="fas fa-times mr-2" />Reject
                            </button>
                          )}
                          <button
                            className="w-full text-left px-4 py-2 text-xs text-neutral-600 hover:bg-neutral-50 transition-colors"
                            onClick={() => { navigate('/hrms/leaves?tab=requests'); setOpenMenu(null) }}
                          >
                            <i className="fas fa-eye mr-2" />View Detail
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {leaveRequests.length > 0 && (
        <div className="hrms-pagination">
          <span>Showing {startEntry} to {endEntry} of {leaveRequests.length} entries</span>
          <div className="flex items-center gap-1">
            <button
              className="hrms-pagination-btn"
              disabled={page === 1}
              onClick={() => setPage(p => p - 1)}
            >
              <i className="fas fa-chevron-left text-[10px]" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
              <button
                key={p}
                className={`hrms-pagination-btn ${p === page ? 'active' : ''}`}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            ))}
            <button
              className="hrms-pagination-btn"
              disabled={page === totalPages}
              onClick={() => setPage(p => p + 1)}
            >
              <i className="fas fa-chevron-right text-[10px]" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
