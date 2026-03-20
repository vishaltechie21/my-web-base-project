import React from 'react'

import Tooltip from '../../components/Tooltip'
import type { Database } from '../../../../supabase/types/database.types'
import {
    buildWhatsappValue,
    extractWhatsappDigits,
    sanitizeWhatsappInputDigits
} from './leadProfileWhatsappUtils'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface RenderEditableFieldDeps {
    isEditing: boolean
    formData: Partial<LeadRow>
    setFormData: React.Dispatch<React.SetStateAction<Partial<LeadRow>>>
    editingFields: Set<keyof LeadRow>
    individualFieldValues: Partial<Record<keyof LeadRow, string | null>>
    setIndividualFieldValues: React.Dispatch<React.SetStateAction<Partial<Record<keyof LeadRow, string | null>>>>
    lead: LeadRow | null
    handleStartIndividualEdit: (fieldName: keyof LeadRow) => void
    handleIndividualFieldSave: (fieldName: keyof LeadRow) => Promise<void>
    handleCancelIndividualEdit: (fieldName: keyof LeadRow) => void
}

type RenderEditableFieldFn = (
    label: string,
    value: string | null | undefined,
    fieldName: keyof LeadRow,
    type?: 'text' | 'email' | 'tel' | 'date'
) => React.ReactNode

export const createRenderEditableField = ({
    isEditing,
    formData,
    setFormData,
    editingFields,
    individualFieldValues,
    setIndividualFieldValues,
    lead,
    handleStartIndividualEdit,
    handleIndividualFieldSave,
    handleCancelIndividualEdit
}: RenderEditableFieldDeps): RenderEditableFieldFn => {
    const renderEditableField: RenderEditableFieldFn = (
        label,
        value,
        fieldName,
        type = 'text'
    ) => {
        if (fieldName === 'phone') {
            return (
                <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <p className="text-neutral-900">{value ?? '-'}</p>
                </div>
            )
        }

        if (isEditing) {
            if (fieldName === 'skype_id' || fieldName === 'mobile') {
                const currentValue = (formData[fieldName] !== undefined ? formData[fieldName] : lead?.[fieldName]) as string | null | undefined
                const digits = extractWhatsappDigits(currentValue)

                return (
                    <div>
                        <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                        <div className="flex rounded-lg shadow-sm">
                            <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                                +91
                            </span>
                            <input
                                type="tel"
                                value={digits}
                                onChange={(e) => {
                                    const nextDigits = sanitizeWhatsappInputDigits(e.target.value)
                                    setFormData(prev => ({
                                        ...prev,
                                        [fieldName]: buildWhatsappValue(nextDigits)
                                    }))
                                }}
                                maxLength={10}
                                placeholder="9876543210"
                                className="flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                            />
                        </div>
                        <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
                    </div>
                )
            }
            return (
                <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <input
                        type={type}
                        value={formData[fieldName] as string || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, [fieldName]: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    />
                </div>
            )
        }

        if (editingFields.has(fieldName)) {
            if (fieldName === 'skype_id' || fieldName === 'mobile') {
                const currentValue = individualFieldValues[fieldName] ?? (lead?.[fieldName] as string | null | undefined)
                const digits = extractWhatsappDigits(currentValue || '')

                return (
                    <div className="relative" data-field-edit-container={fieldName}>
                        <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                        <div className="flex rounded-lg shadow-sm">
                            <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                                +91
                            </span>
                            <input
                                type="tel"
                                value={digits}
                                onChange={(e) => {
                                    const nextDigits = sanitizeWhatsappInputDigits(e.target.value)
                                    setIndividualFieldValues(prev => ({
                                        ...prev,
                                        [fieldName]: buildWhatsappValue(nextDigits)
                                    }))
                                }}
                                maxLength={10}
                                placeholder="9876543210"
                                className="flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                                autoFocus
                                data-field-input={fieldName}
                            />
                        </div>
                        <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
                        <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls={fieldName}>
                            <button
                                onClick={() => handleIndividualFieldSave(fieldName)}
                                className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                title="Save"
                                data-field-save={fieldName}
                            >
                                <i className="fas fa-check text-sm"></i>
                            </button>
                            <button
                                onClick={() => handleCancelIndividualEdit(fieldName)}
                                className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                title="Cancel"
                                data-field-cancel={fieldName}
                            >
                                <i className="fas fa-times text-sm"></i>
                            </button>
                        </div>
                    </div>
                )
            }
            return (
                <div className="relative" data-field-edit-container={fieldName}>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <input
                        type={type}
                        value={individualFieldValues[fieldName] || ''}
                        onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, [fieldName]: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                        autoFocus
                        data-field-input={fieldName}
                    />
                    <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls={fieldName}>
                        <button
                            onClick={() => handleIndividualFieldSave(fieldName)}
                            className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                            title="Save"
                            data-field-save={fieldName}
                        >
                            <i className="fas fa-check text-sm"></i>
                        </button>
                        <button
                            onClick={() => handleCancelIndividualEdit(fieldName)}
                            className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                            title="Cancel"
                            data-field-cancel={fieldName}
                        >
                            <i className="fas fa-times text-sm"></i>
                        </button>
                    </div>
                </div>
            )
        }

        return (
            <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                <div className="flex items-center gap-3 group">
                    <Tooltip content={value || ''} className="flex-1 min-w-0">
                        <p className="text-neutral-900 flex-1 min-w-0">{value ?? '-'}</p>
                    </Tooltip>
                    {!isEditing && (
                        <button
                            onClick={() => handleStartIndividualEdit(fieldName)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 px-2 py-1.5 text-neutral-600 hover:text-primary rounded hover:bg-neutral-100 flex-shrink-0 cursor-pointer"
                            title="Edit"
                        >
                            <i className="fas fa-edit text-sm"></i>
                        </button>
                    )}
                </div>
            </div>
        )
    }

    return renderEditableField
}

