import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import type { HrAttendanceRecord } from '../../services/hrManagementService'
import { HrManagementService } from '../../services/hrManagementService'

interface DateRange {
  startDate: string
  endDate: string
}

const defaultRange = (): DateRange => {
  const end = new Date()
  const start = new Date(end.getTime() - 6 * 24 * 60 * 60 * 1000)
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10)
  }
}

export default function HrAttendance() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [records, setRecords] = useState<HrAttendanceRecord[]>([])
  const [range, setRange] = useState<DateRange>(defaultRange)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (profileLoading) {
      return
    }
    if (!profile || profile.role !== 'hr') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  const loadAttendance = useCallback(async (nextRange?: DateRange) => {
    setLoading(true)
    setError(null)
    try {
      const response = await HrManagementService.getHrAttendance(nextRange)
      setRecords(response)
    } catch (err) {
      console.error('Failed to load attendance:', err)
      setError(err instanceof Error ? err.message : 'Failed to load attendance records')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!profile || profile.role !== 'hr') {
      return
    }
    void loadAttendance(range)
  }, [profile, range, loadAttendance])

  const handleRangeChange = (field: keyof DateRange, value: string) => {
    setRange((prev) => ({ ...prev, [field]: value }))
  }

  const handleApplyFilters = () => {
    void loadAttendance(range)
  }

  if (loading || profileLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <p className="text-neutral-600">Loading attendance...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-calendar-check text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Attendance Monitor</h1>
          <p className="text-neutral-600 text-lg">Track punctuality for every assigned employee</p>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="text-sm font-semibold text-neutral-700 mb-1 block">Start date</label>
            <input
              type="date"
              value={range.startDate}
              onChange={(event) => handleRangeChange('startDate', event.target.value)}
              className="w-full border border-neutral-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-neutral-700 mb-1 block">End date</label>
            <input
              type="date"
              value={range.endDate}
              onChange={(event) => handleRangeChange('endDate', event.target.value)}
              className="w-full border border-neutral-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleApplyFilters}
              className="w-full bg-primary text-white rounded-lg px-4 py-2 font-semibold hover:bg-primary-dark transition-colors cursor-pointer"
            >
              Apply Filter
            </button>
          </div>
        </div>
        {error && (
          <div className="mt-4 rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-error">
            <div className="flex items-center gap-2">
              <i className="fas fa-triangle-exclamation"></i>
              <span>{error}</span>
            </div>
          </div>
        )}
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {records.length === 0 ? (
          <div className="text-center py-12 text-neutral-600">
            <i className="fas fa-file-circle-question text-3xl text-neutral-400 mb-3"></i>
            <p>No attendance records for the selected range.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-neutral-500 border-b text-xs uppercase tracking-wide">
                  <th className="py-3">Employee</th>
                  <th className="py-3">Date</th>
                  <th className="py-3">Status</th>
                  <th className="py-3">Check-in</th>
                  <th className="py-3">Check-out</th>
                  <th className="py-3">Hours</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id} className="border-b last:border-b-0">
                    <td className="py-3">
                      <div className="font-semibold text-neutral-900">{record.user?.name}</div>
                      <div className="text-xs text-neutral-500">{record.user?.email}</div>
                    </td>
                    <td className="py-3 text-neutral-700">
                      {new Date(record.date).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${record.status === 'present'
                            ? 'bg-success/10 text-success'
                            : record.status === 'absent'
                              ? 'bg-error/10 text-error'
                              : 'bg-warning/10 text-warning'
                          }`}
                      >
                        {record.status}
                      </span>
                    </td>
                    <td className="py-3 text-neutral-700">
                      {record.check_in_time ? new Date(record.check_in_time).toLocaleTimeString() : '—'}
                    </td>
                    <td className="py-3 text-neutral-700">
                      {record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString() : '—'}
                    </td>
                    <td className="py-3 text-neutral-700">
                      {record.total_work_hours ? `${record.total_work_hours} hrs` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

