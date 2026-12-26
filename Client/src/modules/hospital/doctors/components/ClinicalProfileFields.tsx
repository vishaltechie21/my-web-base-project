import type { HmsQualification } from '@hospital/types';
import FormField from '@shared/components/ui/FormField';
import type { ClinicalProfileFormState } from './clinicalProfileForm';
import DepartmentSelect from '@hospital/shared/components/selects/DepartmentSelect';
import { errorsOf } from '@shared/validation/useFormValidation';
import { clinicalSchema } from '@hospital/shared/validation/schemas';

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

interface ClinicalProfileFieldsProps {
  value: ClinicalProfileFormState;
  onChange: (next: ClinicalProfileFormState) => void;
  idPrefix: string;
  disabled?: boolean;
}

export default function ClinicalProfileFields({
  value,
  onChange,
  idPrefix,
  disabled = false,
}: ClinicalProfileFieldsProps) {
  const patch = (changes: Partial<ClinicalProfileFormState>) => onChange({ ...value, ...changes });

  const errors = errorsOf(clinicalSchema, value);

  const patchQualification = (index: number, changes: Partial<HmsQualification>) => {
    patch({
      qualifications: value.qualifications.map((entry, idx) =>
        idx === index ? { ...entry, ...changes } : entry
      ),
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="Department" htmlFor={`${idPrefix}-department`}>
          <DepartmentSelect
            id={`${idPrefix}-department`}
            value={value.department_id}
            disabled={disabled}
            onChange={(departmentId) => patch({ department_id: departmentId })}
            emptyLabel="Unassigned"
          />
        </FormField>

        <FormField label="Specialization" htmlFor={`${idPrefix}-specialization`}>
          <input
            id={`${idPrefix}-specialization`}
            type="text"
            value={value.specialization}
            disabled={disabled}
            onChange={(e) => patch({ specialization: e.target.value })}
            placeholder="e.g. Cardiology"
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField
          label="Medical registration no"
          htmlFor={`${idPrefix}-registration`}
          hint="Must be unique across the organization"
        >
          <input
            id={`${idPrefix}-registration`}
            type="text"
            value={value.registration_no}
            disabled={disabled}
            onChange={(e) => patch({ registration_no: e.target.value })}
            placeholder="e.g. MCI-2019-44821"
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField label="Experience (years)" htmlFor={`${idPrefix}-experience`}
          error={errors.experience_years}>
          <input
            id={`${idPrefix}-experience`}
            type="number"
            min={0}
            max={80}
            value={value.experience_years}
            disabled={disabled}
            onChange={(e) => patch({ experience_years: e.target.value })}
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField label="Consultation fee (₹)" htmlFor={`${idPrefix}-fee`}
          error={errors.consultation_fee}>
          <input
            id={`${idPrefix}-fee`}
            type="number"
            min={0}
            step="0.01"
            value={value.consultation_fee}
            disabled={disabled}
            onChange={(e) => patch({ consultation_fee: e.target.value })}
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField label="Follow-up fee (₹)" htmlFor={`${idPrefix}-follow-fee`}
          error={errors.follow_up_fee}>
          <input
            id={`${idPrefix}-follow-fee`}
            type="number"
            min={0}
            step="0.01"
            value={value.follow_up_fee}
            disabled={disabled}
            onChange={(e) => patch({ follow_up_fee: e.target.value })}
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField
          label="Follow-up window (days)"
          htmlFor={`${idPrefix}-follow-window`}
          error={errors.follow_up_window_days}
          hint="Revisits inside this window bill at the follow-up fee"
        >
          <input
            id={`${idPrefix}-follow-window`}
            type="number"
            min={0}
            max={3650}
            value={value.follow_up_window_days}
            disabled={disabled}
            onChange={(e) => patch({ follow_up_window_days: e.target.value })}
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField
          label="Default slot length (minutes)"
          htmlFor={`${idPrefix}-slot`}
          error={errors.default_slot_minutes}
          hint="Between 5 and 240 minutes"
        >
          <input
            id={`${idPrefix}-slot`}
            type="number"
            min={5}
            max={240}
            value={value.default_slot_minutes}
            disabled={disabled}
            onChange={(e) => patch({ default_slot_minutes: e.target.value })}
            className={INPUT_CLASS}
          />
        </FormField>
      </div>

      <FormField
        label="Languages"
        htmlFor={`${idPrefix}-languages`}
        hint="Comma separated, e.g. English, Hindi, Tamil"
      >
        <input
          id={`${idPrefix}-languages`}
          type="text"
          value={value.languages}
          disabled={disabled}
          onChange={(e) => patch({ languages: e.target.value })}
          className={INPUT_CLASS}
        />
      </FormField>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-neutral-700">Qualifications</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => patch({ qualifications: [...value.qualifications, { degree: '' }] })}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 cursor-pointer disabled:opacity-50"
          >
            <i className="fa-solid fa-plus text-[9px]" aria-hidden="true" />
            <span>Add qualification</span>
          </button>
        </div>

        {value.qualifications.length === 0 ? (
          <p className="text-[11px] text-neutral-400 border border-dashed border-neutral-200 rounded-lg px-3 py-3 text-center">
            No qualifications recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {value.qualifications.map((entry, index) => (
              <div
                key={index}
                className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_90px_auto] gap-2 items-center"
              >
                <input
                  type="text"
                  value={entry.degree}
                  disabled={disabled}
                  onChange={(e) => patchQualification(index, { degree: e.target.value })}
                  placeholder="Degree (e.g. MBBS)"
                  aria-label={`Qualification ${index + 1} degree`}
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  value={entry.institution ?? ''}
                  disabled={disabled}
                  onChange={(e) => patchQualification(index, { institution: e.target.value })}
                  placeholder="Institution"
                  aria-label={`Qualification ${index + 1} institution`}
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  value={entry.year === undefined ? '' : String(entry.year)}
                  disabled={disabled}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    patchQualification(index, {
                      year: e.target.value === '' || !Number.isInteger(parsed) ? undefined : parsed,
                    });
                  }}
                  placeholder="Year"
                  aria-label={`Qualification ${index + 1} year`}
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    patch({
                      qualifications: value.qualifications.filter((_, idx) => idx !== index),
                    })
                  }
                  aria-label={`Remove qualification ${index + 1}`}
                  className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer disabled:opacity-50"
                >
                  <i className="fa-solid fa-trash-can text-[11px]" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <FormField label="Profile / bio" htmlFor={`${idPrefix}-bio`}>
        <textarea
          id={`${idPrefix}-bio`}
          rows={3}
          value={value.bio}
          disabled={disabled}
          onChange={(e) => patch({ bio: e.target.value })}
          placeholder="Short clinical profile shown to patients"
          className={INPUT_CLASS}
        />
      </FormField>
    </div>
  );
}
