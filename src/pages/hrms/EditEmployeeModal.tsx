import React, { useState } from 'react'
import type { CrmUserProfile } from '../../types/user'
import type { EmployeeProfile, EmployeeFormData } from '../../types/hrms'
import {
    sanitizeAlphabeticInput,
    validateNameInput,
    validateEmailFormat,
    sanitizeEmailInput,
    validateInputLength,
    MAX_PHONE_LENGTH,
    MAX_ADDRESS_LENGTH,
    MAX_GENERAL_TEXT_LENGTH,
    MAX_NAME_LENGTH,
    MAX_EMAIL_LENGTH,
    MAX_PRICE_LENGTH
} from '../../utils/inputSanitizers'

type EditEmployeeModalProps = {
    employee: CrmUserProfile
    employeeData: EmployeeProfile | null
    onClose: () => void
    onUpdate: (data: EmployeeFormData) => Promise<void>
}

export default function EditEmployeeModal({
    employee,
    employeeData,
    onClose,
    onUpdate
}: EditEmployeeModalProps) {
    const [formData, setFormData] = useState<EmployeeFormData>({
        name: employee.name,
        email: employee.email,
        phone: employee.phone || '',
        employee_id: employeeData?.employee_id || '',
        department: employeeData?.department || '',
        designation: employeeData?.designation || '',
        salary: employeeData?.salary || 0,
        date_of_joining: employeeData?.date_of_joining || '',
        date_of_birth: employeeData?.date_of_birth || '',
        address: employeeData?.address || '',
        city: employeeData?.city || '',
        state: employeeData?.state || '',
        pincode: employeeData?.pincode || '',
    })

    const [saving, setSaving] = useState(false)
    const [errors, setErrors] = useState<Record<string, string>>({})

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target
        let sanitizedValue = value

        // Sanitize specific fields
        if (name === 'name') {
            sanitizedValue = sanitizeAlphabeticInput(value)
        } else if (name === 'email') {
            sanitizedValue = sanitizeEmailInput(value)
        } else if (name === 'phone') {
            sanitizedValue = value.replace(/\D/g, '').slice(0, MAX_PHONE_LENGTH)
        } else if (name === 'pincode') {
            sanitizedValue = value.replace(/\D/g, '').slice(0, 6)
        } else if (name === 'address') {
            if (value.length > MAX_ADDRESS_LENGTH) return
        } else if (['city', 'state', 'department', 'designation'].includes(name)) {
            if (value.length > MAX_GENERAL_TEXT_LENGTH) return
        }

        setFormData(prev => ({
            ...prev,
            [name]: sanitizedValue
        }))

        // Clear error when field changes
        if (errors[name]) {
            setErrors(prev => {
                const newErrors = { ...prev }
                delete newErrors[name]
                return newErrors
            })
        }
    }

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
        const { name, value } = e.target
        let error: string | null = null

        switch (name) {
            case 'name':
                error = validateNameInput(value)
                break
            case 'email':
                error = validateEmailFormat(value)
                break
            case 'address':
                error = validateInputLength(value, 'address')
                break
            case 'city':
                error = validateInputLength(value, 'text')
                break
            case 'state':
                error = validateInputLength(value, 'text')
                break
            case 'department':
            case 'designation':
                error = validateInputLength(value, 'text')
                break
        }

        // Custom phone/pincode checks
        if (name === 'phone' && value && value.length !== 10) {
            error = `Phone number must be exactly ${MAX_PHONE_LENGTH} digits`
        }
        if (name === 'pincode' && value && value.length !== 6) {
            error = 'Pincode must be exactly 6 digits'
        }

        if (error) {
            setErrors(prev => ({ ...prev, [name]: error }))
        }
    }

    const validate = () => {
        const newErrors: Record<string, string> = {}

        // Name Validation
        const nameError = validateNameInput(formData.name)
        if (nameError) newErrors.name = nameError

        // Email Validation
        const emailError = validateEmailFormat(formData.email)
        if (emailError) newErrors.email = emailError

        // Phone Validation
        if (formData.phone && formData.phone.length !== 10) {
            newErrors.phone = `Phone number must be exactly ${MAX_PHONE_LENGTH} digits`
        }

        // Pincode Validation
        if (formData.pincode && formData.pincode.length !== 6) {
            newErrors.pincode = 'Pincode must be exactly 6 digits'
        }

        // Address Validations
        if (formData.address) {
            const addrError = validateInputLength(formData.address, 'address')
            if (addrError) newErrors.address = addrError
        }

        // Other fields length check
        if (formData.city) {
            const cityError = validateInputLength(formData.city, 'text')
            if (cityError) newErrors.city = cityError
        }
        if (formData.state) {
            const stateError = validateInputLength(formData.state, 'text')
            if (stateError) newErrors.state = stateError
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!validate()) return

        setSaving(true)
        try {
            await onUpdate(formData)
            onClose()
        } catch (error) {
            console.error('Error in modal submit:', error)
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-neutral-900/50 backdrop-blur-sm transition-opacity"
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Modal */}
            <div className="relative bg-white rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
                {/* Header */}
                <div className="bg-gradient-to-r from-primary to-primary-dark px-6 py-4 text-white flex-shrink-0">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xl font-bold">Edit Employee Details</h2>
                        <button
                            onClick={onClose}
                            className="text-white/80 hover:text-white transition-colors"
                            disabled={saving}
                        >
                            <i className="fas fa-times text-xl"></i>
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="p-6 overflow-y-auto flex-1 min-h-0 bg-neutral-50">
                    <form id="edit-employee-form" onSubmit={handleSubmit} className="space-y-6">

                        {/* Basic Information */}
                        <div className="bg-white p-4 rounded-lg shadow-sm border border-neutral-200">
                            <h3 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-user-circle mr-2 text-primary"></i>
                                Basic Information
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <InputField
                                    label="Available Name"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    error={errors.name}
                                    required
                                    maxLength={MAX_NAME_LENGTH}
                                />
                                <InputField
                                    label="Email"
                                    name="email"
                                    type="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    error={errors.email}
                                    required
                                    maxLength={MAX_EMAIL_LENGTH}
                                />
                                <InputField
                                    label="Phone"
                                    name="phone"
                                    value={formData.phone || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    error={errors.phone}
                                    maxLength={MAX_PHONE_LENGTH}
                                />
                            </div>
                        </div>

                        {/* Professional Details */}
                        <div className="bg-white p-4 rounded-lg shadow-sm border border-neutral-200">
                            <h3 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-briefcase mr-2 text-primary"></i>
                                Professional Details
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <InputField
                                    label="Employee ID"
                                    name="employee_id"
                                    value={formData.employee_id || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    maxLength={20}
                                />
                                <InputField
                                    label="Department"
                                    name="department"
                                    value={formData.department || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                />
                                <InputField
                                    label="Designation"
                                    name="designation"
                                    value={formData.designation || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                />
                                <InputField
                                    label="Salary"
                                    name="salary"
                                    type="number"
                                    value={formData.salary || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    maxLength={MAX_PRICE_LENGTH}
                                />
                                <InputField
                                    label="Date of Joining"
                                    name="date_of_joining"
                                    type="date"
                                    value={formData.date_of_joining || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                />
                            </div>
                        </div>

                        {/* Personal Details */}
                        <div className="bg-white p-4 rounded-lg shadow-sm border border-neutral-200">
                            <h3 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-address-card mr-2 text-primary"></i>
                                Personal Details
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <div className="col-span-full md:col-span-2">
                                    <InputField
                                        label="Address"
                                        name="address"
                                        value={formData.address || ''}
                                        onChange={handleChange}
                                        onBlur={handleBlur}
                                        error={errors.address}
                                        maxLength={MAX_ADDRESS_LENGTH}
                                    />
                                </div>
                                <InputField
                                    label="Date of Birth"
                                    name="date_of_birth"
                                    type="date"
                                    value={formData.date_of_birth || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    max={new Date().toISOString().split('T')[0]}
                                />
                                <InputField
                                    label="City"
                                    name="city"
                                    value={formData.city || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    error={errors.city}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                />
                                <InputField
                                    label="State"
                                    name="state"
                                    value={formData.state || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    error={errors.state}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                />
                                <InputField
                                    label="Pincode"
                                    name="pincode"
                                    value={formData.pincode || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    error={errors.pincode}
                                    maxLength={6}
                                />
                            </div>
                        </div>

                    </form>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-white border-t border-neutral-200 flex items-center justify-end space-x-3 flex-shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 border border-neutral-300 text-neutral-700 font-medium rounded-lg hover:bg-neutral-50 transition-colors"
                        disabled={saving}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="edit-employee-form"
                        className="px-4 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                        disabled={saving}
                    >
                        {saving ? (
                            <>
                                <i className="fas fa-spinner fa-spin mr-2"></i>
                                Saving...
                            </>
                        ) : (
                            <>
                                <i className="fas fa-save mr-2"></i>
                                Save Changes
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    )
}

function InputField({
    label,
    name,
    value,
    onChange,
    onBlur,
    type = 'text',
    error,
    required = false,
    maxLength,
    max
}: {
    label: string
    name: string
    value: string | number
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
    onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void
    type?: string
    error?: string
    required?: boolean
    maxLength?: number
    max?: string
}) {
    return (
        <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1">
                {label}
                {required && <span className="text-error ml-1">*</span>}
            </label>
            <input
                type={type}
                name={name}
                value={value}
                onChange={onChange}
                onBlur={onBlur}
                maxLength={maxLength}
                max={max}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 transition-colors ${error
                    ? 'border-error ring-error/20 focus:ring-error/50'
                    : 'border-neutral-300 focus:ring-primary/50 focus:border-primary'
                    }`}
            />
            {error && <p className="text-xs text-error mt-1">{error}</p>}
        </div>
    )
}
