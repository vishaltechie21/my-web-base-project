import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import { ProjectService } from '../../services/projectService'
import type { UpdateProjectData, Project } from '../../types/project'
import Swal from 'sweetalert2'

export default function EditProject() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const { data: profile, loading: profileLoading } = useProfile()
  const [project, setProject] = useState<Project | null>(null)
  const [formData, setFormData] = useState<UpdateProjectData>({
    name: '',
    description: '',
    address: '',
    number_of_plots: 0
  })
  const [errors, setErrors] = useState<Partial<Record<keyof UpdateProjectData, string>>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [formSubmitted, setFormSubmitted] = useState(false)
  const pendingNavigationRef = useRef<{ to: string; options?: any } | null>(null)

  useEffect(() => {
    if (profile && profile.role !== 'organization') {
      navigate('/projects')
    }
  }, [profile, navigate])

  useEffect(() => {
    if (id && profile && !profileLoading) {
      fetchProject()
    }
  }, [id, profile, profileLoading])

  const fetchProject = async () => {
    if (!id || !profile) return

    try {
      setLoading(true)
      const projectData = await ProjectService.getProject(id, profile)
      setProject(projectData)
      setFormData({
        name: projectData.name,
        description: projectData.description || '',
        address: projectData.address,
        number_of_plots: projectData.number_of_plots
      })
      setFormSubmitted(false)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to fetch project'
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
      navigate('/projects')
    } finally {
      setLoading(false)
    }
  }

  const updateField = (field: keyof UpdateProjectData, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }))
    }
    // Reset formSubmitted flag when user makes changes
    if (formSubmitted) {
      setFormSubmitted(false)
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof UpdateProjectData, string>> = {}

    if (formData.name !== undefined && !formData.name.trim()) {
      newErrors.name = 'Project name is required'
    }

    if (formData.address !== undefined && !formData.address.trim()) {
      newErrors.address = 'Project address is required'
    } else if (formData.address !== undefined && formData.address.trim()) {
      // Validate that address contains at least one alphabetic character
      // Allow alphanumeric or alphabetic only, but reject pure numbers
      const hasAlphabetic = /[a-zA-Z]/.test(formData.address.trim())
      const isOnlyNumbers = /^[\d\s.,-]+$/.test(formData.address.trim())
      
      if (!hasAlphabetic || isOnlyNumbers) {
        newErrors.address = 'Project address must contain at least one letter (alphabetic character). Numbers only are not allowed.'
      }
    }

    if (formData.number_of_plots !== undefined && (formData.number_of_plots < 1 || formData.number_of_plots === 0)) {
      newErrors.number_of_plots = 'Number of plots must be at least 1'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    if (!profile || !id) {
      void Swal.fire({
        title: 'Error',
        text: 'User profile or project ID not found',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    setSubmitting(true)

    try {
      await ProjectService.updateProject(
        id,
        {
          name: formData.name?.trim(),
          description: formData.description?.trim() || undefined,
          address: formData.address?.trim(),
          number_of_plots: formData.number_of_plots
        },
        profile
      )

      setFormSubmitted(true)

      void Swal.fire({
        title: 'Success',
        text: 'Project updated successfully',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Handle pending navigation if any
      if (pendingNavigationRef.current) {
        const { to } = pendingNavigationRef.current
        pendingNavigationRef.current = null
        navigate(to)
      } else {
        navigate(`/projects/${id}`)
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to update project'
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setSubmitting(false)
    }
  }

  // Check if form has unsaved changes (compare with original project data)
  const hasUnsavedChanges = () => {
    if (!project) return false
    return formData.name?.trim() !== project.name.trim() ||
           formData.description?.trim() !== (project.description || '').trim() ||
           formData.address?.trim() !== project.address.trim() ||
           formData.number_of_plots !== project.number_of_plots
  }

  // Track if form is active (has changes and not submitted)
  const isBlockingActive = hasUnsavedChanges() && !formSubmitted && project !== null

  useUnsavedChangesPrompt({
    active: isBlockingActive,
    message: 'You have unsaved changes. Do you want to save or discard them before leaving?',
    confirmText: 'Save Project',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      pendingNavigationRef.current = { to: typeof to === 'string' ? to : `/projects/${id}`, options }
      const formElement = document.getElementById('project-form') as HTMLFormElement | null
      if (formElement) {
        formElement.requestSubmit()
      }
      return false
    },
    onDeny: async (to, options) => {
      // Reset form to original project data
      if (project) {
        setFormData({
          name: project.name,
          description: project.description || '',
          address: project.address,
          number_of_plots: project.number_of_plots
        })
      }
      setErrors({})
      setFormSubmitted(false)
      pendingNavigationRef.current = null
      const targetPath = typeof to === 'string' ? to : (id ? `/projects/${id}` : '/projects')
      navigate(targetPath, options)
      return false
    }
  })

  const handleBack = () => {
    if (id) {
      navigate(`/projects/${id}`)
    } else {
      navigate('/projects')
    }
  }

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="mb-8">
            <div className="h-24 bg-neutral-200 rounded-lg"></div>
          </div>
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-96"></div>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-error-light border border-error-light rounded-lg p-4">
          <div className="flex items-center">
            <i className="fas fa-exclamation-triangle text-error mr-3"></i>
            <div>
              <h3 className="text-error-dark font-semibold">Project Not Found</h3>
              <p className="text-error">The project you're looking for doesn't exist or you don't have access to it.</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-neutral-50">
      <div className="mx-auto w-full max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center">
              <button
                type="button"
                onClick={handleBack}
                className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                title="Back to Project"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-warehouse text-white text-xl"></i>
              </div>
              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Edit Project</h1>
                <p className="text-neutral-600 text-lg">Update project details</p>
              </div>
            </div>
          </div>
        </div>

        <div>
          <form
            id="project-form"
            onSubmit={handleSubmit}
            className="bg-background-secondary rounded-2xl shadow-lg border border-neutral-200"
            aria-labelledby="form-title"
            noValidate
          >
            <div className="px-8 py-5 border-b border-neutral-200 bg-neutral-50">
              <h2 id="form-title" className="text-lg font-bold text-neutral-900 flex items-center">
                <i className="fas fa-warehouse text-primary mr-3"></i>
                Project Information
              </h2>
              <p className="text-sm text-neutral-600 mt-1 ml-8">Basic details about the project</p>
            </div>

            <div className="px-8 py-6">
              <div className="space-y-6">
                {/* Project Name */}
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-neutral-700 mb-1">
                    Project Name<span className="text-error"> *</span>
                  </label>
                  <input
                    id="name"
                    type="text"
                    value={formData.name || ''}
                    onChange={(e) => updateField('name', e.target.value)}
                    placeholder="e.g., Green Valley Residency"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.name ? 'border-error focus:ring-error/20' : ''}`}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? 'name-error' : undefined}
                    required
                  />
                  {errors.name && (
                    <p id="name-error" className="text-xs text-error mt-1" role="alert">
                      {errors.name}
                    </p>
                  )}
                </div>

                {/* Description */}
                <div>
                  <label htmlFor="description" className="block text-sm font-medium text-neutral-700 mb-1">
                    Description
                  </label>
                  <textarea
                    id="description"
                    value={formData.description || ''}
                    onChange={(e) => updateField('description', e.target.value)}
                    placeholder="Enter project description (optional)"
                    rows={4}
                    className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none"
                  />
                </div>

                {/* Address */}
                <div>
                  <label htmlFor="address" className="block text-sm font-medium text-neutral-700 mb-1">
                    Project Address<span className="text-error"> *</span>
                  </label>
                  <textarea
                    id="address"
                    value={formData.address || ''}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="e.g., 123 Main Street, City, State, ZIP"
                    rows={3}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none ${errors.address ? 'border-error focus:ring-error/20' : ''}`}
                    aria-invalid={!!errors.address}
                    aria-describedby={errors.address ? 'address-error' : undefined}
                    required
                  />
                  {errors.address && (
                    <p id="address-error" className="text-xs text-error mt-1" role="alert">
                      {errors.address}
                    </p>
                  )}
                  <p className="text-xs text-neutral-500 mt-1">
                    Enter a proper address with street name, city, state, and ZIP code
                  </p>
                </div>

                {/* Number of Plots */}
                <div>
                  <label htmlFor="number_of_plots" className="block text-sm font-medium text-neutral-700 mb-1">
                    Number of Plots<span className="text-error"> *</span>
                  </label>
                  <input
                    id="number_of_plots"
                    type="number"
                    value={formData.number_of_plots || ''}
                    onFocus={(e) => {
                      // Auto-select all text when input is focused for better UX
                      e.target.select()
                    }}
                    onChange={(e) => {
                      const inputValue = e.target.value
                      // Allow empty string, 0, or valid positive numbers
                      if (inputValue === '') {
                        updateField('number_of_plots', 0)
                      } else {
                        const numValue = parseInt(inputValue, 10)
                        // Allow 0 and positive numbers
                        if (!isNaN(numValue) && numValue >= 0) {
                          updateField('number_of_plots', numValue)
                        }
                      }
                    }}
                    min={0}
                    placeholder="e.g., 20"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.number_of_plots ? 'border-error focus:ring-error/20' : ''}`}
                    aria-invalid={!!errors.number_of_plots}
                    aria-describedby={errors.number_of_plots ? 'number_of_plots-error' : undefined}
                    required
                  />
                  {errors.number_of_plots && (
                    <p id="number_of_plots-error" className="text-xs text-error mt-1" role="alert">
                      {errors.number_of_plots}
                    </p>
                  )}
                  {formData.number_of_plots && formData.number_of_plots > 0 && (
                    <p className="text-xs text-neutral-500 mt-1">
                      This will create a {formData.number_of_plots}×{formData.number_of_plots} grid ({formData.number_of_plots * formData.number_of_plots} boxes total)
                    </p>
                  )}
                </div>
              </div>

              {/* Form Actions */}
              <div className="mt-8 flex items-center justify-end gap-4 pt-6 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={handleBack}
                  className="px-6 py-2.5 text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 transition-colors duration-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Updating...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save mr-2"></i>
                      Update Project
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

