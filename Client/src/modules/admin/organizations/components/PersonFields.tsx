import { useState } from 'react'
import PasswordInput from '@shared/components/PasswordInput'
import { Button, FormField, FormGrid, Input } from '@shared/components/ui'
import { CONTROL_BASE, CONTROL_DENSITY } from '@shared/components/ui/form-density'
import {
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  sanitizeAlphabeticInput,
  validateEmailFormat,
  validateNameInput,
  validatePasswordLength,
} from '@shared/utils/inputSanitizers'
import { useEmailAvailability } from '../hooks/useEmailAvailability'
import { PASSWORD_HINT, cleanPhone, phoneError, type PersonValues } from '../utils/person'

interface PersonFieldsProps {
  value: PersonValues
  onChange: (patch: Partial<PersonValues>) => void
  nameLabel?: string
  namePlaceholder?: string
  /** The organization owner has no mobile number on this form. */
  withPhone?: boolean
}

/** Name, email, mobile, password and photo of one login, checked while typing. */
export default function PersonFields({
  value,
  onChange,
  nameLabel = 'Full name',
  namePlaceholder = 'Full name',
  withPhone = true,
}: PersonFieldsProps) {
  const [nameNote, setNameNote] = useState<string | null>(null)
  const { checking, available, takenReason } = useEmailAvailability(value.email)
  const emailError = value.email.trim() ? validateEmailFormat(value.email) || takenReason : null

  return (
    <div className="flex flex-col gap-2.5">
      <FormGrid columns={withPhone ? 4 : 3}>
        <FormField label={nameLabel} required error={nameNote}>
          <Input
            value={value.name}
            placeholder={namePlaceholder}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            onChange={(event) => {
              const typed = event.target.value
              const name = sanitizeAlphabeticInput(typed)
              setNameNote(validateNameInput(name, typed))
              onChange({ name })
            }}
          />
        </FormField>
        <FormField
          label="Login email"
          required
          error={emailError}
          hint={available ? <span className="text-success">Email available</span> : undefined}
        >
          <Input
            type="email"
            value={value.email}
            placeholder="name@example.com"
            maxLength={MAX_EMAIL_LENGTH}
            autoComplete="off"
            onChange={(event) => onChange({ email: event.target.value.toLowerCase() })}
            trailing={
              checking ? (
                <i className="fas fa-spinner fa-spin" aria-label="Checking email" />
              ) : available ? (
                <i className="fas fa-circle-check text-success" aria-hidden />
              ) : undefined
            }
          />
        </FormField>
        {withPhone && (
          <FormField label="Mobile number" required error={value.phone ? phoneError(value.phone) : null}>
            <Input
              type="tel"
              inputMode="numeric"
              value={value.phone}
              placeholder="10-digit number"
              autoComplete="off"
              onChange={(event) => onChange({ phone: cleanPhone(event.target.value) })}
            />
          </FormField>
        )}
        <FormField
          label="Password"
          required
          error={value.password ? validatePasswordLength(value.password) : null}
          hint={PASSWORD_HINT}
        >
          <PasswordInput
            value={value.password}
            placeholder="Set a password"
            aria-label="Password"
            maxLength={MAX_PASSWORD_LENGTH}
            autoComplete="new-password"
            onChange={(event) => onChange({ password: event.target.value })}
            className={`${CONTROL_BASE} ${CONTROL_DENSITY.compact}`}
          />
        </FormField>
      </FormGrid>
      <PhotoField photo={value.photo} onChange={onChange} />
    </div>
  )
}

function PhotoField({ photo, onChange }: { photo: string | null; onChange: (patch: Partial<PersonValues>) => void }) {
  const [error, setError] = useState<string | null>(null)

  const choose = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setError(null)
      onChange({ photo: String(reader.result), photoFile: file })
    }
    reader.onerror = () => setError('This image could not be read. Choose another file.')
    reader.readAsDataURL(file)
  }

  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-400">
        {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <i className="fas fa-image" aria-hidden />}
      </span>
      {photo ? (
        <Button size="sm" variant="secondary" icon="fas fa-times" onClick={() => onChange({ photo: null, photoFile: null })}>
          Remove photo
        </Button>
      ) : (
        <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 focus-within:ring-2 focus-within:ring-primary/40 hover:bg-neutral-50">
          <i className="fas fa-upload" aria-hidden />
          Upload photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => choose(event.target.files?.[0])}
          />
        </label>
      )}
      <span className={`text-[11px] ${error ? 'text-error' : 'text-neutral-400'}`} role={error ? 'alert' : undefined}>
        {error ?? 'Optional. JPG, PNG or WebP.'}
      </span>
    </div>
  )
}
