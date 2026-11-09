import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import type { HrLeaveRequest } from '@hrms/employees/api/hrManagementService'
import { HrManagementService } from '@hrms/employees/api/hrManagementService'
import { StatCard } from '@shared/components/StatCards'

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected'

export default function HrLeaves() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [leaves, setLeaves] = useState<HrLeaveRequest[]>([])
  const [filter, setFilter] = useState<StatusFilter>('pending')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['totalRequests', 'pending', 'approved', 'rejected'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hr_leaves_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['totalRequests', 'pending', 'approved', 'rejected']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading hr leaves metrics card order:', e)
        }
      }
      setCardOrder(['totalRequests', 'pending', 'approved', 'rejected'])
    }
  }, [profile?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`hr_leaves_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  useEffect(() => {
    if (profileLoading) {
      return
    }
    if (!profile || profile.role !== 'hr') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  useEffect(() => {
    if (!profile || profile.role !== 'hr') {
      return
    }
    let isMounted = true

    const loadLeaves = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await HrManagementService.getHrLeaveRequests()
        if (isMounted) {
          setLeaves(data)
        }
      } catch (err) {
        console.error('Failed to load leave requests:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load leave requests')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void loadLeaves()
    return () => {
      isMounted = false
    }
  }, [profile])

  const filteredLeaves = useMemo(() => {
    if (filter === 'all') {
      return leaves
    }
    return leaves.filter((leave) => leave.status === filter)
  }, [filter, leaves])

  const handleStatusUpdate = async (requestId: string, status: 'approved' | 'rejected') => {
    let reason: string | undefined
    if (status === 'rejected') {
      const { value: rejectionReason } = await Swal.fire({
        title: 'Reject leave request',
        input: 'text',
        inputLabel: 'Reason for rejection',
        inputPlaceholder: 'Enter reason',
        showCancelButton: true,
        confirmButtonColor: '#d3322f'
      })
      if (rejectionReason === undefined) {
        return
      }
      reason = rejectionReason || 'Rejected by HR'
    }

    try {
      setUpdatingId(requestId)
      await HrManagementService.updateLeaveStatus(requestId, { status, reason })
      setLeaves((prev) =>
        prev.map((leave) =>
          leave.id === requestId ? { ...leave, status, rejection_reason: reason ?? null } : leave
        )
      )
      await Swal.fire({
        icon: 'success',
        title: `Request ${status}`,
        confirmButtonColor: '#2d65bc'
      })
    } catch (err) {
      console.error('Failed to update leave status:', err)
      await Swal.fire({
        icon: 'error',
        title: 'Update failed',
        text: err instanceof Error ? err.message : 'Unable to update leave status',
        confirmButtonColor: '#d3322f'
      })
    } finally {
      setUpdatingId(null)
    }
  }

  if (loading || profileLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <p className="text-neutral-600">Loading leave requests...</p>
        </div>
      </div>
    )
  }

  const pendingCount = leaves.filter((leave) => leave.status === 'pending').length
  const approvedCount = leaves.filter((leave) => leave.status === 'approved').length

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-calendar-times text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Leave Approvals</h1>
          <p className="text-neutral-600 text-lg">Review and act on leave requests from your team</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'totalRequests':
              return (
                <StatCard
                  key={key}
                  title="Total Requests"
                  value={leaves.length}
                  icon="fas fa-list"
                  color="primary"
                  minimal={true}
                  isActive={filter === 'all'}
                  onClick={() => setFilter('all')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'pending':
              return (
                <StatCard
                  key={key}
                  title="Pending"
                  value={pendingCount}
                  icon="fas fa-clock"
                  color="warning"
                  minimal={true}
                  isActive={filter === 'pending'}
                  onClick={() => setFilter('pending')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'approved':
              return (
                <StatCard
                  key={key}
                  title="Approved"
                  value={approvedCount}
                  icon="fas fa-check-circle"
                  color="success"
                  minimal={true}
                  isActive={filter === 'approved'}
                  onClick={() => setFilter('approved')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'rejected':
              return (
                <StatCard
                  key={key}
                  title="Rejected"
                  value={leaves.filter((leave) => leave.status === 'rejected').length}
                  icon="fas fa-times-circle"
                  color="error"
                  minimal={true}
                  isActive={filter === 'rejected'}
                  onClick={() => setFilter('rejected')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            default:
              return null
          }
        })}
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="flex flex-wrap gap-3 mb-6">
          {(['all', 'pending', 'approved', 'rejected'] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${filter === status
                ? 'bg-primary text-white border-primary'
                : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                }`}
            >
              {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-error">
            <div className="flex items-center gap-2">
              <i className="fas fa-circle-exclamation"></i>
              <span>{error}</span>
            </div>
          </div>
        )}

        {filteredLeaves.length === 0 ? (
          <div className="text-center py-12 text-neutral-600">
            <i className="fas fa-inbox text-3xl text-neutral-400 mb-3"></i>
            <p>No leave requests under this filter.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredLeaves.map((leave) => (
              <div key={leave.id} className="border border-neutral-200 rounded-lg p-4 shadow-sm">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-lg font-semibold text-neutral-900">
                      {leave.user?.name ?? 'Unknown Employee'}
                    </p>
                    <p className="text-sm text-neutral-500">{leave.user?.email}</p>
                    <p className="text-sm text-neutral-600 mt-1">
                      {leave.leave_types?.name} • {leave.total_days} day(s)
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      {new Date(leave.start_date).toLocaleDateString()} →{' '}
                      {new Date(leave.end_date).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    {leave.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          disabled={updatingId === leave.id}
                          onClick={() => void handleStatusUpdate(leave.id, 'approved')}
                          className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === leave.id}
                          onClick={() => void handleStatusUpdate(leave.id, 'rejected')}
                          className="px-4 py-2 bg-error text-white rounded-lg hover:bg-error-dark transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`px-4 py-2 rounded-lg text-sm font-semibold ${leave.status === 'approved'
                          ? 'bg-success/10 text-success'
                          : leave.status === 'rejected'
                            ? 'bg-error/10 text-error'
                            : 'bg-warning/10 text-warning'
                          }`}
                      >
                        {leave.status}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-sm text-neutral-600 mt-3">
                  <span className="font-semibold text-neutral-800">Reason:</span> {leave.reason}
                </p>
                {leave.rejection_reason && (
                  <p className="text-sm text-error mt-1">
                    <span className="font-semibold">Rejection note:</span> {leave.rejection_reason}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

