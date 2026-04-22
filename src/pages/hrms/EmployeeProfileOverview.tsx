import React, { useState, useEffect } from 'react'
import type { EmployeeProfile, AttendanceRecord, LeaveRequest, EmployeeKPI, Appraisal, HRMSDocument, WorkingShift, WorkingDayPlan } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import { ShiftService } from '../../services/shiftService'
import { WorkingDayPlanService, DAY_LABELS } from '../../services/workingDayPlanService'
import Swal from 'sweetalert2'
import { hashPassword, generateTempPassword } from '../../utils/hash'
import { supabase } from '../../../supabase/lib/supabase'

const { previewDocument } = await import('../../utils/documentPreview');

export default function EmployeeProfileOverview({
  employee,
  employeeData,
  attendanceRecords,
  leaveRequests,
  kpis,
  appraisals: _appraisals,
  documents,
  onManageFeatures,
  canManageFeatures = false,
  canChangeStatus = false,
  onChangeStatus,
  shifts = [],
  canManageShifts = false,
  reportingManager,
  availableManagers = [],
  canManageManagers = false,
  onUpdateManager,
  onTransfer,
  viewerProfile,
  workingDayPlans = [],
  canManageWorkingDays = false
}: EmployeeProfileOverviewProps) {
  const handleDocumentPreview = async (doc: HRMSDocument) => {
    let url = ''
    if (doc.file_path && doc.file_path.startsWith('http')) {
      url = doc.file_path
    } else if (doc.file_data) {
      url = `data:${doc.mime_type};base64,${doc.file_data}`
    }

    if (url) {
      await previewDocument(url, doc.mime_type, doc.title || doc.file_name || 'Document Prefix');
    }
  }

  const handleDocumentDownload = async (doc: HRMSDocument) => {
    let url = ''
    if (doc.file_path && doc.file_path.startsWith('http')) {
      url = doc.file_path
    } else if (doc.file_data) {
      url = `data:${doc.mime_type};base64,${doc.file_data}`
    }

    if (url) {
      try {
        const response = await fetch(url)
        if (!response.ok) throw new Error('Network response was not ok')
        const blob = await response.blob()
        const objectUrl = window.URL.createObjectURL(blob)
        let fileName = doc.title || doc.file_name || 'document'
        if (doc.file_name || doc.file_path) {
          const sourceName = doc.file_path || doc.file_name || ''
          const extMatch = sourceName.match(/\.([a-zA-Z0-9]+)$/)
          if (extMatch && !fileName.toLowerCase().endsWith(`.${extMatch[1].toLowerCase()}`)) {
            fileName += `.${extMatch[1]}`
          }
        }

        const link = document.createElement('a')
        link.href = objectUrl
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(objectUrl)
      } catch (error) {
        console.error('Download failed via fetch, falling back to direct link:', error)
        // Fallback for CORS issues or other fetch failures
        let fileName = doc.title || doc.file_name || 'document'
        if (doc.file_name || doc.file_path) {
          const sourceName = doc.file_path || doc.file_name || ''
          const extMatch = sourceName.match(/\.([a-zA-Z0-9]+)$/)
          if (extMatch && !fileName.toLowerCase().endsWith(`.${extMatch[1].toLowerCase()}`)) {
            fileName += `.${extMatch[1]}`
          }
        }
        const link = document.createElement('a')
        link.href = url
        link.target = '_blank'
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      }
    }
  }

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
              {(employeeData?.designation || employee.profile_type) && (
                <InfoCard
                  icon="fa-user-tie"
                  label="Designation"
                  value={employeeData?.designation || employee.profile_type || ''}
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
                      <td className="py-3 px-4">{record.check_in_time ? new Date(record.check_in_time).toLocaleTimeString() : <span className="text-warning italic text-sm">Not checked in</span>}</td>
                      <td className="py-3 px-4">{record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString() : '-'}</td>
                      <td className="py-3 px-4">{record.total_work_hours || '-'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-1 rounded text-sm ${record.status === 'present'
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
                    className={`px-2 py-1 rounded text-sm ${employee.status === 'active'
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
            {reportingManager && (
              <InfoField
                label="Reporting Manager"
                value={
                  <div className="flex items-center gap-2">
                    {reportingManager.profile_image && (
                      <img src={reportingManager.profile_image} alt="" className="w-5 h-5 rounded-full object-cover" />
                    )}
                    <span className="text-sm font-medium">{reportingManager.name}</span>
                  </div>
                }
              />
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

        {/* Manager Assignment */}
        <ManagerSection
          reportingManager={reportingManager}
          availableManagers={availableManagers}
          canManageManagers={canManageManagers}
          onUpdateManager={onUpdateManager}
          onTransfer={onTransfer}
        />
        {/* Shift & Working Days Assignment (not shown for Org/Admin profiles) */}
        {employee.role !== 'organization' && employee.role !== 'administrator' && (
          <>
            <ShiftSection
              employee={employee}
              shifts={shifts}
              canManageShifts={canManageShifts}
              viewerProfile={viewerProfile}
            />

            <WorkingDaysSection
              employee={employee}
              plans={workingDayPlans}
              canManage={canManageWorkingDays}
              viewerProfile={viewerProfile}
            />
          </>
        )}

        {/* Documents */}
        {documents.length > 0 && (
          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-file-alt w-5 h-5 mr-2 text-neutral-600"></i>
              Documents
            </h2>
            <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
              {documents.map((doc) => (
                <div 
                  key={doc.id} 
                  onClick={() => handleDocumentPreview(doc)}
                  className="flex items-center justify-between p-3 bg-white rounded border border-neutral-200 hover:border-primary/50 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center space-x-3 overflow-hidden">
                    <div className="w-8 h-8 rounded bg-neutral-100 flex items-center justify-center flex-shrink-0 text-neutral-500">
                      <i className={`fas ${doc.mime_type?.includes('pdf') ? 'fa-file-pdf text-error' :
                        doc.mime_type?.includes('image') ? 'fa-file-image text-primary' :
                          'fa-file-alt'
                        }`}></i>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-900 truncate" title={doc.title || doc.file_name}>
                        {doc.title || doc.file_name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {(doc.file_size / 1024).toFixed(1)} KB • {new Date(doc.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {/* Download/View action could be added here if needed, for now just a visual indicator */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDocumentPreview(doc);
                      }}
                      className="p-2 text-neutral-400 hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Preview"
                    >
                      <i className="fas fa-eye"></i>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDocumentDownload(doc);
                      }}
                      className="p-2 text-neutral-400 hover:text-success opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Download"
                    >
                      <i className="fas fa-download"></i>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Security Settings - Only for Organization and Administrator */}
        {(viewerProfile?.role === 'organization' || viewerProfile?.role === 'administrator') && (
          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className="fas fa-shield-alt w-5 h-5 mr-2 text-neutral-600"></i>
              Security Settings
            </h2>
            <div className="space-y-3">
              <button
                onClick={async () => {
                  const { value: newPassword } = await Swal.fire({
                    title: 'Change Password',
                    input: 'password',
                    inputLabel: 'Enter new password',
                    inputPlaceholder: 'New Password',
                    inputAttributes: {
                      autocapitalize: 'off',
                      autocorrect: 'off'
                    },
                    showCancelButton: true,
                    confirmButtonText: 'Change',
                    confirmButtonColor: 'var(--color-primary)',
                    cancelButtonText: 'Cancel',
                    inputValidator: (value) => {
                      if (!value) {
                        return 'You need to write something!'
                      }
                      if (value.length < 8) {
                        return 'Password must be at least 8 characters long'
                      }
                      return null
                    }
                  })

                  if (newPassword) {
                    try {
                      Swal.fire({
                        title: 'Updating...',
                        didOpen: () => {
                          Swal.showLoading()
                        }
                      })

                      const hashed = await hashPassword(newPassword)
                      const { error } = await supabase
                        .from('users')
                        .update({ 
                          password_hash: hashed,
                          temp_password: newPassword, // Store plain text for "View Password" as requested
                          updated_at: new Date().toISOString()
                        })
                        .eq('id', employee.id)

                      if (error) throw error

                      await Swal.fire({
                        title: 'Success!',
                        text: 'Password updated successfully.',
                        icon: 'success',
                        timer: 2000,
                        showConfirmButton: false
                      })
                    } catch (err) {
                      console.error('Error updating password:', err)
                      Swal.fire('Error', 'Failed to update password', 'error')
                    }
                  }
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium"
              >
                <i className="fas fa-key"></i>
                Change Password
              </button>

              {viewerProfile?.role === 'organization' && (
                <button
                  onClick={async () => {
                    // Fetch fresh data for temp_password
                    const { data, error } = await supabase
                      .from('users')
                      .select('temp_password, email')
                      .eq('id', employee.id)
                      .single()

                    if (error) {
                      Swal.fire('Error', 'Failed to fetch password info', 'error')
                      return
                    }

                    if (!data?.temp_password) {
                      await Swal.fire({
                        title: 'No Password Set',
                        text: 'No temporary password found for this employee. You can set one using "Change Password".',
                        icon: 'info'
                      })
                      return
                    }

                    await Swal.fire({
                      title: 'Employee Password',
                      html: `
                        <div class="text-left p-4 bg-neutral-50 rounded-lg border border-neutral-200">
                          <p class="text-sm text-neutral-600 mb-2">Login Email:</p>
                          <p class="font-mono font-bold text-neutral-900 mb-4 select-all">${data.email}</p>
                          <p class="text-sm text-neutral-600 mb-2">Current Password:</p>
                          <div class="flex items-center justify-between">
                            <p class="font-mono font-bold text-primary text-lg select-all">${data.temp_password}</p>
                            <button onclick="navigator.clipboard.writeText('${data.temp_password}')" class="p-2 text-neutral-400 hover:text-primary transition-colors">
                              <i class="fas fa-copy"></i>
                            </button>
                          </div>
                        </div>
                      `,
                      confirmButtonText: 'Close',
                      confirmButtonColor: 'var(--color-primary)'
                    })
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-white border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors text-sm font-medium"
                >
                  <i className="fas fa-eye"></i>
                  View Password
                </button>
              )}
            </div>
          </div>
        )}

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
                      className={`px-2 py-1 rounded text-xs ${request.status === 'approved'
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
      <p className="text-lg font-semibold text-neutral-900 truncate" title={value}>{value}</p>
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
  shifts?: WorkingShift[]
  canManageShifts?: boolean
  reportingManager: CrmUserProfile | null
  hrManager: CrmUserProfile | null
  availableManagers: CrmUserProfile[]
  canManageManagers: boolean
  onUpdateManager: (managerId: string | null) => Promise<void>
  viewerProfile?: CrmUserProfile | null
  onTransfer?: () => void
  workingDayPlans?: WorkingDayPlan[]
  canManageWorkingDays?: boolean
}

function ShiftSection({
  employee,
  shifts,
  canManageShifts,
  viewerProfile
}: {
  employee: CrmUserProfile
  shifts: WorkingShift[]
  canManageShifts: boolean
  viewerProfile?: CrmUserProfile | null
}) {
  const [selectedShiftId, setSelectedShiftId] = useState<string>(employee.shift_id || '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setSelectedShiftId(employee.shift_id || '')
  }, [employee.shift_id])

  const currentShift = shifts.find(s => s.id === employee.shift_id)

  const handleAssignShift = async (shiftId: string) => {
    if (!viewerProfile) return
    setSaving(true)
    try {
      const shiftService = new ShiftService(viewerProfile)
      await shiftService.assignShiftToEmployee(employee.id, shiftId || null)
      setSelectedShiftId(shiftId)
      await Swal.fire({
        title: 'Success!',
        text: shiftId ? 'Shift assigned successfully' : 'Shift unassigned',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Error assigning shift:', error)
      await Swal.fire('Error', 'Failed to assign shift', 'error')
    } finally {
      setSaving(false)
    }
  }

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':')
    const h = parseInt(hours ?? '0', 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h
    return `${displayHour}:${minutes ?? '00'} ${ampm}`
  }

  return (
    <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
      <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
        <i className="fas fa-business-time w-5 h-5 mr-2 text-neutral-600"></i>
        Working Shift
      </h2>

      {canManageShifts && shifts.length > 0 ? (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Assign Shift</label>
            <select
              value={selectedShiftId}
              onChange={(e) => handleAssignShift(e.target.value)}
              disabled={saving}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary disabled:opacity-50"
            >
              <option value="">No Shift Assigned</option>
              {shifts.map((shift) => (
                <option key={shift.id} value={shift.id}>
                  {shift.shift_name} ({formatTime(shift.start_time)} - {formatTime(shift.end_time)})
                </option>
              ))}
            </select>
          </div>
          {saving && (
            <p className="text-xs text-primary flex items-center">
              <i className="fas fa-spinner fa-spin mr-1"></i> Saving...
            </p>
          )}
        </div>
      ) : currentShift ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-neutral-800">{currentShift.shift_name}</span>
          </div>
          <div className="flex items-center gap-3 text-sm text-neutral-600">
            <span><i className="fas fa-clock mr-1"></i>{formatTime(currentShift.start_time)} - {formatTime(currentShift.end_time)}</span>
          </div>
          <div className="text-sm text-warning">
            <i className="fas fa-hourglass-half mr-1"></i>Grace: {currentShift.grace_minutes} min
          </div>
        </div>
      ) : (
        <p className="text-sm text-neutral-500 italic">No shift assigned</p>
      )}
    </div>
  )
}

function ManagerSection({
  reportingManager,
  availableManagers,
  canManageManagers,
  onUpdateManager,
  onTransfer
}: {
  reportingManager: CrmUserProfile | null
  availableManagers: CrmUserProfile[]
  canManageManagers: boolean
  onUpdateManager: (managerId: string | null) => Promise<void>
  onTransfer?: () => void
}) {
  const [saving, setSaving] = useState(false)

  const handleManagerChange = async (managerId: string) => {
    setSaving(true)
    try {
      await onUpdateManager(managerId || null)
    } catch (error) {
      console.error('Error assigning manager:', error)
      await Swal.fire('Error', 'Failed to assign manager', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
      <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
        <i className="fas fa-user-tie w-5 h-5 mr-2 text-neutral-600"></i>
        Reporting Manager
      </h2>

      {canManageManagers ? (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Assign Manager</label>
            <select
              value={reportingManager?.id || ''}
              onChange={(e) => handleManagerChange(e.target.value)}
              disabled={saving}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary disabled:opacity-50"
            >
              <option value="">No Manager Assigned</option>
              {availableManagers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.email})
                </option>
              ))}
            </select>
          </div>
          {saving && (
            <p className="text-xs text-primary flex items-center">
              <i className="fas fa-spinner fa-spin mr-1"></i> Saving...
            </p>
          )}

          {canManageManagers && onTransfer && (
            <button
              onClick={onTransfer}
              className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 bg-info-light text-info border border-info-light rounded-lg text-sm font-medium hover:bg-info hover:text-white transition-all shadow-sm shadow-info/20"
            >
              <i className="fas fa-exchange-alt"></i>
              Transfer Agent
            </button>
          )}
        </div>
      ) : reportingManager ? (
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
            {reportingManager.profile_image ? (
              <img src={reportingManager.profile_image} alt={reportingManager.name} className="w-full h-full rounded-full object-cover" />
            ) : (
              reportingManager.name?.charAt(0) || 'M'
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-neutral-900">{reportingManager.name}</p>
            <p className="text-xs text-neutral-500">{reportingManager.email}</p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-neutral-500 italic">No reporting manager assigned</p>
      )}
    </div>
  )
}

function WorkingDaysSection({
  employee,
  plans,
  canManage,
  viewerProfile
}: {
  employee: CrmUserProfile
  plans: WorkingDayPlan[]
  canManage: boolean
  viewerProfile?: CrmUserProfile | null
}) {
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [assignedPlanId, setAssignedPlanId] = useState<string | null>(employee.working_day_plan_id ?? null)

  useEffect(() => {
    setAssignedPlanId(employee.working_day_plan_id ?? null)
  }, [employee.working_day_plan_id])

  const currentPlan = plans.find(p => p.id === assignedPlanId) ?? null

  const handleAssign = async (planId: string) => {
    if (!viewerProfile) return
    setSaving(true)
    try {
      const service = new WorkingDayPlanService(viewerProfile)
      await service.assignPlanToEmployee(employee.id, planId || null)
      setAssignedPlanId(planId || null)
      setShowModal(false)
      await Swal.fire({
        title: 'Success!',
        text: planId ? 'Working day plan assigned successfully' : 'Plan unassigned',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Error assigning plan:', error)
      await Swal.fire('Error', 'Failed to assign plan', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
          <i className="fas fa-calendar-week w-5 h-5 mr-2 text-neutral-600"></i>
          Working Days
        </h2>

        {canManage ? (
          <div className="space-y-3">
            {currentPlan ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold text-neutral-800">{currentPlan.plan_name}</span>
                  <button
                    onClick={() => setShowModal(true)}
                    className="text-xs bg-primary py-1 px-2 rounded-md text-white hover:bg-primary-light cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {currentPlan.working_days
                    .slice()
                    .sort((a, b) => a - b)
                    .map(day => (
                      <span key={day} className="px-2 py-1 rounded-md bg-success-light text-success font-semibold text-xs">
                        {DAY_LABELS[day]}
                      </span>
                    ))}
                </div>
                {WorkingDayPlanService.getHolidayDays(currentPlan).length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-4">
                    <span className="text-sm font-semibold text-neutral-500 mr-1">Off:</span>
                    {WorkingDayPlanService.getHolidayDays(currentPlan)
                      .sort((a, b) => a - b)
                      .map(day => (
                        <span key={day} className="px-2 py-1 rounded-md bg-warning-light text-warning font-semibold text-xs">
                          {DAY_LABELS[day]}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <p className="text-sm text-neutral-500 italic">Not assigned</p>
                <button
                  onClick={() => setShowModal(true)}
                  className="px-3 py-1.5 bg-success text-white rounded-lg text-xs font-medium hover:bg-success/90 transition-colors cursor-pointer"
                >
                  <i className="fas fa-plus mr-1"></i>
                  Assign
                </button>
              </div>
            )}
          </div>
        ) : currentPlan ? (
          <div className="space-y-2">
            <p className='text-md font-semibold'>{currentPlan.plan_name}</p>
            <div className="flex flex-wrap gap-1.5 animate-in slide-in-from-top-1">
                {currentPlan.working_days
                  .slice()
                  .sort((a, b) => a - b)
                  .map(day => (
                    <span key={day} className="px-2 py-1 rounded-md bg-success-light text-success w-10 text-center font-semibold text-xs">
                      {DAY_LABELS[day]}
                    </span>
                  ))}
              </div>
          </div>
        ) : (
          <p className="text-sm text-neutral-500 italic">No plan assigned</p>
        )}
      </div>

      {/* Assignment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 backdrop-blur-sm"
            style={{ backgroundColor: 'var(--color-background-overlay)', backdropFilter: 'blur(4px)' }}
            onClick={() => setShowModal(false)}
            aria-hidden="true"
          />
          <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[80vh] overflow-hidden flex flex-col">
            <div className="bg-gradient-to-r from-success to-success/80 px-6 py-4 text-white flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl text-neutral-900 font-bold">Assign Working Day Plan</h2>
                  <p className="text-success font-semibold mt-4 text-sm">{employee.name}</p>
                </div>
                <button onClick={() => setShowModal(false)} className="text-white hover:text-neutral-200">
                  <i className="fas fa-times text-xl"></i>
                </button>
              </div>
            </div>
            <div className="px-6 py-3 overflow-y-auto flex-1 min-h-0 space-y-3">
              {plans.length === 0 ? (
                <p className="text-neutral-500 text-center py-8">No working day plans available. Please create one first.</p>
              ) : (
                plans.map(plan => (
                  <div
                    key={plan.id}
                    className={`px-4 py-2 rounded-lg border-2 transition-all ${
                      assignedPlanId === plan.id
                        ? 'border-success bg-success/5'
                        : 'border-neutral-200 hover:border-success/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-bold text-neutral-900 flex items-center">
                        <span className="w-2.5 h-2.5 bg-success rounded-full mr-2"></span>
                        {plan.plan_name}
                      </h3>
                      <button
                        onClick={() => handleAssign(plan.id)}
                        disabled={saving || assignedPlanId === plan.id}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          assignedPlanId === plan.id
                            ? 'bg-success/20 text-success cursor-default'
                            : 'bg-success text-white hover:bg-success/90 cursor-pointer'
                        } disabled:opacity-50`}
                      >
                        {saving ? <i className="fas fa-spinner fa-spin"></i> : assignedPlanId === plan.id ? 'Assigned' : 'Assign'}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      {plan.working_days
                        .slice()
                        .sort((a, b) => a - b)
                        .map(day => (
                          <span key={day} className="px-2 py-1 rounded-md bg-success-light text-success font-semibold text-xs">
                            {DAY_LABELS[day]}
                          </span>
                        ))}
                    </div>
                  </div>
                ))
              )}
            </div>
            {assignedPlanId && (
              <div className="px-6 py-3 border-t border-neutral-200 bg-neutral-50">
                <button
                  onClick={() => handleAssign('')}
                  disabled={saving}
                  className="text-xs text-white font-semibold bg-error py-1 px-2 rounded-md hover:bg-error-light cursor-pointer disabled:opacity-50"
                >
                  <i className="fas fa-times-circle mr-1"></i>
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
