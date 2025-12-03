import React from 'react'
import type { EmployeeProfile, AttendanceRecord, LeaveRequest, EmployeeKPI, Appraisal, HRMSDocument } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'

export default function EmployeeProfileOverview({
  employee,
  employeeData,
  attendanceRecords,
  leaveRequests,
  kpis,
  appraisals,
  documents,
  onManageFeatures,
  canManageFeatures = false,
  canChangeStatus = false,
  onChangeStatus
}: EmployeeProfileOverviewProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 space-y-4">
        {/* Personal Information */}
        {(employee.name || employee.email || employee.phone || employeeData?.date_of_birth) && (
          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-user w-5 h-5 mr-2 text-neutral-600"></i>
              Personal Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {employee.name && (
                <InfoCard
                  icon="fa-user"
                  label="Full Name"
                  value={employee.name}
                  color="primary"
                />
              )}
              {employee.email && (
                <InfoCard
                  icon="fa-envelope"
                  label="Email"
                  value={employee.email}
                  color="info"
                />
              )}
              {employee.phone && (
                <InfoCard
                  icon="fa-phone"
                  label="Phone"
                  value={employee.phone}
                  color="success"
                />
              )}
              {employeeData?.date_of_birth && (
                <InfoCard
                  icon="fa-calendar"
                  label="Date of Birth"
                  value={new Date(employeeData.date_of_birth).toLocaleDateString()}
                  color="warning"
                />
              )}
              {employeeData?.address && (
                <InfoCard
                  icon="fa-map-marker-alt"
                  label="Address"
                  value={employeeData.address}
                  color="neutral"
                />
              )}
              {employeeData?.city && (
                <InfoCard
                  icon="fa-city"
                  label="City"
                  value={employeeData.city}
                  color="neutral"
                />
              )}
              {employeeData?.state && (
                <InfoCard
                  icon="fa-map"
                  label="State"
                  value={employeeData.state}
                  color="neutral"
                />
              )}
              {employeeData?.pincode && (
                <InfoCard
                  icon="fa-mail-bulk"
                  label="PIN Code"
                  value={employeeData.pincode}
                  color="neutral"
                />
              )}
            </div>
          </div>
        )}

        {/* Professional Details */}
        {(employeeData?.employee_id || employeeData?.date_of_joining || employeeData?.department || employeeData?.designation) && (
          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-briefcase w-5 h-5 mr-2 text-neutral-600"></i>
              Professional Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {employeeData?.employee_id && (
                <InfoCard
                  icon="fa-id-badge"
                  label="Employee ID"
                  value={employeeData.employee_id}
                  color="primary"
                />
              )}
              {employeeData?.date_of_joining && (
                <InfoCard
                  icon="fa-calendar-check"
                  label="Date of Joining"
                  value={new Date(employeeData.date_of_joining).toLocaleDateString()}
                  color="success"
                />
              )}
              {employeeData?.department && (
                <InfoCard
                  icon="fa-building"
                  label="Department"
                  value={employeeData.department}
                  color="info"
                />
              )}
              {employeeData?.designation && (
                <InfoCard
                  icon="fa-user-tie"
                  label="Designation"
                  value={employeeData.designation}
                  color="warning"
                />
              )}
              {employeeData?.employment_type && (
                <InfoCard
                  icon="fa-clock"
                  label="Employment Type"
                  value={employeeData.employment_type}
                  color="neutral"
                />
              )}
              {(() => {
                // Keep employment status consistent with main employee.status
                const employmentStatus = employee.status || employeeData?.employment_status
                if (!employmentStatus) {
                  return null
                }

                const statusColor =
                  employmentStatus === 'active'
                    ? 'success'
                    : employmentStatus === 'inactive'
                    ? 'neutral'
                    : 'warning'

                return (
                  <InfoCard
                    icon="fa-check-circle"
                    label="Employment Status"
                    value={employmentStatus}
                    color={statusColor}
                  />
                )
              })()}
            </div>
          </div>
        )}

        {/* Attendance Summary */}
        {attendanceRecords.length > 0 && (
          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-calendar-check w-5 h-5 mr-2 text-neutral-600"></i>
              Recent Attendance
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-neutral-200">
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Date</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check In</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check Out</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Hours</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceRecords.slice(0, 5).map((record) => (
                    <tr key={record.id} className="border-b border-neutral-200">
                      <td className="py-3 px-4">{new Date(record.date).toLocaleDateString()}</td>
                      <td className="py-3 px-4">{new Date(record.check_in_time).toLocaleTimeString()}</td>
                      <td className="py-3 px-4">{record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString() : '-'}</td>
                      <td className="py-3 px-4">{record.total_work_hours || '-'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-1 rounded text-sm ${
                            record.status === 'present'
                              ? 'bg-success/10 text-success'
                              : record.status === 'absent'
                              ? 'bg-error/10 text-error'
                              : 'bg-warning/10 text-warning'
                          }`}
                        >
                          {record.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Sidebar */}
      <div className="space-y-4">
        {/* Employee Details Card */}
        <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
            <i className="fas fa-info-circle w-5 h-5 mr-2 text-neutral-600"></i>
            Employee Details
          </h2>
          <div className="space-y-3">
            <InfoField 
              label="Role" 
              value={
                <div className="flex flex-col gap-1">
                  <span className="capitalize">{employee.role}</span>
                  {employee.role === 'other' && employee.profile_type && (
                    <span className="px-2 py-1 bg-neutral-100 text-neutral-700 rounded text-xs inline-block w-fit">
                      {employee.profile_type}
                    </span>
                  )}
                </div>
              } 
            />
            <InfoField
              label="Status"
              value={
                <div className="flex items-center gap-3">
                  <span
                    className={`px-2 py-1 rounded text-sm ${
                      employee.status === 'active'
                        ? 'bg-success/10 text-success'
                        : employee.status === 'inactive'
                        ? 'bg-neutral-200 text-neutral-600'
                        : 'bg-error/10 text-error'
                    }`}
                  >
                    {employee.status || 'active'}
                  </span>
                  {canChangeStatus && onChangeStatus && (
                    <button
                      type="button"
                      onClick={onChangeStatus}
                      className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 transition-colors"
                    >
                      <i className="fas fa-exchange-alt mr-1" />
                      Change
                    </button>
                  )}
                </div>
              }
            />
            {employeeData?.salary && (
              <InfoField label="Salary" value={`₹${employeeData.salary}`} />
            )}
            {employee.role === 'other' && canManageFeatures && onManageFeatures && (
              <div className="pt-3 border-t border-neutral-200">
                <button
                  onClick={onManageFeatures}
                  className="w-full px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium flex items-center justify-center"
                >
                  <i className="fas fa-cog mr-2"></i>
                  Manage Features Access
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Leave Summary */}
        {leaveRequests.length > 0 && (
          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-calendar-times w-5 h-5 mr-2 text-neutral-600"></i>
              Recent Leaves
            </h2>
            <div className="space-y-3">
              {leaveRequests.slice(0, 3).map((request) => (
                <div key={request.id} className="border-b border-neutral-200 pb-3 last:border-0 last:pb-0">
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-medium text-neutral-900 text-sm">
                      {request.leave_type?.name || 'Leave'}
                    </span>
                    <span
                      className={`px-2 py-1 rounded text-xs ${
                        request.status === 'approved'
                          ? 'bg-success/10 text-success'
                          : request.status === 'rejected'
                          ? 'bg-error/10 text-error'
                          : 'bg-warning/10 text-warning'
                      }`}
                    >
                      {request.status}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600">
                    {new Date(request.start_date).toLocaleDateString()} -{' '}
                    {new Date(request.end_date).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Performance Summary */}
        {kpis.length > 0 && (
          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-chart-line w-5 h-5 mr-2 text-neutral-600"></i>
              Performance Summary
            </h2>
            <div className="space-y-3">
              {kpis.slice(0, 3).map((kpi) => (
                <div key={kpi.id} className="border-b border-neutral-200 pb-3 last:border-0 last:pb-0">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-medium text-neutral-900 text-sm">
                      {kpi.kpi_template?.name || 'KPI'}
                    </span>
                    <span className="text-xs text-neutral-600">
                      {kpi.achievement_percentage.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-neutral-200 rounded-full h-2">
                    <div
                      className="bg-primary h-2 rounded-full"
                      style={{ width: `${Math.min(kpi.achievement_percentage, 100)}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function InfoCard({
  icon,
  label,
  value,
  color = 'neutral'
}: {
  icon: string
  label: string
  value: string
  color?: 'primary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'
}) {
  const colorClasses = {
    primary: 'from-primary/5 to-primary/10 border-primary/20',
    success: 'from-success/5 to-success/10 border-success/20',
    info: 'from-info/5 to-info/10 border-info/20',
    warning: 'from-warning/5 to-warning/10 border-warning/20',
    error: 'from-error/5 to-error/10 border-error/20',
    neutral: 'from-neutral-50 to-neutral-100 border-neutral-200'
  }

  return (
    <div className={`bg-gradient-to-br ${colorClasses[color]} rounded-lg p-4 border`}>
      <div className="flex items-center mb-2">
        <i className={`fas ${icon} text-primary mr-2`}></i>
        <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
      </div>
      <p className="text-lg font-semibold text-neutral-900">{value}</p>
    </div>
  )
}

function InfoField({ label, value }: { label: string; value: string | React.ReactNode }) {
  return (
    <div>
      <label className="text-sm font-medium text-neutral-600">{label}</label>
      <div className="text-neutral-900 mt-1">{value}</div>
    </div>
  )
}

type EmployeeProfileOverviewProps = {
  employee: CrmUserProfile
  employeeData: EmployeeProfile | null
  attendanceRecords: AttendanceRecord[]
  leaveRequests: LeaveRequest[]
  kpis: EmployeeKPI[]
  appraisals: Appraisal[]
  documents: HRMSDocument[]
  onManageFeatures?: () => void
  canManageFeatures?: boolean
  canChangeStatus?: boolean
  onChangeStatus?: () => void
}

