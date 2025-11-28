import React from 'react'
import type { CrmUserProfile } from '../../types/user'

export default function EmployeeProfileHeader({
  employee,
  onBack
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

          <div className="flex items-start">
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
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">{employee.name}</h1>
              <p className="text-neutral-600 text-lg">Employee Details & Information</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

type EmployeeProfileHeaderProps = {
  employee: CrmUserProfile
  onBack: () => void
}

