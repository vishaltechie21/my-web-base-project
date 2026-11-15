import React from 'react'
import type { CrmUserProfile } from '@shared/types/user'
import type { EmployeeProfile } from '@hrms/types'

type EmployeeProfileHeaderProps = {
  employee: CrmUserProfile
  employeeData?: EmployeeProfile | null
  onBack: () => void
  onEdit?: () => void
}

const statusStyles: Record<string, string> = {
  active: 'bg-success/10 text-success ring-success/20',
  inactive: 'bg-neutral-100 text-neutral-600 ring-neutral-200',
  suspended: 'bg-error/10 text-error ring-error/20'
}

export default function EmployeeProfileHeader({
  employee,
  employeeData,
  onBack,
  onEdit
}: EmployeeProfileHeaderProps) {
  const status = employee.status || 'active'
  const designation = employeeData?.designation || employee.profile_type || ''
  const initial = employee.name?.charAt(0)?.toUpperCase() || 'E'

  return (
    <div className="mb-4 sm:mb-6">
      {/* Top bar */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
        >
          <i className="fas fa-arrow-left text-sm"></i>
          <span>Employees</span>
        </button>

        {onEdit && (
          <button
            onClick={onEdit}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm font-medium text-neutral-700 shadow-2xs transition-colors hover:bg-neutral-50 hover:text-primary cursor-pointer"
          >
            <i className="fas fa-edit text-xs"></i>
            <span>Edit</span>
            <span className="hidden sm:inline">Profile</span>
          </button>
        )}
      </div>

      {/* Mobile Card (<640px) */}
      <div className="block sm:hidden rounded-xl border border-neutral-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center">
          {/* Avatar 56px */}
          <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary text-xl font-bold text-white shadow-2xs">
            {employee.profile_image ? (
              <img
                src={employee.profile_image}
                alt={employee.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{initial}</span>
            )}
          </div>

          {/* Name + Badges (Role shown once) */}
          <div className="min-w-0 flex-1 ml-3.5">
            <h1 className="truncate text-lg font-semibold text-neutral-900 leading-snug">
              {employee.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold capitalize text-primary ring-1 ring-inset ring-primary/20">
                {employee.role}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${
                  statusStyles[status] || statusStyles.active
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current"></span>
                {status}
              </span>
            </div>
          </div>
        </div>

        {/* Tappable Contact Chips in wrapping row */}
        {(employee.email || employee.phone) && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-neutral-100 pt-3">
            {employee.email && (
              <a
                href={`mailto:${employee.email}`}
                className="inline-flex min-h-[40px] max-w-full items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700 transition-colors hover:border-primary/40 hover:bg-neutral-100 hover:text-primary"
              >
                <i className="fas fa-envelope text-xs text-neutral-400 shrink-0"></i>
                <span className="truncate">{employee.email}</span>
              </a>
            )}
            {employee.phone && (
              <a
                href={`tel:${employee.phone}`}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700 transition-colors hover:border-primary/40 hover:bg-neutral-100 hover:text-primary"
              >
                <i className="fas fa-phone text-xs text-neutral-400 shrink-0"></i>
                <span>{employee.phone}</span>
              </a>
            )}
          </div>
        )}
      </div>

      {/* Desktop Card (>=640px) */}
      <div className="hidden sm:block overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="h-20 bg-gradient-to-r from-primary to-primary/60 sm:h-28" />

        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5">
              {/* Avatar */}
              <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-primary text-3xl font-bold text-white shadow-md sm:h-24 sm:w-24">
                {employee.profile_image ? (
                  <img
                    src={employee.profile_image}
                    alt={employee.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{initial}</span>
                )}
              </div>

              {/* Name + meta */}
              <div className="min-w-0 sm:pb-1">
                <h1 className="truncate text-xl font-bold text-neutral-900 sm:text-2xl lg:text-3xl">
                  {employee.name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-600">
                  {designation && (
                    <span className="inline-flex items-center gap-1.5">
                      <i className="fas fa-user-tie text-xs text-neutral-400"></i>
                      {designation}
                    </span>
                  )}
                  {employeeData?.department && (
                    <span className="inline-flex items-center gap-1.5">
                      <i className="fas fa-building text-xs text-neutral-400"></i>
                      {employeeData.department}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2 sm:pb-1">
              <span className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold capitalize text-primary ring-1 ring-inset ring-primary/20">
                {employee.role}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${
                  statusStyles[status] || statusStyles.active
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current"></span>
                {status}
              </span>
            </div>
          </div>

          {/* Contact row */}
          {(employee.email || employee.phone) && (
            <div className="mt-4 flex flex-col gap-2 border-t border-neutral-100 pt-4 text-sm text-neutral-600 sm:flex-row sm:flex-wrap sm:gap-x-6">
              {employee.email && (
                <a
                  href={`mailto:${employee.email}`}
                  className="inline-flex min-w-0 items-center gap-2 hover:text-primary"
                >
                  <i className="fas fa-envelope w-4 text-neutral-400"></i>
                  <span className="truncate">{employee.email}</span>
                </a>
              )}
              {employee.phone && (
                <a
                  href={`tel:${employee.phone}`}
                  className="inline-flex items-center gap-2 hover:text-primary"
                >
                  <i className="fas fa-phone w-4 text-neutral-400"></i>
                  <span>{employee.phone}</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
