import { useState } from 'react'
import { Button } from '@shared/components/ui'
import PasswordInput from '@shared/components/PasswordInput'
import Swal from 'sweetalert2'
import { UserService } from '@shared/api/userService'
import { useProfile } from '@shared/hooks/useProfile'
import { generateTempPassword } from '@shared/utils/hash'
import { validatePasswordLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '@shared/utils/inputSanitizers'
import { createEmployeeTimelineEvent } from '@shared/utils/employeeTimelineUtils'
import type { CrmUserProfile } from '@shared/types/user'
import { OrganizationAdminApi } from '../api/organizationAdminApi'

type Props = {
  /** An organization, or a manager or agent in one. */
  organization: Pick<CrmUserProfile, 'id' | 'name' | 'role'>
  className?: string
}

export default function OrganizationPasswordReset({ organization, className }: Props) {
  const { data: currentUser } = useProfile()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const generate = () => {
    const pwd = generateTempPassword()
    setPassword(pwd)
    setError(validatePasswordLength(pwd))
  }

  const reset = async () => {
    const e = validatePasswordLength(password)
    setError(e)
    if (e) {
      await Swal.fire({ title: 'Invalid Password', text: e, icon: 'error', confirmButtonText: 'OK' })
      return
    }

    setLoading(true)
    try {
      // Hashed on the server
      if (organization.role === 'organization') {
        await OrganizationAdminApi.updateDetails(organization.id, { password })
      } else {
        await UserService.updateEmployeeProfile(organization.id, { password })
      }

      if (currentUser) {
        await createEmployeeTimelineEvent(currentUser, {
          employee_id: organization.id,
          event_type: 'profile_updated',
          event_subtype: 'password_reset',
          title: 'Password Reset',
          description: `Password reset for ${organization.name}`,
          metadata: { reset_by: currentUser.id }
        })
      }

      const successMessage = organization.role === 'agent' 
        ? 'Agent password is updated' 
        : organization.role === 'manager'
        ? 'Manager password is updated'
        : 'Organization password has been updated.'

      await Swal.fire({ title: 'Password Reset', text: successMessage, icon: 'success', confirmButtonText: 'OK' })
      setPassword('')
      setError(null)
    } catch (err) {
      await Swal.fire({ title: 'Error', text: err instanceof Error ? err.message : 'Failed to reset password', icon: 'error', confirmButtonText: 'OK' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={className || ''}>
      <label className="block text-sm font-medium text-neutral-700 mb-1">New Password</label>
      <PasswordInput
        id="organization-new-password"
        value={password}
        onChange={(e) => {
          const v = e.target.value
          setPassword(v)
          setError(validatePasswordLength(v))
        }}
        minLength={MIN_PASSWORD_LENGTH}
        maxLength={MAX_PASSWORD_LENGTH}
        className={`w-full px-3 py-2 border rounded-md focus:ring-2 transition-colors ${
          error ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-primary'
        }`}
        placeholder="Enter or generate a new password"
      />
      {error && <p className="mt-1 text-xs text-error" role="alert">{error}</p>}
      <div className="mt-2 flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={generate}>Generate</Button>
        <Button size="sm" variant="secondary" icon="fas fa-key" loading={loading} onClick={() => void reset()}>Reset Password</Button>
      </div>
    </div>
  )
}
