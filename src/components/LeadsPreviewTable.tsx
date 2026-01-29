import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'

interface Lead {
  'Full Name': string
  Company: string
  EMail: string
  Phone: string
  Priority: string
  [key: string]: unknown
}

// Duplicate lead types
type DuplicateLeadInfo = {
  id: string
  full_name: string | null
  phone: string | null
  email: string | null
  assigned_user: {
    name: string
    email: string | null
  } | null
} | null

type RowDuplicateInfo = {
  phoneDuplicate: DuplicateLeadInfo | null
  emailDuplicate: DuplicateLeadInfo | null
}

type ValidationErrors = {
  firstName?: string
  leadSource?: string
  email?: string
  phone?: string
  mobile?: string
  street?: string
  city?: string
  state?: string
  country?: string
  postalCode?: string
  isDeal?: string
  title?: string
  description?: string
}

type RowValidationInfo = {
  rowIndex: number
  errors: ValidationErrors
}

// Inline Duplicate Error Component
function DuplicateLeadError({
  duplicateLead,
  duplicateType
}: {
  duplicateLead: DuplicateLeadInfo
  duplicateType: 'phone' | 'email' | 'both'
}) {
  const navigate = useNavigate()
  const [showTooltip, setShowTooltip] = useState(false)

  if (!duplicateLead) {
    return null
  }

  const handleViewLeadClick = (e: React.MouseEvent) => {
    e.preventDefault()
    navigate(`/leads/profile/${duplicateLead.id}`)
  }

  const getFieldName = () => {
    if (duplicateType === 'phone') return 'Phone'
    if (duplicateType === 'email') return 'Email'
    return 'Phone or Email'
  }

  const leadName = duplicateLead.full_name || 'Unknown Lead'
  const assignedUserName = duplicateLead.assigned_user?.name || 'Unassigned'

  return (
    <div className="mt-1">
      <p className="text-xs text-error" role="alert">
        Duplicate values are not allowed. An existing lead with the same {getFieldName()} has been found.{' '}
        <span
          className="relative inline-block cursor-pointer underline text-chart-purple hover:text-chart-purple/80 transition-colors"
          onClick={handleViewLeadClick}
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
        >
          View Lead
          {showTooltip && (
            <div className="absolute bottom-full left-0 mb-1 z-50">
              <div className="bg-neutral-800 text-white text-sm rounded-lg shadow-lg p-3 min-w-[200px] border border-neutral-700">
                <div className="absolute top-full left-4 border-4 border-transparent border-t-neutral-800"></div>
                <div className="space-y-2">
                  <div>
                    <span className="text-neutral-400 text-xs">Lead Name:</span>
                    <p className="text-white font-medium">{leadName}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-neutral-400 text-xs">Lead Owner:</span>
                    <div className="flex items-center gap-1">
                      <i className="fas fa-user text-neutral-400 text-xs"></i>
                      <p className="text-white font-medium">{assignedUserName}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </span>
      </p>
    </div>
  )
}

interface LeadsPreviewTableProps {
  data: Record<string, unknown>[]
  maxRows?: number
  duplicateErrors?: Map<number, RowDuplicateInfo>
  validationErrors?: Map<number, RowValidationInfo>
}

// Helper function to get value from lead object with multiple possible column name variations
function getLeadValue(lead: Record<string, unknown>, possibleKeys: string[]): string {
  for (const key of possibleKeys) {
    const value = lead[key]
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value).trim()
    }
  }
  return ''
}

// Inline Validation Error Component
function ValidationError({ errors }: { errors: ValidationErrors }) {
  const errorMessages = Object.values(errors).filter(Boolean)
  if (errorMessages.length === 0) return null

  return (
    <div className="mt-1">
      {errorMessages.map((error, idx) => (
        <p key={idx} className="text-xs text-error" role="alert">
          {error}
        </p>
      ))}
    </div>
  )
}

