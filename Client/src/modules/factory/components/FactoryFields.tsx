import { FormField, Input, Select } from '@shared/components/ui';
import type { FactoryField, FactorySettings, FieldValues } from '../factoryTypes';

/** Draws the extra fields of a list or paper. The server says which ones there are. */
export default function FactoryFields({
  fields,
  values,
  settings,
  onChange,
}: {
  fields: FactoryField[];
  values: FieldValues;
  settings: FactorySettings | null;
  onChange: (key: string, value: string) => void;
}) {
  return fields.map((field) => {
    const value = String(values[field.key] ?? '');
    const options = (field.optionsFrom ? settings?.[field.optionsFrom] : field.options) ?? [];
    // A choice since removed from the settings stays on what already uses it.
    const choices = value && !options.includes(value) ? [value, ...options] : options;
    return (
      <FormField key={field.key} label={field.label} required={field.required} hint={field.hint}>
        {field.type === 'select' ? (
          <Select
            value={value}
            options={[{ value: '', label: 'Choose' }, ...choices.map((choice) => ({ value: choice, label: choice }))]}
            onChange={(event) => onChange(field.key, event.target.value)}
          />
        ) : (
          <Input
            type={field.type}
            {...(field.type === 'number' ? { min: 0, step: 'any' } : { maxLength: 500 })}
            value={value}
            onChange={(event) => onChange(field.key, event.target.value)}
          />
        )}
      </FormField>
    );
  });
}
