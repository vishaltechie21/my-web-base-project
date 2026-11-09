import React from 'react'
import Tooltip from '@shared/components/Tooltip'
import type { Database } from '@shared/types/db'
import { PretextContent } from '@shared/components/PretextContent'
import {
    buildWhatsappValue,
    extractWhatsappDigits,
    sanitizeWhatsappInputDigits
} from '@crm/lead-profile/utils/leadProfileWhatsappUtils'

type LeadRow = Database['public']['Tables']['leads']['Row']

type ColorType = 'primary' | 'success' | 'info' | 'warning' | 'error'

interface RenderEditableCardDeps {
    isEditing: boolean
    editingFields: Set<keyof LeadRow>
    individualFieldValues: Partial<Record<keyof LeadRow, string | null>>
    setIndividualFieldValues: React.Dispatch<React.SetStateAction<Partial<Record<keyof LeadRow, string | null>>>>
    lead: LeadRow | null
    handleStartIndividualEdit: (fieldName: keyof LeadRow) => void
    handleIndividualFieldSave: (fieldName: keyof LeadRow) => Promise<void>
    handleCancelIndividualEdit: (fieldName: keyof LeadRow) => void
}

type RenderEditableCardFn = (
    label: string,
    value: string | null | undefined,
    fieldName: keyof LeadRow,
    icon: string,
    colorType: ColorType,
    type?: 'text' | 'email' | 'tel' | 'date'
) => React.ReactNode

const getColorClasses = (colorType: ColorType) => {
    const colorMap: Record<ColorType, { bg: string; border: string; text: string }> = {
        primary: {
            bg: 'bg-gradient-to-br from-primary/5 to-primary/10',
            border: 'border-primary/20',
            text: 'text-primary'
        },
        success: {
            bg: 'bg-gradient-to-br from-success/5 to-success/10',
            border: 'border-success/20',
            text: 'text-success'
        },
        info: {
            bg: 'bg-gradient-to-br from-info/5 to-info/10',
            border: 'border-info/20',
            text: 'text-info'
        },
        warning: {
            bg: 'bg-gradient-to-br from-warning/5 to-warning/10',
            border: 'border-warning/20',
            text: 'text-warning'
        },
        error: {
            bg: 'bg-gradient-to-br from-error/5 to-error/10',
            border: 'border-error/20',
            text: 'text-error'
        }
    }

    return colorMap[colorType]
}

export const createRenderEditableCard = ({
    isEditing,
    editingFields,
    individualFieldValues,
    setIndividualFieldValues,
    lead,
    handleStartIndividualEdit,
    handleIndividualFieldSave,
    handleCancelIndividualEdit
}: RenderEditableCardDeps): RenderEditableCardFn => {
    const renderEditableCard: RenderEditableCardFn = (
        label,
        value,
        fieldName,
        icon,
        colorType,
        type = 'text'
    ) => {
        const colors = getColorClasses(colorType)

        if (fieldName === 'phone') {
            return (
                <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} group hover:shadow-lg transition-all duration-200 relative overflow-hidden`}>
                    <div className="flex items-center mb-2">
                        <i className={`fas ${icon} ${colors.text} mr-2`}></i>
                        <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                    </div>
                    <div className="w-full min-w-0 overflow-hidden">
                        <Tooltip
                            content={value || ''}
                            className="w-full min-w-0 block"
                            maxLength={25}
                        >
                            <div className="text-lg font-semibold text-neutral-900 select-none overflow-hidden w-full h-[28px]">
                                <PretextContent 
                                    text={value ?? '-'} 
                                    font='18px "Inter", ui-sans-serif, system-ui, sans-serif'
                                    lineHeight={28}
                                />
                            </div>
                        </Tooltip>
                    </div>
                </div>
            )
        }

        const getDisplayValue = () => {
            if (!value) return '-'
            if (fieldName === 'date_of_birth') {
                try {
                    const date = new Date(value);
                    const day = String(date.getDate()).padStart(2, '0');
                    const month = String(date.getMonth() + 1).padStart(2, '0');
                    const year = date.getFullYear();
                    return `${day}/${month}/${year}`;
                } catch {
                    return value
                }
            }
            if (fieldName === 'twitter' && !value.startsWith('@')) {
                return `@${value}`
            }
            return value
        }

        const displayValue = getDisplayValue()

        if (editingFields.has(fieldName)) {
            const currentValue = fieldName === 'skype_id' || fieldName === 'mobile'
                ? individualFieldValues[fieldName] ?? (lead?.[fieldName] as string | null | undefined)
                : individualFieldValues[fieldName]

            const digits =
                fieldName === 'skype_id' || fieldName === 'mobile'
                    ? extractWhatsappDigits((currentValue as string | null | undefined) || '')
                    : null

            return (
                <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} relative`} data-field-edit-container={fieldName}>
                    <div className="flex items-center mb-2">
                        <i className={`${icon.startsWith('fab') ? 'fab' : 'fas'} ${icon} ${colors.text} mr-2`}></i>
                        <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                    </div>
                    {fieldName === 'skype_id' || fieldName === 'mobile' ? (
                        <div className="flex rounded-lg shadow-sm">
                            <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                                +91
                            </span>
                            <input
                                type="tel"
                                value={digits ?? ''}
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
                    ) : (
                        <input
                            type={type}
                            value={currentValue || ''}
                            data-field-input={fieldName}
                            onChange={(e) => {
                                let val = e.target.value
                                if (fieldName === 'twitter' && val.startsWith('@')) {
                                    val = val.substring(1)
                                }
                                setIndividualFieldValues(prev => ({ ...prev, [fieldName]: val }))
                            }}
                            maxLength={
                                fieldName === 'company'
                                    ? 100
                                    : fieldName === 'title'
                                        ? 50
                                        : undefined
                            }
                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                            autoFocus
                        />
                    )}
                    <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls={fieldName}>
                        <button
                            onClick={() => void handleIndividualFieldSave(fieldName)}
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
            <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} group hover:shadow-lg transition-all duration-200 relative overflow-hidden`}>
                <div className="flex items-center mb-2">
                    <i className={`${icon.startsWith('fab') ? 'fab' : 'fas'} ${icon} ${colors.text} mr-2`}></i>
                    <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                </div>
                <div className="w-full min-w-0 overflow-hidden">
                    <Tooltip
                        content={value || ''}
                        className="w-full min-w-0 block"
                        maxLength={25}
                    >
                        <div className="text-lg font-semibold text-neutral-900 select-none overflow-hidden w-full h-[28px]">
                            <PretextContent 
                                text={displayValue} 
                                font='18px "Inter", ui-sans-serif, system-ui, sans-serif'
                                lineHeight={28}
                            />
                        </div>
                    </Tooltip>
                </div>
                {!isEditing && (
                    <button
                        onClick={() => handleStartIndividualEdit(fieldName)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50 cursor-pointer"
                        title="Edit"
                    >
                        <i className="fas fa-edit text-sm"></i>
                    </button>
                )}
            </div>
        )
    }

    return renderEditableCard
}

