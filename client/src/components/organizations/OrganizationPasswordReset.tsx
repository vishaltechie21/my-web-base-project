import React, { useState } from 'react'
import PasswordInput from '../../components/PasswordInput'
import Swal from 'sweetalert2'
import { supabase } from '../../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import { hashPassword, generateTempPassword } from '../../utils/hash'
import { validatePasswordLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/inputSanitizers'
import { createEmployeeTimelineEvent } from '../../utils/employeeTimelineUtils'
import type { CrmUserProfile } from '../../types/user'

type Props = {
  organization: CrmUserProfile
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
      const hashed = await hashPassword(password)
      const { error: updateError } = await supabase
        .from('users')
        .update({ password_hash: hashed, updated_at: new Date().toISOString() })
        .eq('id', organization.id)

      if (updateError) throw updateError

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
      <div className="flex items-center gap-3 mt-3">
        <button type="button" onClick={generate} className="px-3 py-2 bg-neutral-200 text-neutral-800 text-sm font-medium rounded-md hover:bg-neutral-300 transition-colors">
          Generate
        </button>
        <button type="button" onClick={reset} disabled={loading} className="px-3 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50">
          Reset Password
        </button>
      </div>
    </div>
  )
}
