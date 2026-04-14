import React, { useState } from 'react'
import type { CrmUserProfile } from '../../types/user'
import type { EmployeeProfile, EmployeeFormData } from '../../types/hrms'
import {
    sanitizeAlphabeticInput,
    validateNameInput,
    validateEmailFormat,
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
    profile: CrmUserProfile | null
    availableManagers?: CrmUserProfile[]
}

export default function EditEmployeeModal({
    employee,
    employeeData,
    onClose,
    onUpdate,
    profile,
    availableManagers = []
}: EditEmployeeModalProps) {
    const [formData, setFormData] = useState<EmployeeFormData>({
        name: employee.name,
        email: employee.email,
        phone: employee.phone || '',
        employee_id: employeeData?.employee_id || '',
        department: employeeData?.department || '',
        designation: employeeData?.designation || employee.profile_type || '',
        salary: employeeData?.salary || 0,
        date_of_joining: employeeData?.date_of_joining || '',
        date_of_birth: employeeData?.date_of_birth || '',
        address: employeeData?.address || '',
        city: employeeData?.city || '',
        state: employeeData?.state || '',
        pincode: employeeData?.pincode || '',
        reporting_manager_id: employee.reporting_manager_id || '',
        documents: [],
    })

    const [saving, setSaving] = useState(false)
    const [errors, setErrors] = useState<Record<string, string>>({})
    const [isDragActive, setIsDragActive] = useState(false)

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target
        let sanitizedValue = value

        // Sanitize specific fields
        if (name === 'name') {
            sanitizedValue = sanitizeAlphabeticInput(value)
        } else if (name === 'email') {
            return
        } else if (name === 'phone') {
            sanitizedValue = value.replace(/[^\d+]/g, '').slice(0, MAX_PHONE_LENGTH)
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
        if (name === 'phone' && value && (value.length < 10 || value.length > MAX_PHONE_LENGTH)) {
            error = `Phone number must be between 10 and ${MAX_PHONE_LENGTH} digits`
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
        if (formData.phone && (formData.phone.length < 10 || formData.phone.length > MAX_PHONE_LENGTH)) {
            newErrors.phone = `Phone number must be between 10 and ${MAX_PHONE_LENGTH} digits`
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
            // Sanitize payload to handle empty dates
            const payload = {
                ...formData,
                email: employee.email,
                profile_type: formData.designation,
                date_of_birth: formData.date_of_birth || null,
                date_of_joining: formData.date_of_joining || null,
                salary: formData.salary ? Number(formData.salary) : null
            }
            await onUpdate(payload as unknown as EmployeeFormData)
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
                        {profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other') && (
                            <div className="bg-info/10 border border-info/20 p-4 rounded-lg mb-4">
                                <p className="text-sm text-info flex items-center">
                                    <i className="fas fa-info-circle mr-2"></i>
                                    You are editing your own profile. Some professional fields can only be modified by HR or Management.
                                </p>
                            </div>
                        )}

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
                                    disabled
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
                                    disabled={profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other')}
                                />
                                <InputField
                                    label="Department"
                                    name="department"
                                    value={formData.department || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                    disabled={profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other')}
                                />
                                <InputField
                                    label="Designation"
                                    name="designation"
                                    value={formData.designation || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                    disabled={profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other')}
                                />
                                <InputField
                                    label="Salary"
                                    name="salary"
                                    type="number"
                                    value={formData.salary || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    maxLength={MAX_PRICE_LENGTH}
                                    disabled={profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other')}
                                />
                                <InputField
                                    label="Date of Joining"
                                    name="date_of_joining"
                                    type="date"
                                    value={formData.date_of_joining || ''}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    disabled={profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other')}
                                />
                                <div className="flex flex-col">
                                    <label className="block text-sm font-medium text-neutral-700 mb-1">
                                        Reporting Manager
                                    </label>
                                    <select
                                        name="reporting_manager_id"
                                        value={formData.reporting_manager_id || ''}
                                        onChange={handleChange}
                                        disabled={profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other')}
                                        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 transition-colors ${profile?.id === employee.id && (profile?.role === 'agent' || profile?.role === 'other') ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'border-neutral-300 focus:ring-primary/50 focus:border-primary'}`}
                                    >
                                        <option value="">No Manager Assigned</option>
                                        {availableManagers.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.name} ({m.email})
                                            </option>
                                        ))}
                                    </select>
                                </div>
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
                                    max={undefined}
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

                        {/* Document Upload */}
                        <div className="bg-white p-4 rounded-lg shadow-sm border border-neutral-200">
                            <h3 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-file-upload mr-2 text-primary"></i>
                                Documents
                            </h3>
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">
                                    Upload Documents (Multiple allowed)
                                </label>
                                <div
                                    onDragOver={(e) => {
                                        e.preventDefault()
                                        e.stopPropagation()
                                        setIsDragActive(true)
                                    }}
                                    onDragLeave={(e) => {
                                        e.preventDefault()
                                        e.stopPropagation()
                                        setIsDragActive(false)
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault()
                                        e.stopPropagation()
                                        setIsDragActive(false)
                                        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                                            const newFiles = Array.from(e.dataTransfer.files)
                                            setFormData(prev => ({
                                                ...prev,
                                                documents: [...(prev.documents || []), ...newFiles]
                                            }))
                                        }
                                    }}
                                    className={`mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-dashed rounded-lg transition-colors cursor-pointer group relative ${isDragActive
                                        ? 'border-primary bg-primary/5'
                                        : 'border-neutral-300 hover:border-primary'
                                        }`}
                                >
                                    <div className="space-y-1 text-center">
                                        <i className={`fas fa-cloud-upload-alt text-3xl mb-3 transition-colors ${isDragActive ? 'text-primary' : 'text-neutral-400 group-hover:text-primary'
                                            }`}></i>
                                        <div className="flex text-sm text-neutral-600 justify-center">
                                            <label
                                                htmlFor="file-upload"
                                                className="relative cursor-pointer rounded-md font-medium text-primary hover:text-primary-dark focus-within:outline-none"
                                            >
                                                <span>Upload files</span>
                                                <input
                                                    id="file-upload"
                                                    name="file-upload"
                                                    type="file"
                                                    multiple
                                                    className="sr-only"
                                                    onChange={(e) => {
                                                        if (e.target.files) {
                                                            const newFiles = Array.from(e.target.files)
                                                            setFormData(prev => ({
                                                                ...prev,
                                                                documents: [...(prev.documents || []), ...newFiles]
                                                            }))
                                                        }
                                                    }}
                                                />
                                            </label>
                                            <p className="pl-1">or drag and drop</p>
                                        </div>
                                        <p className="text-xs text-neutral-500">
                                            PDF, PNG, JPG up to 10MB each
                                        </p>
                                    </div>
                                    {formData.documents && formData.documents.length > 0 && (
                                        <div className="absolute top-0 right-0 p-2">
                                            <span className="bg-primary text-white text-xs px-2 py-1 rounded-full">
                                                {formData.documents.length} files selected
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {/* Selected Files List */}
                                {formData.documents && formData.documents.length > 0 && (
                                    <div className="mt-4 space-y-2">
                                        <h4 className="text-sm font-medium text-neutral-700">Selected Files:</h4>
                                        <div className="max-h-40 overflow-y-auto space-y-2">
                                            {formData.documents.map((file, index) => (
                                                <div key={index} className="flex items-center justify-between p-2 bg-neutral-50 rounded border border-neutral-200">
                                                    <div className="flex items-center space-x-2 overflow-hidden">
                                                        <i className="fas fa-file text-neutral-400"></i>
                                                        <span className="text-sm text-neutral-600 truncate max-w-[200px]">{file.name}</span>
                                                        <span className="text-xs text-neutral-400">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setFormData(prev => ({
                                                                ...prev,
                                                                documents: prev.documents?.filter((_, i) => i !== index)
                                                            }))
                                                        }}
                                                        className="text-error hover:text-error-dark"
                                                    >
                                                        <i className="fas fa-times"></i>
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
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
    max,
    disabled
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
    disabled?: boolean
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
                disabled={disabled}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 transition-colors ${disabled ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : ''} ${error
                    ? 'border-error ring-error/20 focus:ring-error/50'
                    : 'border-neutral-300 focus:ring-primary/50 focus:border-primary'
                    }`}
            />
            {error && <p className="text-xs text-error mt-1">{error}</p>}
        </div>
    )
}
