import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { supabase } from '../../../supabase/lib/supabase'
import { hashPassword, verifyPassword } from '../../utils/hash'
import Swal from 'sweetalert2'
import Avatar from '../../components/Avatar'
import PasswordInput from '../../components/PasswordInput'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/inputSanitizers'
import Loader from '../../components/Loader'

export default function HrmsProfileSettings() {
  const { data: profile, loading: profileLoading } = useProfile()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'preferences'>('profile')
  const [profileImage, setProfileImage] = useState<string | null>(null)
  const [profileImageError, setProfileImageError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null)
  const [initialProfileData, setInitialProfileData] = useState<{
    name: string
    email: string
    profileImage: string | null
  } | null>(null)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  
  // Profile form state
  const [formData, setFormData] = useState({
    name: '',
    email: ''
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

  // Load profile data
  useEffect(() => {
    if (!profile) {
      return
    }

    const nextInitial = {
      name: profile.name,
      email: profile.email,
      profileImage: profile.profile_image ?? null
    }

    setInitialProfileData((prev) => {
      const isSame =
        prev?.name === nextInitial.name &&
        prev?.email === nextInitial.email &&
        prev?.profileImage === nextInitial.profileImage

      if (isSame) {
        return prev
      }

      setFormData({
        name: nextInitial.name,
        email: nextInitial.email
      })
      setProfileImage(nextInitial.profileImage)
      return nextInitial
    })
  }, [profile])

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
      setProfileImageError('Profile image must be under 250KB.')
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
      profileImage !== initialProfileData.profileImage

    setHasUnsavedChanges((prev) => (prev === isDirty ? prev : isDirty))
  }, [formData, profileImage, initialProfileData])

  const resetProfileForm = () => {
    if (!initialProfileData) {
      return
    }

    setFormData({
      name: initialProfileData.name,
      email: initialProfileData.email
    })
    setProfileImage(initialProfileData.profileImage)
    setProfileImageError(null)
    setNameError(null)
    setEmailError(null)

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
        parsed.profile_image = profileImage
        localStorage.setItem('user_session', JSON.stringify(parsed))
      }

      window.dispatchEvent(new CustomEvent('profile-image-preview', { detail: { image: profileImage } }))
      window.dispatchEvent(new Event('sessionUpdated'))

      setInitialProfileData({
        name: formData.name,
        email: formData.email,
        profileImage
      })
      setHasUnsavedChanges(false)

      await Swal.fire({
        icon: 'success',
        title: 'Profile Updated',
        text: 'Your profile has been updated successfully.',
        timer: 2000,
        showConfirmButton: false,
        confirmButtonColor: '#2d65bc'
      })
      return true
    } catch (error) {
      console.error('Error updating profile:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Update Failed',
        text: 'Failed to update profile. Please try again.',
        confirmButtonColor: '#d3322f'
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

    if (securityData.newPassword !== securityData.confirmPassword) {
      await Swal.fire({
        icon: 'error',
        title: 'Password Mismatch',
        text: 'New password and confirmation do not match.',
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#d3322f'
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
        confirmButtonColor: '#d3322f'
      })
      return
    }

    if (securityData.currentPassword.length === 0) {
      await Swal.fire({
        icon: 'error',
        title: 'Current Password Required',
        text: 'Please enter your current password.',
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#d3322f'
      })
      return
    }

    setSaving(true)
    try {
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('password_hash')
        .eq('id', profile.id)
        .single()

      if (userError || !userData) {
        throw new Error('Failed to fetch user data')
      }

      const isCurrentPasswordValid = await verifyPassword(securityData.currentPassword, userData.password_hash)
      
      if (!isCurrentPasswordValid) {
        await Swal.fire({
          icon: 'error',
          title: 'Invalid Current Password',
          text: 'The current password you entered is incorrect. Please try again.',
          confirmButtonText: 'Try Again',
          confirmButtonColor: '#d3322f'
        })
        return
      }

      const hashedNewPassword = await hashPassword(securityData.newPassword)

      const { error } = await supabase
        .from('users')
        .update({
          password_hash: hashedNewPassword,
          updated_at: new Date().toISOString()
        })
        .eq('id', profile.id)

      if (error) throw error

      setSecurityData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      })

      await Swal.fire({
        icon: 'success',
        title: 'Password Updated Successfully!',
        text: 'Your password has been changed and is now active.',
        confirmButtonText: 'Great!',
        confirmButtonColor: '#2d65bc',
        timer: 3000,
        timerProgressBar: true
      })
    } catch (error) {
      console.error('Error updating password:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Password Update Failed',
        text: 'We encountered an error while updating your password. Please try again or contact support if the problem persists.',
        confirmButtonText: 'Try Again',
        confirmButtonColor: '#d3322f'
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
      // Store preferences in localStorage for now
      localStorage.setItem('user_preferences', JSON.stringify(preferences))
      
      await Swal.fire({
        icon: 'success',
        title: 'Preferences Updated',
        text: 'Your preferences have been saved successfully.',
        timer: 2000,
        showConfirmButton: false,
        confirmButtonColor: '#2d65bc'
      })
    } catch (error) {
      console.error('Error updating preferences:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Update Failed',
        text: 'Failed to update preferences. Please try again.',
        confirmButtonColor: '#d3322f'
      })
    } finally {
      setSaving(false)
    }
  }

  const handleTabChange = (tab: 'profile' | 'security' | 'preferences') => {
    if (hasUnsavedChanges && activeTab === 'profile') {
      Swal.fire({
        title: 'Unsaved Changes',
        text: 'You have unsaved changes. Do you want to discard them?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Discard',
        cancelButtonText: 'Cancel',
        confirmButtonColor: '#d3322f',
        cancelButtonColor: '#6b7280'
      }).then((result) => {
        if (result.isConfirmed) {
          resetProfileForm()
          setActiveTab(tab)
        }
      })
    } else {
      setActiveTab(tab)
    }
  }

  if (profileLoading || loading) {
    return <Loader />
  }

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <p className="text-error font-semibold">Unable to load profile data.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-cog text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Profile Settings</h1>
            <p className="text-neutral-600 text-lg">Manage your account settings and preferences</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Sidebar */}
        <div className="lg:col-span-1">
          <div className="bg-background-secondary rounded-lg shadow-lg border">
            {/* Profile Summary */}
            <div className="p-6 border-b border-neutral-200">
              <div className="flex items-center space-x-4">
                <Avatar name={profile.name} imageSrc={profileImage} size="lg" />
                <div>
                  <h3 className="text-lg font-semibold text-neutral-900">{profile.name}</h3>
                  <p className="text-sm text-neutral-500 capitalize">{profile.role}</p>
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="p-4">
              <nav className="space-y-2">
                <button
                  onClick={() => handleTabChange('profile')}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 ${
                    activeTab === 'profile'
                      ? 'bg-primary text-white'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <i className="fas fa-user mr-3"></i>
                  Profile Information
                </button>
                <button
                  onClick={() => handleTabChange('security')}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 ${
                    activeTab === 'security'
                      ? 'bg-primary text-white'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <i className="fas fa-shield-alt mr-3"></i>
                  Security & Password
                </button>
                <button
                  onClick={() => handleTabChange('preferences')}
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
          <div className="bg-background-secondary rounded-lg shadow-lg border">
            {/* Profile Information Tab */}
            {activeTab === 'profile' && (
              <div className="p-6">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
                    <i className="fas fa-user text-primary"></i>
                    Profile Information
                  </h2>
                  <p className="text-neutral-600 text-sm mt-1">Update your personal information and account details.</p>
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
                                accept="image/jpeg,image/jpg,image/png"
                                className="hidden"
                                onChange={(event) => handleProfileImageChange(event.target.files?.[0])}
                              />
                            </label>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 text-center">JPG or PNG • 250KB max</p>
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
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            nameError
                              ? 'border-error focus:ring-error'
                              : 'border-neutral-300'
                          }`}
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
                            const error = validateInputLength(value, MAX_EMAIL_LENGTH, 'Email')
                            setFormData({ ...formData, email: value })
                            setEmailError(error)
                          }}
                          onBlur={(e) => {
                            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                            if (!emailRegex.test(e.target.value)) {
                              setEmailError('Please enter a valid email address.')
                            } else {
                              setEmailError(null)
                            }
                          }}
                          maxLength={MAX_EMAIL_LENGTH}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            emailError
                              ? 'border-error focus:ring-error'
                              : 'border-neutral-300'
                          }`}
                        />
                        {emailError && (
                          <p className="mt-1 text-xs text-error" role="alert">
                            {emailError}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 justify-end pt-4 border-t border-neutral-200">
                    <button
                      type="button"
                      onClick={resetProfileForm}
                      disabled={!hasUnsavedChanges || saving}
                      className="px-5 py-2 border border-neutral-200 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving || !hasUnsavedChanges || !!nameError || !!emailError}
                      className="px-6 py-2 bg-primary text-white rounded-lg font-semibold shadow hover:bg-primary-dark transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Security Tab */}
            {activeTab === 'security' && (
              <div className="p-6">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
                    <i className="fas fa-shield-alt text-primary"></i>
                    Security & Password
                  </h2>
                  <p className="text-neutral-600 text-sm mt-1">Change your password to keep your account secure.</p>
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
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Enter current password"
                    />
                  </div>

                  <div>
                    <label htmlFor="newPassword" className="block text-sm font-medium text-neutral-700 mb-2">
                      New Password
                    </label>
                    <PasswordInput
                      id="newPassword"
                      value={securityData.newPassword}
                      onChange={(e) => {
                        const value = e.target.value
                        setSecurityData({ ...securityData, newPassword: value })
                        const error = validatePasswordLength(value)
                        setPasswordError(error)
                        if (securityData.confirmPassword && value !== securityData.confirmPassword) {
                          setConfirmPasswordError('Passwords do not match.')
                        } else {
                          setConfirmPasswordError(null)
                        }
                      }}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                        passwordError ? 'border-error focus:ring-error' : 'border-neutral-300'
                      }`}
                      placeholder={`Between ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`}
                    />
                    {passwordError && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {passwordError}
                      </p>
                    )}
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
                        if (value !== securityData.newPassword) {
                          setConfirmPasswordError('Passwords do not match.')
                        } else {
                          setConfirmPasswordError(null)
                        }
                      }}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                        confirmPasswordError ? 'border-error focus:ring-error' : 'border-neutral-300'
                      }`}
                      placeholder="Confirm new password"
                    />
                    {confirmPasswordError && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {confirmPasswordError}
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end pt-4 border-t border-neutral-200">
                    <button
                      type="submit"
                      disabled={saving || !securityData.currentPassword || !securityData.newPassword || !securityData.confirmPassword || !!passwordError || !!confirmPasswordError}
                      className="px-6 py-2 bg-primary text-white rounded-lg font-semibold shadow hover:bg-primary-dark transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {saving ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Preferences Tab */}
            {activeTab === 'preferences' && (
              <div className="p-6">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
                    <i className="fas fa-cog text-primary"></i>
                    Preferences
                  </h2>
                  <p className="text-neutral-600 text-sm mt-1">Customize your application preferences.</p>
                </div>

                <form onSubmit={handlePreferencesUpdate} className="space-y-6">
                  <div className="space-y-4">
                    <label className="flex items-center justify-between p-4 border border-neutral-200 rounded-lg hover:bg-neutral-50 cursor-pointer">
                      <div>
                        <div className="text-sm font-medium text-neutral-900">Email Notifications</div>
                        <div className="text-xs text-neutral-500 mt-1">Receive email notifications for important updates</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={preferences.notifications}
                        onChange={(e) => setPreferences({ ...preferences, notifications: e.target.checked })}
                        className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                      />
                    </label>

                    <label className="flex items-center justify-between p-4 border border-neutral-200 rounded-lg hover:bg-neutral-50 cursor-pointer">
                      <div>
                        <div className="text-sm font-medium text-neutral-900">Dark Mode</div>
                        <div className="text-xs text-neutral-500 mt-1">Switch to dark theme (coming soon)</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={preferences.darkMode}
                        onChange={(e) => setPreferences({ ...preferences, darkMode: e.target.checked })}
                        disabled
                        className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary opacity-50"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end pt-4 border-t border-neutral-200">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-6 py-2 bg-primary text-white rounded-lg font-semibold shadow hover:bg-primary-dark transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {saving ? 'Saving...' : 'Save Preferences'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

