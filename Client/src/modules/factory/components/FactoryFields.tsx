import { FormField, Input, Select } from '@shared/components/ui';
import type { FactoryField, FieldValues } from '../factoryTypes';
import { useFactorySetup } from '../factoryQueries';

/** Draws the extra fields of a list or paper. The server says which ones there are. */
export default function FactoryFields({
  fields,
  values,
  onChange,
}: {
  fields: FactoryField[];
  values: FieldValues;
  onChange: (key: string, value: string) => void;
}) {
  const { settings, employees } = useFactorySetup();
  const choicesOf = (field: FactoryField, value: string) => {
    if (field.type === 'employee') return [{ value: '', label: 'None' }, ...employees.map(({ id, name }) => ({ value: id, label: name }))];
    const options = (field.optionsFrom ? settings?.[field.optionsFrom] : field.options) ?? [];
    // A choice since removed from the settings stays on what already uses it.
    const choices = value && !options.includes(value) ? [value, ...options] : options;
    return [{ value: '', label: 'Choose' }, ...choices.map((choice) => ({ value: choice, label: choice }))];
  };
  return fields.map((field) => {
    const value = String(values[field.key] ?? '');
    return (
      <FormField key={field.key} label={field.label} required={field.required} hint={field.hint}>
        {field.type === 'select' || field.type === 'employee' ? (
          <Select value={value} options={choicesOf(field, value)} onChange={(event) => onChange(field.key, event.target.value)} />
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