export default function LeadsPreviewTable({ data, maxRows = 5000, duplicateErrors, validationErrors }: LeadsPreviewTableProps) {
  if (!data || data.length === 0) {
    return null
  }

  const displayData = data.slice(0, maxRows)
  const remainingCount = data.length - maxRows

  return (
    <div className="mb-6">
      <h3 className="text-lg font-semibold text-theme-primary mb-4">
        Preview Data ({data.length} records)
      </h3>
      <div className="overflow-x-auto max-h-[600px] overflow-y-auto border border-neutral-200 rounded-lg custom-scrollbar">
        <table className="min-w-max divide-y divide-neutral-200 table-auto">
          <thead className="bg-neutral-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider sticky left-0 top-0 bg-neutral-50 z-30 w-48 shadow-sm">
                Name
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider sticky top-0 bg-neutral-50 z-20 shadow-sm">
                Email
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider sticky top-0 bg-neutral-50 z-20 shadow-sm">
                Phone
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider sticky top-0 bg-neutral-50 z-20 shadow-sm">
                Priority
              </th>
              {(duplicateErrors && duplicateErrors.size > 0) || (validationErrors && validationErrors.size > 0) ? (
                <th className="px-4 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider sticky top-0 bg-neutral-50 z-20 shadow-sm">
                  Status
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-neutral-200">
            {displayData.map((lead, index) => {
              const duplicateInfo = duplicateErrors?.get(index)
              const validationInfo = validationErrors?.get(index)
              const hasDuplicateError = duplicateInfo && (duplicateInfo.phoneDuplicate || duplicateInfo.emailDuplicate)
              const hasValidationError = validationInfo && Object.keys(validationInfo.errors).length > 0
              const hasError = hasDuplicateError || hasValidationError

              // Get name with multiple variations
              const name = getLeadValue(lead, [
                'Full Name', 'FULL NAME', 'full name', 'FullName', 'FULLNAME',
                'Name', 'NAME', 'name', 'First Name', 'FIRST NAME', 'first name',
                'FirstName', 'FIRSTNAME'
              ])

              // Get email with multiple variations
              const email = getLeadValue(lead, [
                'EMail', 'Email', 'EMAIL', 'email', 'E-Mail', 'E-MAIL', 'e-mail',
                'Email Address', 'EMAIL ADDRESS', 'email address'
              ])

              // Get phone with multiple variations
              const phone = getLeadValue(lead, [
                'Phone', 'PHONE', 'phone', 'Mobile', 'MOBILE', 'mobile',
                'Phone Number', 'PHONE NUMBER', 'phone number', 'PhoneNumber',
                'Mobile Number', 'MOBILE NUMBER', 'mobile number', 'MobileNumber',
                'Contact', 'CONTACT', 'contact'
              ])

              // Get priority with multiple variations
              const priority = getLeadValue(lead, [
                'Priority', 'PRIORITY', 'priority'
              ])

              return (
                <tr key={index} className={`hover:bg-neutral-50 ${hasError ? 'bg-error-light/10' : ''}`}>
                  <td className="px-4 py-3 text-sm text-theme-primary sticky left-0 bg-white z-10 w-48">
                    {name || '-'}
                  </td>
                  <td className="px-4 py-3 text-sm text-theme-primary">
                    <div>
                      {email || '-'}
                      {duplicateInfo?.emailDuplicate && (
                        <div className="mt-1">
                          <DuplicateLeadError duplicateLead={duplicateInfo.emailDuplicate} duplicateType="email" />
                        </div>
                      )}
                      {validationInfo?.errors.email && (
                        <ValidationError errors={{ email: validationInfo.errors.email }} />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-theme-primary">
                    <div>
                      {phone || '-'}
                      {duplicateInfo?.phoneDuplicate && (
                        <div className="mt-1">
                          <DuplicateLeadError duplicateLead={duplicateInfo.phoneDuplicate} duplicateType="phone" />
                        </div>
                      )}
                      {validationInfo?.errors.phone && (
                        <ValidationError errors={{ phone: validationInfo.errors.phone }} />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {priority ? (
                      <span
                        className={`px-2 py-1 text-xs rounded-full ${priority === 'High' || priority === 'HIGH'
                          ? 'bg-error-light text-error-dark'
                          : priority === 'Urgent' || priority === 'URGENT'
                            ? 'bg-warning-light text-warning-dark'
                            : 'bg-primary-100 text-primary-dark'
                          }`}
                      >
                        {priority}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  {(duplicateErrors && duplicateErrors.size > 0) || (validationErrors && validationErrors.size > 0) ? (
                    <td className="px-4 py-3 text-sm">
                      {hasError ? (
                        <span className="px-2 py-1 text-xs rounded-full bg-error-light text-error-dark">
                          {hasDuplicateError && hasValidationError ? 'Invalid & Duplicate' : hasValidationError ? 'Invalid' : 'Duplicate'}
                        </span>
                      ) : (
                        <span className="px-2 py-1 text-xs rounded-full bg-success-light text-success-dark">
                          Valid
                        </span>
                      )}
                      {hasValidationError && validationInfo && (
                        <div className="mt-1">
                          <ValidationError errors={validationInfo.errors} />
                        </div>
                      )}
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
        {remainingCount > 0 && (
          <div className="px-4 py-2 bg-neutral-50 text-sm text-theme-secondary">
            ... and {remainingCount} more records
          </div>
        )}
      </div>
    </div>
  )
}