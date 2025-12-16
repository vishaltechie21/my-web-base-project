import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { supabase } from '../../../supabase/lib/supabase'
import { hashPassword, verifyPassword } from '../../utils/hash'
import type { CrmUserProfile } from '../../types/user'
import { ExportService } from '../../services/exportService'
import Swal from 'sweetalert2'
import Avatar from '../../components/Avatar'
import PasswordInput from '../../components/PasswordInput'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, MAX_PHONE_LENGTH } from '../../utils/inputSanitizers'
import { normalizePhone } from '../../utils/phoneUtils'

export default function ProfileSettings() {
  const { data: profile, loading: profileLoading } = useProfile()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'preferences'>('profile')
  const isAdministrator = profile?.role === 'administrator'
  const [profileImage, setProfileImage] = useState<string | null>(null)
  const [profileImageError, setProfileImageError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null)
  const [initialProfileData, setInitialProfileData] = useState<{
    name: string
    email: string
    phone: string
    profileImage: string | null
  } | null>(null)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  // Profile form state
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: ''
  })
  
  // Security form state
  const [securityData, setSecurityData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  
  // Preferences form state
  const [preferences, setPreferences] = useState({
    notifications: true,
    darkMode: false
  })

  // Download modal state
  const [showDownloadModal, setShowDownloadModal] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadOptions, setDownloadOptions] = useState({
    leads: false,
    deals: false
  })
  const [hasLeadsData, setHasLeadsData] = useState(false)
  const [hasDealsData, setHasDealsData] = useState(false)

  // Load profile data
  useEffect(() => {
    if (!profile) {
      return
    }

    // Convert phone to string, handling null/undefined/numbers
    // Normalize phone to remove any non-digit characters that might be in DB
    const rawPhone = profile.phone != null ? String(profile.phone) : ''
    const phoneValue = normalizePhone(rawPhone) || rawPhone

    const nextInitial = {
      name: profile.name,
      email: profile.email,
      phone: phoneValue,
      profileImage: profile.profile_image ?? null
    }

    setInitialProfileData((prev) => {
      const isSame =
        prev?.name === nextInitial.name &&
        prev?.email === nextInitial.email &&
        prev?.phone === nextInitial.phone &&
        prev?.profileImage === nextInitial.profileImage

      if (isSame) {
        return prev
      }

      setFormData({
        name: nextInitial.name,
        email: nextInitial.email,
        phone: nextInitial.phone
      })
      setProfileImage(nextInitial.profileImage)
      return nextInitial
    })
  }, [profile])

  useEffect(() => {
    if (profile?.role !== 'administrator' && activeTab === 'security') {
      setActiveTab('profile')
    }
  }, [activeTab, profile?.role])

  const MAX_PROFILE_IMAGE_BYTES = 250 * 1024

  const handleProfileImageChange = async (file?: File) => {
    setProfileImageError(null)

    if (!file) {
      setProfileImage(null)
      window.dispatchEvent(new CustomEvent('profile-image-preview', { detail: { image: null } }))
      return
    }

    // Validate file type - only JPG and PNG allowed
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png']
    const fileType = file.type.toLowerCase()
    if (!allowedTypes.includes(fileType)) {
      setProfileImageError('Only JPG and PNG formats are allowed.')
      return
    }

    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setProfileImageError('Profile image must be under 2MB.')
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setProfileImage(dataUrl)
      window.dispatchEvent(new CustomEvent('profile-image-preview', { detail: { image: dataUrl } }))
    } catch (error) {
      console.error('Error reading profile image:', error)
      setProfileImageError('Unable to read profile image. Please try a different file.')
    }
  }

  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result)
        } else {
          reject(new Error('Invalid image format'))
        }
      }
      reader.onerror = () => reject(reader.error ?? new Error('Unable to read image'))
      reader.readAsDataURL(file)
    })
  }

  useEffect(() => {
    if (!initialProfileData) {
      setHasUnsavedChanges(false)
      return
    }

    const isDirty =
      formData.name !== initialProfileData.name ||
      formData.email !== initialProfileData.email ||
      formData.phone !== initialProfileData.phone ||
      profileImage !== initialProfileData.profileImage

    setHasUnsavedChanges((prev) => (prev === isDirty ? prev : isDirty))
  }, [formData, profileImage, initialProfileData])

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) {
        return
      }
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [hasUnsavedChanges])

  useEffect(() => {
    const detail = hasUnsavedChanges
      ? {
          disabled: true,
          message: 'You have unsaved profile changes. Please save or discard them before leaving this page.'
        }
      : { disabled: false }

    window.dispatchEvent(
      new CustomEvent('lead-profile-edit-state-change', {
        detail
      })
    )

    return () => {
      if (hasUnsavedChanges) {
        window.dispatchEvent(
          new CustomEvent('lead-profile-edit-state-change', {
            detail: { disabled: false }
          })
        )
      }
    }
  }, [hasUnsavedChanges])

  useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent('lead-profile-edit-state-change', {
          detail: { disabled: false }
        })
      )
    }
  }, [])

  // Check if data exists for download (only for organizations)
  useEffect(() => {
    if (profile?.role === 'organization' && profile?.id) {
      const checkData = async () => {
        const [leads, deals] = await Promise.all([
          ExportService.hasLeadsData(profile.id),
          ExportService.hasDealsData(profile.id)
        ])
        setHasLeadsData(leads)
        setHasDealsData(deals)
      }
      checkData()
    }
  }, [profile?.role, profile?.id])

  const resetProfileForm = () => {
    if (!initialProfileData) {
      return
    }

    setFormData({
      name: initialProfileData.name,
      email: initialProfileData.email,
      phone: initialProfileData.phone
    })
    setProfileImage(initialProfileData.profileImage)
    setProfileImageError(null)

    window.dispatchEvent(
      new CustomEvent('profile-image-preview', {
        detail: { image: initialProfileData.profileImage }
      })
    )
  }

  const submitProfileUpdate = async (): Promise<boolean> => {
    if (!profile) {
      return false
    }

    setSaving(true)
    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: formData.name,
          email: formData.email,
          phone: formData.phone || null,
          profile_image: profileImage,
          updated_at: new Date().toISOString()
        })
        .eq('id', profile.id)

      if (error) {
        throw error
      }

      // Update local session
      const savedSession = localStorage.getItem('user_session')
      if (savedSession) {
        const parsed = JSON.parse(savedSession)
        parsed.name = formData.name
        parsed.email = formData.email
        parsed.phone = formData.phone
        parsed.profile_image = profileImage
        localStorage.setItem('user_session', JSON.stringify(parsed))
      }

      window.dispatchEvent(new CustomEvent('profile-image-preview', { detail: { image: profileImage } }))
      window.dispatchEvent(new Event('sessionUpdated'))

      setInitialProfileData({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        profileImage
      })
      setHasUnsavedChanges(false)

      await Swal.fire({
        icon: 'success',
        title: 'Profile Updated',
        text: 'Your profile has been updated successfully.',
        timer: 2000,
        showConfirmButton: false
      })
      return true
    } catch (error) {
      console.error('Error updating profile:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Update Failed',
        text: 'Failed to update profile. Please try again.',
      })
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleProfileUpdate = async (event?: React.FormEvent) => {
    event?.preventDefault()
    await submitProfileUpdate()
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    // Show loading popup
    Swal.fire({
      title: 'Updating Password...',
      text: 'Please wait while we update your password.',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading()
      }
    })

    // Validation checks
    if (securityData.newPassword !== securityData.confirmPassword) {
      await Swal.fire({
        icon: 'error',
        title: 'Password Mismatch',
        text: 'New password and confirmation do not match.',
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#ef4444'
      })
      return
    }

    const newPasswordError = validatePasswordLength(securityData.newPassword)
    if (newPasswordError) {
      await Swal.fire({
        icon: 'error',
        title: 'Invalid Password',
        text: newPasswordError,
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#ef4444'
      })
      return
    }

    if (securityData.currentPassword.length === 0) {
      await Swal.fire({
        icon: 'error',
        title: 'Current Password Required',
        text: 'Please enter your current password.',
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#ef4444'
      })
      return
    }

    setSaving(true)
    try {
      // First, get the current user's password hash to verify the current password
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('password_hash')
        .eq('id', profile.id)
        .single()

      if (userError || !userData) {
        throw new Error('Failed to fetch user data')
      }

      // Verify the current password
      const isCurrentPasswordValid = await verifyPassword(securityData.currentPassword, userData.password_hash)
      
      if (!isCurrentPasswordValid) {
        await Swal.fire({
          icon: 'error',
          title: 'Invalid Current Password',
          text: 'The current password you entered is incorrect. Please try again.',
          confirmButtonText: 'Try Again',
          confirmButtonColor: '#ef4444'
        })
        return
      }

      // Hash the new password
      const hashedNewPassword = await hashPassword(securityData.newPassword)

      // Update the password in the database
      const { error } = await supabase
        .from('users')
        .update({
          password_hash: hashedNewPassword,
          updated_at: new Date().toISOString()
        })
        .eq('id', profile.id)

      if (error) throw error

      // Clear form data
      setSecurityData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      })

      // Success popup with custom styling
      await Swal.fire({
        icon: 'success',
        title: 'Password Updated Successfully!',
        text: 'Your password has been changed and is now active.',
        confirmButtonText: 'Great!',
        confirmButtonColor: '#2d659c',
        timer: 3000,
        timerProgressBar: true,
        showConfirmButton: true,
        customClass: {
          popup: 'swal2-popup-custom',
          title: 'swal2-title-custom'
        }
      })
    } catch (error) {
      console.error('Error updating password:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Password Update Failed',
        text: 'We encountered an error while updating your password. Please try again or contact support if the problem persists.',
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#ef4444',
        customClass: {
          popup: 'swal2-popup-custom',
          title: 'swal2-title-custom'
        }
      })
    } finally {
      setSaving(false)
    }
  }

  const handlePreferencesUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    setSaving(true)
    try {
      // Note: You might want to store preferences in a separate table or as JSON
      const { error } = await supabase
        .from('users')
        .update({
          updated_at: new Date().toISOString()
        })
        .eq('id', profile.id)

      if (error) throw error

      await Swal.fire({
        icon: 'success',
        title: 'Preferences Updated',
        text: 'Your preferences have been updated successfully.',
        timer: 2000,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Error updating preferences:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Update Failed',
        text: 'Failed to update preferences. Please try again.',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleTabChange = async (tab: 'profile' | 'security' | 'preferences') => {
    if (tab === activeTab) {
      return
    }

    if (hasUnsavedChanges && activeTab === 'profile') {
      const result = await Swal.fire({
        icon: 'warning',
        title: 'Unsaved Changes',
        text: 'You have unsaved changes to your profile. What would you like to do?',
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: 'Save Changes',
        denyButtonText: 'Discard Changes',
        cancelButtonText: 'Cancel'
      })

      if (result.isDismissed) {
        return
      }

      if (result.isConfirmed) {
        const saved = await submitProfileUpdate()
        if (!saved) {
          return
        }
      }

      if (result.isDenied) {
        resetProfileForm()
      }
    }

    setActiveTab(tab)
  }

  const handleDownloadClick = () => {
    setShowDownloadModal(true)
    setDownloadOptions({ leads: false, deals: false })
  }

  const handleDownload = async () => {
    if (!profile?.id || (!downloadOptions.leads && !downloadOptions.deals)) {
      await Swal.fire({
        icon: 'warning',
        title: 'Selection Required',
        text: 'Please select at least one option to download.',
        confirmButtonText: 'OK'
      })
      return
    }

    setDownloading(true)
    setShowDownloadModal(false)

    try {
      Swal.fire({
        title: 'Preparing Download...',
        text: 'Please wait while we prepare your data.',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      if (downloadOptions.leads && downloadOptions.deals) {
        await ExportService.exportLeadsAndDeals(profile.id)
        await Swal.fire({
          icon: 'success',
          title: 'Download Complete!',
          text: 'Your leads and deals data has been downloaded successfully.',
          confirmButtonText: 'OK'
        })
      } else if (downloadOptions.leads) {
        await ExportService.exportLeads(profile.id)
        await Swal.fire({
          icon: 'success',
          title: 'Download Complete!',
          text: 'Your leads data has been downloaded successfully.',
          confirmButtonText: 'OK'
        })
      } else if (downloadOptions.deals) {
        await ExportService.exportDeals(profile.id)
        await Swal.fire({
          icon: 'success',
          title: 'Download Complete!',
          text: 'Your deals data has been downloaded successfully.',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Download error:', error)
      const errorMessage = error instanceof Error ? error.message : 'Failed to download data'
      
      if (errorMessage.includes('No data available')) {
        await Swal.fire({
          icon: 'info',
          title: 'No Data Available',
          text: 'There is no data available to export for the selected option(s).',
          confirmButtonText: 'OK'
        })
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'Download Failed',
          text: 'An error occurred while downloading your data. Please try again.',
          confirmButtonText: 'OK'
        })
      }
    } finally {
      setDownloading(false)
    }
  }

  if (profileLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="mb-8">
            <div className="bg-neutral-200 rounded-lg p-6 h-24"></div>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <div className="bg-white rounded-lg shadow-lg p-6 h-96"></div>
            </div>
            <div className="lg:col-span-2">
              <div className="bg-white rounded-lg shadow-lg p-6 h-96"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="rounded-lg bg-error-light p-4">
          <div className="flex">
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error-dark">Profile Not Found</h3>
              <div className="mt-2 text-sm text-error">Unable to load profile data.</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-cog text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Profile Settings</h1>
            <p className="text-neutral-600 text-lg">
              Manage your account settings and preferences
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Sidebar */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow-lg border">
            {/* Profile Summary */}
            <div className="p-6 border-b border-neutral-200">
              <div className="flex items-center space-x-4">
                <Avatar name={profile.name} imageSrc={profileImage} size="lg" />
                <div>
                  <h3 className="text-lg font-semibold text-neutral-900">{profile.name}</h3>
                  <p className="text-sm text-neutral-500 capitalize">{profile.role}</p>
                  {profile.role === 'administrator' && (
                    <div className="inline-flex px-2 py-1 rounded-full text-xs font-medium mt-1 bg-primary text-white">
                      <i className="fas fa-crown mr-1"></i>
                      Full Access
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="p-4">
              <nav className="space-y-2">
                <button
                  onClick={() => {
                    void handleTabChange('profile')
                  }}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 ${
                    activeTab === 'profile'
                      ? 'bg-primary text-white'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <i className="fas fa-user mr-3"></i>
                  Profile Information
                </button>
                {profile?.role === 'administrator' && (
                  <button
                    onClick={() => {
                      void handleTabChange('security')
                    }}
                    className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 ${
                      activeTab === 'security'
                        ? 'bg-primary text-white'
                        : 'text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <i className="fas fa-shield-alt mr-3"></i>
                    Security & Password
                  </button>
                )}
                <button
                  onClick={() => {
                    void handleTabChange('preferences')
                  }}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 ${
                    activeTab === 'preferences'
                      ? 'bg-primary text-white'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <i className="fas fa-cog mr-3"></i>
                  Preferences
                </button>
              </nav>
            </div>

          </div>
        </div>

        {/* Main Content */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg shadow-lg border">
            {/* Profile Information Tab */}
            {activeTab === 'profile' && (
              <div className="p-6">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold text-neutral-900 mb-2">Profile Information</h2>
                  <p className="text-neutral-600">Update your personal information and account details.</p>
                </div>

                <form onSubmit={handleProfileUpdate} className="space-y-6">
                  <div className="flex flex-col gap-6 lg:flex-row">
                    <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 lg:w-72">
                      <h3 className="text-sm font-semibold text-neutral-700 mb-3">Profile Photo</h3>
                      <div className="flex flex-col items-center gap-4">
                        <Avatar name={profile.name} imageSrc={profileImage} size="lg" />
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full justify-center">
                          {profileImage ? (
                            <button
                              type="button"
                              onClick={() => handleProfileImageChange(undefined)}
                              className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200"
                            >
                              <i className="fas fa-times"></i>
                              Remove Photo
                            </button>
                          ) : (
                            <label className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                              <i className="fas fa-upload"></i>
                              Upload Photo
                              <input
                                type="file"
                                accept="image/jpeg,image/jpg,image/png,image/webp"
                                className="hidden"
                                onChange={(event) => handleProfileImageChange(event.target.files?.[0])}
                              />
                            </label>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 text-center">JPG or PNG • 250KB • Appears in navigation and team views</p>
                      </div>
                      {profileImageError && (
                        <p className="mt-3 text-xs font-semibold text-error">{profileImageError}</p>
                      )}
                    </div>

                    <div className="space-y-6 lg:flex-1">
                      <div>
                        <label htmlFor="name" className="block text-sm font-medium text-neutral-700 mb-2">
                          Full Name
                        </label>
                        <input
                          type="text"
                          id="name"
                          value={formData.name}
                          onChange={(e) => {
                            const originalValue = e.target.value
                            const sanitized = sanitizeAlphabeticInput(originalValue)
                            setFormData({ ...formData, name: sanitized })
                            const error = validateNameInput(sanitized, originalValue)
                            setNameError(error)
                          }}
                          onBlur={(e) => {
                            const error = validateNameInput(e.target.value)
                            setNameError(error)
                          }}
                          maxLength={MAX_NAME_LENGTH}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent ${
                            nameError
                              ? 'border-error focus:ring-error'
                              : 'border-neutral-300'
                          } bg-neutral-50 text-neutral-500`}
                          disabled
                        />
                        {nameError && (
                          <p className="mt-1 text-xs text-error" role="alert">
                            {nameError}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="email" className="block text-sm font-medium text-neutral-700 mb-2">
                          Email Address
                        </label>
                        <input
                          type="email"
                          id="email"
                          value={formData.email}
                          onChange={(e) => {
                            const value = e.target.value
                            setFormData({ ...formData, email: value })
                            const error = validateInputLength(value, 'email')
                            setEmailError(error)
                          }}
                          maxLength={MAX_EMAIL_LENGTH}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent ${
                            emailError
                              ? 'border-error focus:ring-error'
                              : 'border-neutral-300'
                          } ${
                            isAdministrator ? 'bg-white text-neutral-900' : 'bg-neutral-50 text-neutral-500'
                          }`}
                          disabled={!isAdministrator}
                        />
                        {emailError && (
                          <p className="mt-1 text-xs text-error" role="alert">
                            {emailError}
                          </p>
                        )}
                        <p className="text-xs text-neutral-500 mt-1">
                          {isAdministrator
                            ? 'Updating this email changes the username you use to sign in.'
                            : 'Contact your Administrator to request an email change.'}
                        </p>
                      </div>

                        <div>
                          <label htmlFor="phone" className="block text-sm font-medium text-neutral-700 mb-2">
                            Phone Number
                          </label>
                          <input
                            type="tel"
                            id="phone"
                            value={formData.phone}
                            onChange={(e) => {
                              const digitsOnly = normalizePhone(e.target.value)
                              setFormData({ ...formData, phone: digitsOnly })
                              const error = validateInputLength(digitsOnly, 'phone', MAX_PHONE_LENGTH)
                              setPhoneError(error)
                            }}
                            maxLength={MAX_PHONE_LENGTH}
                            className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent ${
                              phoneError
                                ? 'border-error focus:ring-error'
                                : 'border-neutral-300'
                            } ${
                              isAdministrator ? 'bg-white text-neutral-900' : 'bg-neutral-50 text-neutral-500'
                            }`}
                            disabled={!isAdministrator}
                            inputMode="tel"
                            pattern="\\d*"
                          />
                          {phoneError && (
                            <p className="mt-1 text-xs text-error" role="alert">
                              {phoneError}
                            </p>
                          )}
                          <p className="text-xs text-neutral-500 mt-1">
                            {isAdministrator
                              ? 'Digits only, max 10 characters.'
                              : 'Contact your Administrator to update your phone number.'}
                          </p>
                        </div>

                    </div>
                  </div>

                  <div className="flex flex-col gap-4 pt-6 border-t border-neutral-200 sm:flex-row sm:items-center sm:justify-end">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <button
                        type="submit"
                        disabled={!hasUnsavedChanges || saving}
                        className={`flex items-center justify-center gap-2 rounded-lg px-6 py-2 font-semibold transition-colors duration-200 ${
                          !hasUnsavedChanges || saving
                            ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                            : 'bg-primary text-white hover:bg-primary-dark'
                        }`}
                      >
                        {saving ? (
                          <>
                            <i className="fas fa-spinner fa-spin"></i>
                            Saving...
                          </>
                        ) : (
                          <>
                            <i className="fas fa-save"></i>
                            Save Changes
                          </>
                        )}
                      </button>

                      {profile.role === 'organization' && (
                        <button
                          type="button"
                          onClick={handleDownloadClick}
                          disabled={downloading}
                          className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                        >
                          <i className="fas fa-download"></i>
                          <span>Download Leads & Deals</span>
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              </div>
            )}

            {/* Security Tab */}
            {activeTab === 'security' && profile?.role === 'administrator' && (
              <div className="p-6">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold text-neutral-900 mb-2">Security & Password</h2>
                  <p className="text-neutral-600">
                    {profile?.role === 'administrator' 
                      ? 'Change your password to keep your account secure.'
                      : 'Password changes are restricted. Contact your administrator for password updates.'
                    }
                  </p>
                </div>

                <form onSubmit={handlePasswordChange} className="space-y-6">
                  <div>
                    <label htmlFor="currentPassword" className="block text-sm font-medium text-neutral-700 mb-2">
                      Current Password
                    </label>
                    <PasswordInput
                      id="currentPassword"
                      value={securityData.currentPassword}
                      onChange={(e) => setSecurityData({ ...securityData, currentPassword: e.target.value })}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent ${
                        profile?.role === 'administrator' 
                          ? 'bg-white text-neutral-900' 
                          : 'bg-neutral-50 text-neutral-500'
                      }`}
                      disabled={profile?.role !== 'administrator'}
                    />
                  </div>

                  <div>
                    <label htmlFor="newPassword" className="block text-sm font-medium text-neutral-700 mb-2">
                      New Password
                    </label>
                    <PasswordInput
                      id="newPassword"
                      value={securityData.newPassword}
                      onChange={(e) => setSecurityData({ ...securityData, newPassword: e.target.value })}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent ${
                        profile?.role === 'administrator' 
                          ? 'bg-white text-neutral-900' 
                          : 'bg-neutral-50 text-neutral-500'
                      }`}
                      disabled={profile?.role !== 'administrator'}
                    />
                    <p className="text-xs text-neutral-500 mt-1">
                      Password must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-medium text-neutral-700 mb-2">
                      Confirm New Password
                    </label>
                    <PasswordInput
                      id="confirmPassword"
                      value={securityData.confirmPassword}
                      onChange={(e) => {
                        const value = e.target.value
                        setSecurityData({ ...securityData, confirmPassword: value })
                        const error = validatePasswordLength(value)
                        setConfirmPasswordError(error)
                      }}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent ${
                        confirmPasswordError
                          ? 'border-error focus:ring-error'
                          : 'border-neutral-300'
                      } ${
                        profile?.role === 'administrator' 
                          ? 'bg-white text-neutral-900' 
                          : 'bg-neutral-50 text-neutral-500'
                      }`}
                      disabled={profile?.role !== 'administrator'}
                    />
                    {confirmPasswordError && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {confirmPasswordError}
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end pt-6 border-t border-neutral-200">
                    <button
                      type="submit"
                      disabled={profile?.role !== 'administrator' || saving}
                      className={`px-6 py-2 rounded-lg transition-colors duration-200 ${
                        profile?.role === 'administrator' && !saving
                          ? 'bg-primary text-white hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2'
                          : 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                      }`}
                    >
                      {saving ? (
                        <span className="flex items-center">
                          <i className="fas fa-spinner fa-spin mr-2"></i>
                          Updating...
                        </span>
                      ) : (
                        'Update Password'
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Preferences Tab */}
            {activeTab === 'preferences' && (
              <div className="p-6">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold text-neutral-900 mb-2">Preferences</h2>
                  <p className="text-neutral-600">Customize your experience and notification settings.</p>
                </div>

                <form onSubmit={handlePreferencesUpdate} className="space-y-6">
                  <div className="space-y-4">
                    {/* Push Notifications Toggle */}
                    <div className="flex items-center justify-between p-4 border border-neutral-200 rounded-lg hover:border-primary-200 transition-colors duration-200">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          <i className="fas fa-bell text-lg text-neutral-600"></i>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-neutral-900">Push Notifications</h3>
                          <p className="text-sm text-neutral-500">Receive notifications for important updates</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                          preferences.notifications 
                            ? 'bg-success-light text-success' 
                            : 'bg-neutral-100 text-neutral-500'
                        }`}>
                          {preferences.notifications ? 'ON' : 'OFF'}
                        </span>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={preferences.notifications}
                            onChange={(e) => setPreferences({ ...preferences, notifications: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className={`w-12 h-6 rounded-full transition-all duration-300 ease-in-out peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-primary/30 ${
                            preferences.notifications 
                              ? 'bg-success shadow-lg shadow-success/25' 
                              : 'bg-neutral-300'
                          }`}>
                            <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-transform duration-300 ease-in-out ${
                              preferences.notifications ? 'translate-x-6' : 'translate-x-0'
                            }`}></div>
                          </div>
                        </label>
                      </div>
                    </div>

                    {/* Dark Mode Toggle */}
                    <div className="flex items-center justify-between p-4 border border-neutral-200 rounded-lg hover:border-primary-200 transition-colors duration-200">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          <i className="fas fa-moon text-lg text-neutral-600"></i>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-neutral-900">Dark Mode</h3>
                          <p className="text-sm text-neutral-500">Switch to dark theme (coming soon)</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <span className="text-xs font-medium px-2 py-1 rounded-full bg-neutral-100 text-neutral-500">
                          OFF
                        </span>
                        <label className="relative inline-flex items-center cursor-not-allowed opacity-50">
                          <input
                            type="checkbox"
                            checked={preferences.darkMode}
                            onChange={(e) => setPreferences({ ...preferences, darkMode: e.target.checked })}
                            className="sr-only peer"
                            disabled
                          />
                          <div className="w-12 h-6 bg-neutral-300 rounded-full transition-all duration-300 ease-in-out peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-primary/30">
                            <div className="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-transform duration-300 ease-in-out translate-x-0"></div>
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-6 border-t border-neutral-200">
                    <button
                      type="submit"
                      disabled={saving}
                      className={`px-6 py-2 rounded-lg font-medium transition-all duration-200 flex items-center space-x-2 ${
                        saving
                          ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                          : 'bg-primary text-white hover:bg-primary-dark focus:outline-none focus:ring-4 focus:ring-primary/20'
                      }`}
                    >
                      {saving ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-neutral-500"></div>
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <i className="fas fa-save"></i>
                          <span>Save Preferences</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Download Modal */}
      {showDownloadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 backdrop-blur-sm transition-opacity"
            style={{
              backgroundColor: 'var(--color-background-overlay)',
              backdropFilter: 'blur(4px)'
            }}
            onClick={() => setShowDownloadModal(false)}
            aria-hidden="true"
          />
          {/* Modal */}
          <div className="relative bg-white rounded-lg shadow-lg border border-neutral-200 p-6 max-w-md w-full">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-neutral-900">Download Data</h3>
              <button
                onClick={() => setShowDownloadModal(false)}
                className="text-neutral-500 hover:text-neutral-700 transition-colors"
                type="button"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <p className="text-sm text-neutral-600 mb-6">
              Select the data you want to download. The data will be exported as an Excel file.
            </p>

            <div className="space-y-4 mb-6">
              <label className="flex items-center space-x-3 p-4 border border-neutral-200 rounded-lg cursor-pointer hover:border-primary-200 transition-colors">
                <input
                  type="checkbox"
                  checked={downloadOptions.leads}
                  onChange={(e) => setDownloadOptions({ ...downloadOptions, leads: e.target.checked })}
                  disabled={!hasLeadsData}
                  className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                />
                <div className="flex-1">
                  <div className="flex items-center space-x-2">
                    <i className="fas fa-user text-primary"></i>
                    <span className="font-medium text-neutral-900">Leads</span>
                  </div>
                  {!hasLeadsData && (
                    <p className="text-xs text-neutral-500 mt-1">No leads data available</p>
                  )}
                </div>
              </label>

              <label className="flex items-center space-x-3 p-4 border border-neutral-200 rounded-lg cursor-pointer hover:border-primary-200 transition-colors">
                <input
                  type="checkbox"
                  checked={downloadOptions.deals}
                  onChange={(e) => setDownloadOptions({ ...downloadOptions, deals: e.target.checked })}
                  disabled={!hasDealsData}
                  className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                />
                <div className="flex-1">
                  <div className="flex items-center space-x-2">
                    <i className="fas fa-handshake text-success"></i>
                    <span className="font-medium text-neutral-900">Deals</span>
                  </div>
                  {!hasDealsData && (
                    <p className="text-xs text-neutral-500 mt-1">No deals data available</p>
                  )}
                </div>
              </label>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowDownloadModal(false)}
                className="px-4 py-2 text-neutral-700 bg-neutral-100 rounded-lg hover:bg-neutral-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={(!downloadOptions.leads && !downloadOptions.deals) || downloading}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {downloading ? (
                  <span className="flex items-center space-x-2">
                    <i className="fas fa-spinner fa-spin"></i>
                    <span>Downloading...</span>
                  </span>
                ) : (
                  <span className="flex items-center space-x-2">
                    <i className="fas fa-download"></i>
                    <span>Download</span>
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}