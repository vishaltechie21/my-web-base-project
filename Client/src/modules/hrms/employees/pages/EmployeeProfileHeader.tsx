import React from 'react'
import type { CrmUserProfile } from '@shared/types/user'

type EmployeeProfileHeaderProps = {
  employee: CrmUserProfile
  onBack: () => void
  onEdit?: () => void
}

export default function EmployeeProfileHeader({
  employee,
  onBack,
  onEdit
}: EmployeeProfileHeaderProps) {
  return (
    <div className="mb-8">
      <div className="flex items-start justify-between">
        <div className="flex items-start">
          <button
            onClick={onBack}
            className="mr-4 mt-1 p-2 rounded-lg transition-colors duration-200 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 cursor-pointer"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>

          <div>
            <div className="flex items-center mb-2">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                {employee.profile_image ? (
                  <img
                    src={employee.profile_image}
                    alt={employee.name}
                    className="w-12 h-12 rounded-xl object-cover"
                  />
                ) : (
                  <i className="fas fa-user-tie text-white text-xl"></i>
                )}
              </div>
              <h1 className="text-4xl font-bold text-neutral-800">{employee.name}</h1>
            </div>
            <p className="text-neutral-600 text-lg">Employee Details & Information</p>
          </div>
        </div>

        {onEdit && (
          <button
            onClick={onEdit}
            className="px-4 py-2 bg-white border border-neutral-300 text-neutral-700 font-medium rounded-lg hover:bg-neutral-50 hover:text-primary transition-colors flex items-center shadow-sm"
          >
            <i className="fas fa-edit mr-2"></i>
            Edit Profile
          </button>
        )}
      </div>
    </div>
  )
}
