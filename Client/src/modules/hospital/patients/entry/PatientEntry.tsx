import { ageFromDob, earliestBirthDate, todayISO } from '@shared/validation/dates';
import { Button, Checkbox, Input, Textarea } from '@shared/components/ui';
import {
  EntryBanner,
  EntryField,
  EntryFieldSpan,
  EntryGrid,
  EntrySection,
} from '@shared/components/workbench';
import { formatDate } from '@hospital/dashboard/components/hospitalFormat';
import {
  BLOOD_GROUPS,
  GENDER_OPTIONS,
  MARITAL_OPTIONS,
  type usePatientForm,
} from './usePatientForm';
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';

/**
 * The patient record, as a workbench entry form.
 *
 * Pure layout — every rule lives in `usePatientForm`. The sections mirror how
 * a registration desk actually works: identity first, then how to reach them,
 * then the clinical background, with insurance and next-of-kin last because
 * they are the parts most often filled in later.
 */
export interface PatientEntryProps {
  form: ReturnType<typeof usePatientForm>;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

export function PatientEntry({ form }: PatientEntryProps) {
  const {
    form: values,
    setField,
    contacts,
    addContact,
    updateContact,
    removeContact,
    errors,
    record,
  } = form;

  const dobAge = ageFromDob(values.date_of_birth);
  const age = values.date_of_birth ? dobAge : values.age_years ? Number(values.age_years) : null;

  return (
    <div className="flex flex-col gap-3">
      <EntryBanner
        initials={initialsOf(values.full_name)}
        imageUrl={record?.profile_image_url}
        title={values.full_name || 'New patient'}
        code={record?.uhid ?? 'UHID allocated on save'}
        stats={[
          { label: 'Age', value: age === null ? '—' : `${age} y` },
          {
            label: 'Gender',
            value: GENDER_OPTIONS.find((o) => o.value === values.gender)?.label ?? '—',
          },
          { label: 'Registered', value: record ? formatDate(record.created_at) : '—' },
        ]}
      />

      <EntrySection title="Identity" icon="fa-solid fa-id-card">
        <EntryGrid>
          <EntryField label="Full name" htmlFor="p-name" required error={errors.full_name}>
            <Input
              id="p-name"
              value={values.full_name}
              invalid={Boolean(errors.full_name)}
              onChange={(e) => setField('full_name', e.target.value)}
              placeholder="As on the ID document"
            />
          </EntryField>

          <EntryField label="Gender" htmlFor="p-gender">
            <CreatableSelect
              id="p-gender"
              size="md"
              value={values.gender}
              onChange={(value) => setField('gender', value)}
              options={GENDER_OPTIONS}
            />
          </EntryField>

          <EntryField
            label="Date of birth"
            required
            htmlFor="p-dob"
            error={errors.date_of_birth}
            help="Give a date of birth, or an age when the date is not known."
          >
            <Input
              id="p-dob"
              type="date"
              min={earliestBirthDate()}
              max={todayISO()}
              value={values.date_of_birth}
              invalid={Boolean(errors.date_of_birth)}
              onChange={(e) => setField('date_of_birth', e.target.value)}
            />
          </EntryField>

          <EntryField
            label="Age"
            htmlFor="p-age"
            required
            error={errors.age_years}
            help={
              values.date_of_birth
                ? 'Calculated from the date of birth.'
                : 'Give an age, or a date of birth when it is known.'
            }
          >
            <Input
              id="p-age"
              type="number"
              min={0}
              max={130}
              value={values.date_of_birth ? String(dobAge ?? '') : values.age_years}
              disabled={Boolean(values.date_of_birth)}
              invalid={Boolean(errors.age_years)}
              onChange={(e) => setField('age_years', e.target.value)}
              trailing="years"
              placeholder="If date of birth is unknown"
            />
          </EntryField>

          <EntryField label="Blood group" htmlFor="p-blood">
            <CreatableSelect
              id="p-blood"
              size="md"
              value={values.blood_group}
              onChange={(value) => setField('blood_group', value)}
              emptyLabel="—"
              options={BLOOD_GROUPS.map((g) => ({ value: g, label: g }))}
            />
          </EntryField>

          <EntryField label="Marital status" htmlFor="p-marital">
            <CreatableSelect
              id="p-marital"
              size="md"
              value={values.marital_status}
              onChange={(value) => setField('marital_status', value)}
              emptyLabel="—"
              options={MARITAL_OPTIONS.map((m) => ({ value: m, label: m }))}
            />
          </EntryField>

          <EntryField label="Occupation" htmlFor="p-occupation">
            <Input
              id="p-occupation"
              value={values.occupation}
              onChange={(e) => setField('occupation', e.target.value)}
            />
          </EntryField>
        </EntryGrid>
      </EntrySection>

      <EntrySection title="Contact" icon="fa-solid fa-phone">
        <EntryGrid>
          <EntryField label="Mobile" htmlFor="p-mobile" required error={errors.mobile}>
            <Input
              id="p-mobile"
              type="tel"
              value={values.mobile}
              invalid={Boolean(errors.mobile)}
              onChange={(e) => setField('mobile', e.target.value)}
            />
          </EntryField>

          <EntryField label="Alternate mobile" htmlFor="p-alt-mobile" error={errors.alternate_mobile}>
            <Input
              id="p-alt-mobile"
              type="tel"
              value={values.alternate_mobile}
              invalid={Boolean(errors.alternate_mobile)}
              onChange={(e) => setField('alternate_mobile', e.target.value)}
            />
          </EntryField>

          <EntryField label="WhatsApp" htmlFor="p-whatsapp" error={errors.whatsapp_number}>
            <Input
              id="p-whatsapp"
              type="tel"
              value={values.whatsapp_number}
              invalid={Boolean(errors.whatsapp_number)}
              onChange={(e) => setField('whatsapp_number', e.target.value)}
            />
          </EntryField>

          <EntryField label="Email" htmlFor="p-email" error={errors.email}>
            <Input
              id="p-email"
              type="email"
              value={values.email}
              invalid={Boolean(errors.email)}
              onChange={(e) => setField('email', e.target.value)}
            />
          </EntryField>
        </EntryGrid>
      </EntrySection>

      <EntrySection title="Address" icon="fa-solid fa-location-dot">
        <EntryGrid>
          <EntryFieldSpan>
            <EntryField label="Address" htmlFor="p-address">
              <Textarea
                id="p-address"
                value={values.address_line}
                onChange={(e) => setField('address_line', e.target.value)}
                placeholder="House, street, locality"
              />
            </EntryField>
          </EntryFieldSpan>

          <EntryField label="City" htmlFor="p-city">
            <Input
              id="p-city"
              value={values.city}
              onChange={(e) => setField('city', e.target.value)}
            />
          </EntryField>

          <EntryField label="District" htmlFor="p-district">
            <Input
              id="p-district"
              value={values.district}
              onChange={(e) => setField('district', e.target.value)}
            />
          </EntryField>

          <EntryField label="State" htmlFor="p-state">
            <Input
              id="p-state"
              value={values.state}
              onChange={(e) => setField('state', e.target.value)}
            />
          </EntryField>

          <EntryField label="PIN code" htmlFor="p-pin" error={errors.postal_code}>
            <Input
              id="p-pin"
              inputMode="numeric"
              maxLength={6}
              value={values.postal_code}
              invalid={Boolean(errors.postal_code)}
              onChange={(e) => setField('postal_code', e.target.value)}
            />
          </EntryField>

          <EntryField label="Country" htmlFor="p-country">
            <Input
              id="p-country"
              value={values.country}
              onChange={(e) => setField('country', e.target.value)}
            />
          </EntryField>
        </EntryGrid>
      </EntrySection>

      <EntrySection title="Clinical background" icon="fa-solid fa-notes-medical" defaultOpen={false}>
        <EntryGrid columns={1}>
          <EntryField label="Allergies" htmlFor="p-allergies">
            <Textarea
              id="p-allergies"
              value={values.allergies}
              onChange={(e) => setField('allergies', e.target.value)}
              placeholder="Drug, food or other allergies"
            />
          </EntryField>

          <EntryField label="Chronic conditions" htmlFor="p-chronic">
            <Textarea
              id="p-chronic"
              value={values.chronic_conditions}
              onChange={(e) => setField('chronic_conditions', e.target.value)}
            />
          </EntryField>

          <EntryField label="Current medications" htmlFor="p-meds">
            <Textarea
              id="p-meds"
              value={values.current_medications}
              onChange={(e) => setField('current_medications', e.target.value)}
            />
          </EntryField>

          <EntryField label="Previous surgeries" htmlFor="p-surgeries">
            <Textarea
              id="p-surgeries"
              value={values.previous_surgeries}
              onChange={(e) => setField('previous_surgeries', e.target.value)}
            />
          </EntryField>

          <EntryField label="Family history" htmlFor="p-family">
            <Textarea
              id="p-family"
              value={values.family_medical_history}
              onChange={(e) => setField('family_medical_history', e.target.value)}
            />
          </EntryField>
        </EntryGrid>
      </EntrySection>

      <EntrySection title="Insurance" icon="fa-solid fa-shield-heart" defaultOpen={false}>
        <EntryGrid>
          <EntryField label="Provider" htmlFor="p-insurer">
            <Input
              id="p-insurer"
              value={values.insurance_provider}
              onChange={(e) => setField('insurance_provider', e.target.value)}
            />
          </EntryField>

          <EntryField label="Policy number" htmlFor="p-policy">
            <Input
              id="p-policy"
              value={values.insurance_policy_number}
              onChange={(e) => setField('insurance_policy_number', e.target.value)}
            />
          </EntryField>
        </EntryGrid>
      </EntrySection>

      <EntrySection
        title="Emergency contacts"
        icon="fa-solid fa-user-shield"
        errorCount={errors.contacts ? 1 : 0}
        actions={
          <Button size="xs" variant="outline" icon="fa-solid fa-plus" onClick={addContact}>
            Add
          </Button>
        }
      >
        <div className="flex flex-col gap-2 px-3 py-2.5">
          {errors.contacts && (
            <p className="text-[11px] font-medium text-rose-600">{errors.contacts}</p>
          )}

          {contacts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-neutral-300 px-3 py-4 text-center text-xs text-neutral-500">
              No emergency contact recorded.
            </p>
          ) : (
            contacts.map((row) => (
              <div
                key={row.key}
                className="grid grid-cols-1 items-center gap-2 rounded-lg border border-neutral-200 p-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]"
              >
                <Input
                  value={row.name}
                  placeholder="Name"
                  aria-label="Contact name"
                  onChange={(e) => updateContact(row.key, { name: e.target.value })}
                />
                <Input
                  value={row.phone}
                  placeholder="Phone"
                  aria-label="Contact phone"
                  onChange={(e) => updateContact(row.key, { phone: e.target.value })}
                />
                <Input
                  value={row.relation}
                  placeholder="Relation"
                  aria-label="Contact relation"
                  onChange={(e) => updateContact(row.key, { relation: e.target.value })}
                />
                <Checkbox
                  label="Primary"
                  checked={row.is_primary}
                  onChange={(e) => updateContact(row.key, { is_primary: e.target.checked })}
                />
                <Button
                  size="xs"
                  variant="ghost"
                  iconOnly
                  icon="fa-solid fa-trash"
                  aria-label="Remove contact"
                  onClick={() => removeContact(row.key)}
                />
              </div>
            ))
          )}
        </div>
      </EntrySection>
    </div>
  );
}

export default PatientEntry;
