/**
 * Filter Condition Component
 * Individual filter condition with field, operator, and value inputs
 */

import React from 'react'
import type { FilterCondition, FilterField, FilterOperator } from '../../types/filter'
import { getAvailableOperators, getAvailableLogicOperators } from '../../utils/filterConfig'
import FilterValueInput from './FilterValueInput'

interface FilterConditionComponentProps {
  condition: FilterCondition
  availableFields: FilterField[]
  userRole: string
  onUpdate: (updates: Partial<FilterCondition>) => void
  onRemove: () => void
  showRemove: boolean
  isFirst: boolean
  users?: Array<{ id: string; name: string; email: string; role: string }>
}

export default function FilterConditionComponent({
  condition,
  availableFields,
  userRole,
  onUpdate,
  onRemove,
  showRemove,
  isFirst,
  users = []
}: FilterConditionComponentProps) {
  const availableOperators = getAvailableOperators(
    availableFields.find(f => f.key === condition.field)?.type || 'text',
    userRole
  )
  const availableLogicOperators = getAvailableLogicOperators(userRole)

  const handleFieldChange = (fieldKey: string) => {
    const field = availableFields.find(f => f.key === fieldKey)
    if (field) {
      // Reset operator and value when field changes
      const defaultOperator = getAvailableOperators(field.type, userRole)[0] || 'is'
      onUpdate({
        field: fieldKey,
        operator: defaultOperator as FilterOperator,
        value: ''
      })
    }
  }

  const handleOperatorChange = (operator: string) => {
    onUpdate({ operator: operator as FilterOperator })
  }

  const handleValueChange = (value: any) => {
    onUpdate({ value })
  }

  const handleLogicChange = (logic: string) => {
    onUpdate({ logic: logic as any })
  }

  const selectedField = availableFields.find(f => f.key === condition.field)

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 bg-white border border-neutral-200 rounded-lg">
      {/* Logic Operator (not shown for first condition) */}
      {!isFirst && (
        <div className="sm:w-20">
          <select
            value={condition.logic}
            onChange={(e) => handleLogicChange(e.target.value)}
            className="w-full text-sm border border-neutral-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          >
            {availableLogicOperators.map(logic => (
              <option key={logic} value={logic}>{logic}</option>
            ))}
          </select>
        </div>
      )}

      {/* Field Selector */}
      <div className="flex-1 sm:min-w-[140px]">
        <select
          value={condition.field}
          onChange={(e) => handleFieldChange(e.target.value)}
          className="w-full text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
        >
          <option value="">Select field...</option>
          {availableFields.map(field => (
            <option key={field.key} value={field.key}>
              {field.label}
            </option>
          ))}
        </select>
      </div>

      {/* Operator Selector */}
      <div className="flex-1 sm:min-w-[120px]">
        <select
          value={condition.operator}
          onChange={(e) => handleOperatorChange(e.target.value)}
          className="w-full text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          disabled={!condition.field}
        >
          {availableOperators.map(operator => (
            <option key={operator} value={operator}>
              {operator}
            </option>
          ))}
        </select>
      </div>

      {/* Value Input */}
      {condition.field && (
        <div className="flex-1 sm:min-w-[140px]">
          <FilterValueInput
            field={selectedField!}
            operator={condition.operator}
            value={condition.value}
            onChange={handleValueChange}
            userRole={userRole}
            users={users}
          />
        </div>
      )}

      {/* Remove Button */}
      {showRemove && (
        <div className="flex justify-end sm:justify-center">
          <button
            onClick={onRemove}
            className="text-error hover:text-error-dark transition-colors duration-200 p-1"
            title="Remove condition"
          >
            <i className="fas fa-trash text-sm"></i>
          </button>
        </div>
      )}
    </div>
  )
}
