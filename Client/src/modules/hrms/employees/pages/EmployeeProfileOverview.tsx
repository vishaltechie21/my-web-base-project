import React, { useState, useEffect } from 'react'
import type {
  EmployeeProfile,
  AttendanceRecord,
  LeaveRequest,
  EmployeeKPI,
  Appraisal,
  HRMSDocument,
  WorkingShift,
  WorkingDayPlan
} from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import { ShiftService } from '@hrms/attendance/api/shiftService'
import { WorkingDayPlanService, DAY_LABELS } from '@hrms/attendance/api/workingDayPlanService'
import Swal from 'sweetalert2'
import { UserService } from '@shared/api/userService'
import { previewDocument } from '@hrms/documents/utils/documentPreview'

/* ----------------------------- Helpers ----------------------------- */

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const getDocumentUrl = (doc: HRMSDocument): string => {
  if (doc.file_path && doc.file_path.startsWith('http')) return doc.file_path
  if (doc.file_data) return `data:${doc.mime_type};base64,${doc.file_data}`
  return ''
}

const getDocumentFileName = (doc: HRMSDocument): string => {
  let fileName = doc.title || doc.file_name || 'document'
  const sourceName = doc.file_path || doc.file_name || ''
  const extMatch = sourceName.match(/\.([a-zA-Z0-9]+)$/)
  if (extMatch && !fileName.toLowerCase().endsWith(`.${extMatch[1].toLowerCase()}`)) {
    fileName += `.${extMatch[1]}`
  }
  return fileName
}

const formatTime12 = (time: string) => {
  const [hours, minutes] = time.split(':')
  const h = parseInt(hours ?? '0', 10)
  const ampm = h >= 12 ? 'PM' : 'AM'
  const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h
  return `${displayHour}:${minutes ?? '00'} ${ampm}`
}

const badgeClass = (tone: 'success' | 'error' | 'warning' | 'neutral') =>
  ({
    success: 'bg-success/10 text-success',
    error: 'bg-error/10 text-error',
    warning: 'bg-warning/10 text-warning',
    neutral: 'bg-neutral-100 text-neutral-600'
  })[tone]

const attendanceTone = (status: string) =>
  status === 'present' ? 'success' : status === 'absent' ? 'error' : 'warning'

/* ----------------------------- Small UI blocks ----------------------------- */

function Card({
  title,
  icon,
  children,
  action
}: {
  title: string
  icon: string
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3 sm:px-5 sm:py-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-neutral-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <i className={`fas ${icon} text-sm`}></i>
          </span>
          {title}
        </h2>
        {action}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

function InfoItem({
  icon,
  label,
  value
}: {
  icon: string
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg bg-neutral-50 p-3">
      <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-white text-primary shadow-sm">
        <i className={`fas ${icon} text-sm`}></i>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p>
        <p className="mt-0.5 break-words text-sm font-semibold text-neutral-900 capitalize-first">
          {value}
        </p>
      </div>
    </div>
  )
}

function InfoField({ label, value }: { label: string; value: string | React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <span className="text-sm text-neutral-500">{label}</span>
      <div className="min-w-0 text-right text-sm font-medium text-neutral-900">{value}</div>
    </div>
  )
}

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  footer
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm"
        style={{ backgroundColor: 'var(--color-background-overlay)' }}
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-xl">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-neutral-900">{title}</h2>
            {subtitle && <p className="mt-0.5 truncate text-sm text-neutral-500">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
            aria-label="Close"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-neutral-200 bg-neutral-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

const selectClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50'

/* ----------------------------- Main component ----------------------------- */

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
    const url = getDocumentUrl(doc)
    if (url) {
      await previewDocument(url, doc.mime_type, doc.title || doc.file_name || 'Document')
    }
  }

  const handleDocumentDownload = async (doc: HRMSDocument) => {
    const url = getDocumentUrl(doc)
    if (!url) return
    const fileName = getDocumentFileName(doc)

    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error('Network response was not ok')
      const blob = await response.blob()
      const objectUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(objectUrl)
    } catch (error) {
      console.error('Download failed via fetch, falling back to direct link:', error)
      const link = document.createElement('a')
      link.href = url
      link.target = '_blank'
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }
  }

  const handleChangePassword = async () => {
    const { value: newPassword } = await Swal.fire({
      title: 'Change Password',
      input: 'password',
      inputLabel: 'Enter new password',
      inputPlaceholder: 'New Password',
      inputAttributes: { autocapitalize: 'off', autocorrect: 'off' },
      showCancelButton: true,
      confirmButtonText: 'Change',
      confirmButtonColor: 'var(--color-primary)',
      cancelButtonText: 'Cancel',
      inputValidator: (value) => {
        if (!value) return 'You need to write something!'
        if (value.length < 8) return 'Password must be at least 8 characters long'
        return null
      }
    })

    if (!newPassword) return

    try {
      Swal.fire({ title: 'Updating...', didOpen: () => Swal.showLoading() })
      await UserService.updateEmployeeProfile(employee.id, { password: newPassword })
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

  const handleViewPassword = async () => {
    const data = await UserService.getUserById(employee.id)

    if (!data) {
      Swal.fire('Error', 'Failed to fetch password info', 'error')
      return
    }

    if (!data.temp_password) {
      await Swal.fire({
        title: 'No Password Set',
        text: 'No temporary password found for this employee. You can set one using "Change Password".',
        icon: 'info'
      })
      return
    }

    const tempPassword: string = data.temp_password

    await Swal.fire({
      title: 'Employee Password',
      html: `
        <div style="text-align:left" class="p-4 bg-neutral-50 rounded-lg border border-neutral-200">
          <p class="text-sm text-neutral-600 mb-1">Login Email:</p>
          <p class="font-mono font-bold text-neutral-900 mb-4 select-all break-all">${escapeHtml(data.email || '')}</p>
          <p class="text-sm text-neutral-600 mb-1">Current Password:</p>
          <div class="flex items-center justify-between gap-2">
            <p class="font-mono font-bold text-primary text-lg select-all break-all">${escapeHtml(tempPassword)}</p>
            <button id="copy-temp-password" type="button" class="p-2 text-neutral-400 hover:text-primary transition-colors">
              <i class="fas fa-copy"></i>
            </button>
          </div>
        </div>
      `,
      didOpen: () => {
        document
          .getElementById('copy-temp-password')
          ?.addEventListener('click', () => navigator.clipboard.writeText(tempPassword))
      },
      confirmButtonText: 'Close',
      confirmButtonColor: 'var(--color-primary)'
    })
  }

  const hasPersonal =
    employee.name || employee.email || employee.phone || employeeData?.date_of_birth
  const hasProfessional =
    employeeData?.employee_id ||
    employeeData?.date_of_joining ||
    employeeData?.department ||
    employeeData?.designation
  const employmentStatus = employee.status || employeeData?.employment_status

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
      {/* ------------------------- Main column ------------------------- */}
      <div className="space-y-4 sm:space-y-6 lg:col-span-2">
        {hasPersonal && (
          <Card title="Personal Information" icon="fa-user">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {employee.name && <InfoItem icon="fa-user" label="Full Name" value={employee.name} />}
              {employee.email && <InfoItem icon="fa-envelope" label="Email" value={employee.email} />}
              {employee.phone && <InfoItem icon="fa-phone" label="Phone" value={employee.phone} />}
              {employeeData?.date_of_birth && (
                <InfoItem
                  icon="fa-calendar"
                  label="Date of Birth"
                  value={new Date(employeeData.date_of_birth).toLocaleDateString()}
                />
              )}
              {employeeData?.address && (
                <InfoItem icon="fa-map-marker-alt" label="Address" value={employeeData.address} />
              )}
              {employeeData?.city && <InfoItem icon="fa-city" label="City" value={employeeData.city} />}
              {employeeData?.state && <InfoItem icon="fa-map" label="State" value={employeeData.state} />}
              {employeeData?.pincode && (
                <InfoItem icon="fa-mail-bulk" label="PIN Code" value={employeeData.pincode} />
              )}
            </div>
          </Card>
        )}

        {hasProfessional && (
          <Card title="Professional Details" icon="fa-briefcase">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {employeeData?.employee_id && (
                <InfoItem icon="fa-id-badge" label="Employee ID" value={employeeData.employee_id} />
              )}
              {employeeData?.date_of_joining && (
                <InfoItem
                  icon="fa-calendar-check"
                  label="Date of Joining"
                  value={new Date(employeeData.date_of_joining).toLocaleDateString()}
                />
              )}
              {employeeData?.department && (
                <InfoItem icon="fa-building" label="Department" value={employeeData.department} />
              )}
              {(employeeData?.designation || employee.profile_type) && (
                <InfoItem
                  icon="fa-user-tie"
                  label="Designation"
                  value={employeeData?.designation || employee.profile_type || ''}
                />
              )}
              {employeeData?.employment_type && (
                <InfoItem icon="fa-clock" label="Employment Type" value={employeeData.employment_type} />
              )}
              {employmentStatus && (
                <InfoItem icon="fa-check-circle" label="Employment Status" value={employmentStatus} />
              )}
            </div>
          </Card>
        )}

        {attendanceRecords.length > 0 && (
          <Card title="Recent Attendance" icon="fa-calendar-check">
            {/* Mobile: card list */}
            <div className="space-y-3 md:hidden">
              {attendanceRecords.slice(0, 5).map((record) => (
                <div key={record.id} className="rounded-lg border border-neutral-200 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold text-neutral-900">
                      {new Date(record.date).toLocaleDateString()}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${badgeClass(
                        attendanceTone(record.status)
                      )}`}
                    >
                      {record.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-neutral-500">Check In</p>
                      <p className="mt-0.5 font-medium text-neutral-900">
                        {record.check_in_time ? (
                          new Date(record.check_in_time).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        ) : (
                          <span className="italic text-warning">Not in</span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Check Out</p>
                      <p className="mt-0.5 font-medium text-neutral-900">
                        {record.check_out_time
                          ? new Date(record.check_out_time).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Hours</p>
                      <p className="mt-0.5 font-medium text-neutral-900">
                        {record.total_work_hours || '-'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: table */}
            <div className="-mx-5 hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Check In</th>
                    <th className="px-5 py-3 font-semibold">Check Out</th>
                    <th className="px-5 py-3 font-semibold">Hours</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {attendanceRecords.slice(0, 5).map((record) => (
                    <tr key={record.id} className="hover:bg-neutral-50">
                      <td className="px-5 py-3 text-neutral-900">
                        {new Date(record.date).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3">
                        {record.check_in_time ? (
                          new Date(record.check_in_time).toLocaleTimeString()
                        ) : (
                          <span className="text-sm italic text-warning">Not checked in</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString() : '-'}
                      </td>
                      <td className="px-5 py-3">{record.total_work_hours || '-'}</td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${badgeClass(
                            attendanceTone(record.status)
                          )}`}
                        >
                          {record.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* ------------------------- Sidebar ------------------------- */}
      <div className="space-y-4 sm:space-y-6">
        <Card title="Employee Details" icon="fa-info-circle">
          <div className="divide-y divide-neutral-100">
            <InfoField
              label="Role"
              value={
                <div className="flex flex-col items-end gap-1">
                  <span className="capitalize">{employee.role}</span>
                  {employee.role === 'other' && employee.profile_type && (
                    <span className="inline-block rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                      {employee.profile_type}
                    </span>
                  )}
                </div>
              }
            />
            <InfoField
              label="Status"
              value={
                <div className="flex items-center justify-end gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${badgeClass(
                      employee.status === 'inactive'
                        ? 'neutral'
                        : employee.status === 'suspended'
                          ? 'error'
                          : 'success'
                    )}`}
                  >
                    {employee.status || 'active'}
                  </span>
                  {canChangeStatus && onChangeStatus && (
                    <button
                      type="button"
                      onClick={onChangeStatus}
                      className="rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-primary/90 cursor-pointer"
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
                label="Manager"
                value={
                  <div className="flex items-center justify-end gap-2">
                    {reportingManager.profile_image && (
                      <img
                        src={reportingManager.profile_image}
                        alt=""
                        className="h-5 w-5 rounded-full object-cover"
                      />
                    )}
                    <span>{reportingManager.name}</span>
                  </div>
                }
              />
            )}
          </div>

          {employee.role === 'other' && canManageFeatures && onManageFeatures && (
            <button
              onClick={onManageFeatures}
              className="mt-4 flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 cursor-pointer"
            >
              <i className="fas fa-cog mr-2"></i>
              Manage Features Access
            </button>
          )}
        </Card>

        <ManagerSection
          reportingManager={reportingManager}
          availableManagers={availableManagers}
          canManageManagers={canManageManagers}
          onUpdateManager={onUpdateManager}
          onTransfer={onTransfer}
        />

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

        {documents.length > 0 && (
          <Card title="Documents" icon="fa-file-alt">
            <div className="custom-scrollbar max-h-72 space-y-2 overflow-y-auto pr-1">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => handleDocumentPreview(doc)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-neutral-200 p-3 transition-colors hover:border-primary/50 hover:bg-neutral-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500">
                      <i
                        className={`fas ${
                          doc.mime_type?.includes('pdf')
                            ? 'fa-file-pdf text-error'
                            : doc.mime_type?.includes('image')
                              ? 'fa-file-image text-primary'
                              : 'fa-file-alt'
                        }`}
                      ></i>
                    </div>
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm font-medium text-neutral-900"
                        title={doc.title || doc.file_name}
                      >
                        {doc.title || doc.file_name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {(doc.file_size / 1024).toFixed(1)} KB •{' '}
                        {new Date(doc.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-shrink-0 items-center">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDocumentPreview(doc)
                      }}
                      className="p-2 text-neutral-400 transition-colors hover:text-primary cursor-pointer"
                      title="Preview"
                    >
                      <i className="fas fa-eye"></i>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDocumentDownload(doc)
                      }}
                      className="p-2 text-neutral-400 transition-colors hover:text-success cursor-pointer"
                      title="Download"
                    >
                      <i className="fas fa-download"></i>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {(viewerProfile?.role === 'organization' || viewerProfile?.role === 'administrator') && (
          <Card title="Security Settings" icon="fa-shield-alt">
            <div className="space-y-2">
              <button
                onClick={handleChangePassword}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <i className="fas fa-key"></i>
                Change Password
              </button>

              {viewerProfile?.role === 'organization' && (
                <button
                  onClick={handleViewPassword}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 cursor-pointer"
                >
                  <i className="fas fa-eye"></i>
                  View Password
                </button>
              )}
            </div>
          </Card>
        )}

        {leaveRequests.length > 0 && (
          <Card title="Recent Leaves" icon="fa-calendar-times">
            <div className="divide-y divide-neutral-100">
              {leaveRequests.slice(0, 3).map((request) => (
                <div key={request.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-neutral-900">
                      {request.leave_type?.name || 'Leave'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${badgeClass(
                        request.status === 'approved'
                          ? 'success'
                          : request.status === 'rejected'
                            ? 'error'
                            : 'warning'
                      )}`}
                    >
                      {request.status}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500">
                    {new Date(request.start_date).toLocaleDateString()} –{' '}
                    {new Date(request.end_date).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {kpis.length > 0 && (
          <Card title="Performance Summary" icon="fa-chart-line">
            <div className="space-y-4">
              {kpis.slice(0, 3).map((kpi) => (
                <div key={kpi.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-neutral-900">
                      {kpi.kpi_template?.name || 'KPI'}
                    </span>
                    <span className="text-xs font-semibold text-neutral-600">
                      {kpi.achievement_percentage.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-neutral-200">
                    <div
                      className="h-2 rounded-full bg-primary"
                      style={{ width: `${Math.min(kpi.achievement_percentage, 100)}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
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

/* ----------------------------- Shift ----------------------------- */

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

  const currentShift = shifts.find((s) => s.id === selectedShiftId)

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

  return (
    <Card title="Working Shift" icon="fa-business-time">
      {canManageShifts && shifts.length > 0 ? (
        <div className="space-y-2">
          <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
            Assign Shift
          </label>
          <select
            value={selectedShiftId}
            onChange={(e) => handleAssignShift(e.target.value)}
            disabled={saving}
            className={selectClass}
          >
            <option value="">No Shift Assigned</option>
            {shifts.map((shift) => (
              <option key={shift.id} value={shift.id}>
                {shift.shift_name} ({formatTime12(shift.start_time)} - {formatTime12(shift.end_time)})
              </option>
            ))}
          </select>
          {saving && (
            <p className="flex items-center text-xs text-primary">
              <i className="fas fa-spinner fa-spin mr-1"></i> Saving...
            </p>
          )}
        </div>
      ) : currentShift ? (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-neutral-900">{currentShift.shift_name}</p>
          <p className="text-sm text-neutral-600">
            <i className="fas fa-clock mr-1.5 text-neutral-400"></i>
            {formatTime12(currentShift.start_time)} - {formatTime12(currentShift.end_time)}
          </p>
          <p className="text-sm text-warning">
            <i className="fas fa-hourglass-half mr-1.5"></i>Grace: {currentShift.grace_minutes} min
          </p>
        </div>
      ) : (
        <p className="text-sm italic text-neutral-500">No shift assigned</p>
      )}
    </Card>
  )
}

/* ----------------------------- Manager ----------------------------- */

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
      await onUpdateManager(managerId && managerId !== '' ? managerId : null)
    } catch (error) {
      console.error('Error assigning manager:', error)
      await Swal.fire('Error', 'Failed to assign manager', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Reporting Manager" icon="fa-user-tie">
      {canManageManagers ? (
        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-500">
              Assign Manager
            </label>
            <select
              value={reportingManager?.id || ''}
              onChange={(e) => handleManagerChange(e.target.value)}
              disabled={saving}
              className={selectClass}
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
            <p className="flex items-center text-xs text-primary">
              <i className="fas fa-spinner fa-spin mr-1"></i> Saving...
            </p>
          )}
          {onTransfer && (
            <button
              onClick={onTransfer}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-info-light bg-info-light px-3 py-2.5 text-sm font-medium text-info shadow-sm transition-all hover:bg-info hover:text-white cursor-pointer"
            >
              <i className="fas fa-exchange-alt"></i>
              Transfer Agent
            </button>
          )}
        </div>
      ) : reportingManager ? (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-bold text-primary">
            {reportingManager.profile_image ? (
              <img
                src={reportingManager.profile_image}
                alt={reportingManager.name}
                className="h-full w-full object-cover"
              />
            ) : (
              reportingManager.name?.charAt(0) || 'M'
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-neutral-900">{reportingManager.name}</p>
            <p className="truncate text-xs text-neutral-500">{reportingManager.email}</p>
          </div>
        </div>
      ) : (
        <p className="text-sm italic text-neutral-500">No reporting manager assigned</p>
      )}
    </Card>
  )
}

/* ----------------------------- Working days ----------------------------- */

type WeekDayKey = keyof typeof DAY_LABELS

function DayChips({ days, tone }: { days: WeekDayKey[]; tone: 'success' | 'warning' }) {
  const cls =
    tone === 'success' ? 'bg-success-light text-success' : 'bg-warning-light text-warning'
  return (
    <>
      {days
        .slice()
        .sort((a, b) => a - b)
        .map((day) => (
          <span
            key={day}
            className={`min-w-[2.5rem] rounded-md px-2 py-1 text-center text-xs font-semibold ${cls}`}
          >
            {DAY_LABELS[day]}
          </span>
        ))}
    </>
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
  const [assignedPlanId, setAssignedPlanId] = useState<string | null>(
    employee.working_day_plan_id ?? null
  )

  useEffect(() => {
    setAssignedPlanId(employee.working_day_plan_id ?? null)
  }, [employee.working_day_plan_id])

  const currentPlan = plans.find((p) => p.id === assignedPlanId) ?? null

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

  const holidayDays = currentPlan ? WorkingDayPlanService.getHolidayDays(currentPlan) : []

  return (
    <>
      <Card title="Working Days" icon="fa-calendar-week">
        {currentPlan ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-neutral-900">{currentPlan.plan_name}</span>
              {canManage && (
                <button
                  onClick={() => setShowModal(true)}
                  className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-primary-light cursor-pointer"
                >
                  Change
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <DayChips days={currentPlan.working_days} tone="success" />
            </div>
            {holidayDays.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  Off
                </span>
                <DayChips days={holidayDays} tone="warning" />
              </div>
            )}
          </div>
        ) : canManage ? (
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm italic text-neutral-500">Not assigned</p>
            <button
              onClick={() => setShowModal(true)}
              className="rounded-lg bg-success px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-success/90 cursor-pointer"
            >
              <i className="fas fa-plus mr-1"></i>
              Assign
            </button>
          </div>
        ) : (
          <p className="text-sm italic text-neutral-500">No plan assigned</p>
        )}
      </Card>

      {showModal && (
        <ModalShell
          title="Assign Working Day Plan"
          subtitle={employee.name}
          onClose={() => setShowModal(false)}
          footer={
            assignedPlanId ? (
              <button
                onClick={() => handleAssign('')}
                disabled={saving}
                className="rounded-md bg-error px-3 py-1.5 text-xs font-semibold text-white hover:bg-error-light disabled:opacity-50 cursor-pointer"
              >
                <i className="fas fa-times-circle mr-1"></i>
                Remove Plan
              </button>
            ) : undefined
          }
        >
          {plans.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No working day plans available. Please create one first.
            </p>
          ) : (
            plans.map((plan) => {
              const isAssigned = assignedPlanId === plan.id
              return (
                <div
                  key={plan.id}
                  className={`rounded-lg border-2 p-3 transition-all ${
                    isAssigned
                      ? 'border-success bg-success/5'
                      : 'border-neutral-200 hover:border-success/50'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="flex min-w-0 items-center text-sm font-bold text-neutral-900">
                      <span className="mr-2 h-2.5 w-2.5 flex-shrink-0 rounded-full bg-success"></span>
                      <span className="truncate">{plan.plan_name}</span>
                    </h3>
                    <button
                      onClick={() => handleAssign(plan.id)}
                      disabled={saving || isAssigned}
                      className={`flex-shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        isAssigned
                          ? 'cursor-default bg-success/20 text-success'
                          : 'cursor-pointer bg-success text-white hover:bg-success/90'
                      }`}
                    >
                      {saving ? (
                        <i className="fas fa-spinner fa-spin"></i>
                      ) : isAssigned ? (
                        'Assigned'
                      ) : (
                        'Assign'
                      )}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <DayChips days={plan.working_days} tone="success" />
                  </div>
                </div>
              )
            })
          )}
        </ModalShell>
      )}
    </>
  )
}