/** Choices and extra fields of this factory. This is how one app fits every kind of factory. */
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Button, Checkbox, Form, FormField, FormGrid, FormSection, Input, PageHeader, Select, Textarea } from '@shared/components/ui';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import type { FactoryField, FactorySettings, SettingList } from '../factoryTypes';
import { useFactorySetup, useSetupUpdate } from '../factoryQueries';
import GstSettingsSection, { type DraftGst } from '../components/GstSettingsSection';

const LISTS: Array<{ key: SettingList; label: string }> = [
  { key: 'units', label: 'Units' },
  { key: 'categories', label: 'Material categories' },
  { key: 'reject_reasons', label: 'Reasons for rejecting' },
  { key: 'size_sets', label: 'Sizes, such as 6, 7, 8' },
];
const TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Choice' },
];

const toLines = (list: string[] = []) => list.join('\n');
const fromLines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** A field while it is edited. The choices stay as typed until it is saved. */
interface DraftField extends Pick<FactoryField, 'label' | 'type' | 'required'> {
  /** Empty for a new field: the server makes its key from the name. */
  key: string;
  choices: string;
}

const draftFields = (settings: FactorySettings) =>
  Object.fromEntries(
    Object.entries(settings.fields).map(([kind, fields]) => [kind, fields.map((field): DraftField => ({ ...field, choices: toLines(field.options) }))]),
  );

const draftGst = ({ gst }: FactorySettings): DraftGst => ({
  scheme: gst.scheme ?? '',
  gstin: gst.gstin,
  eway_limit: String(gst.eway_limit),
  rules: gst.rules.map(({ from, rate, upto, rate_above }) => ({ from, rate: String(rate), upto: String(upto ?? ''), rate_above: String(rate_above ?? '') })),
});

export default function FactorySettingsPage() {
  const { settings, settings_version, masters, documents } = useFactorySetup();
  const updateSetup = useSetupUpdate();
  // The gate only opens these screens once settings exist.
  const saved = settings as FactorySettings;
  const [lists, setLists] = useState(() => Object.fromEntries(LISTS.map(({ key }) => [key, toLines(saved[key])])));
  const [tolerance, setTolerance] = useState(String(saved.receive_tolerance ?? 0));
  const [fields, setFields] = useState(() => draftFields(saved));
  const [gst, setGst] = useState(() => draftGst(saved));
  const [kind, setKind] = useState('material');
  const current = fields[kind] ?? [];

  const save = useMutation({
    mutationFn: () =>
      factoryApi.saveSettings({
        version: settings_version,
        receive_tolerance: tolerance,
        // Left out until it is chosen, because the other settings can be saved without it.
        ...(gst.scheme && { gst }),
        ...Object.fromEntries(LISTS.map(({ key }) => [key, fromLines(lists[key])])),
        fields: Object.fromEntries(
          Object.entries(fields).map(([name, list]) => [name, list.map(({ choices, ...field }) => ({ ...field, options: fromLines(choices) }))]),
        ),
      }),
    onSuccess: (setup) => {
      toast.success('Settings saved');
      updateSetup(() => setup);
      if (!setup.settings) return;
      setFields(draftFields(setup.settings));
      setGst(draftGst(setup.settings));
    },
  });

  const setCurrent = (change: (list: DraftField[]) => DraftField[]) => setFields((all) => ({ ...all, [kind]: change(all[kind] ?? []) }));
  const patch = (index: number, change: Partial<DraftField>) => setCurrent((list) => list.map((field, position) => (position === index ? { ...field, ...change } : field)));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 pb-6 pt-2">
      <PageHeader title="Factory Settings" icon="fa-solid fa-gear" actions={<Button type="submit" form="factory-settings" size="sm" loading={save.isPending}>Save</Button>} />
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <Form id="factory-settings" onSubmit={submit}>
        <FormSection title="Choices" description="One on each line. Removing one does not change what already uses it.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LISTS.map(({ key, label }) => (
              <FormField key={key} label={label}>
                <Textarea rows={9} value={lists[key]} onChange={(event) => setLists((all) => ({ ...all, [key]: event.target.value }))} />
              </FormField>
            ))}
          </div>
        </FormSection>
        <FormSection title="Receiving, making and sending">
          <FormGrid columns={2}>
            <FormField label="Extra allowed on an order (%)" hint="0 means never more than ordered">
              <Input type="number" min={0} max={100} step="any" value={tolerance} onChange={(event) => setTolerance(event.target.value)} />
            </FormField>
          </FormGrid>
        </FormSection>
        <GstSettingsSection value={gst} onChange={setGst} />
        <FormSection title="Your own fields" description="Shown on the form, in lists and on paper.">
          <FormField label="Fields of" className="max-w-xs">
            <Select value={kind} options={Object.entries({ ...masters, ...documents }).map(([value, { plural }]) => ({ value, label: plural }))} onChange={(event) => setKind(event.target.value)} />
          </FormField>
          <ul className="mt-3 space-y-2">
            {current.map((field, index) => (
              <li key={field.key || `new-${index}`} className="grid items-start gap-2 rounded-lg border border-neutral-200 p-2 sm:grid-cols-[1fr_8rem_1fr_auto_auto]">
                <Input aria-label={`Name of field ${index + 1}`} placeholder="Name, such as Tannery" maxLength={60} value={field.label} onChange={(event) => patch(index, { label: event.target.value })} />
                <Select aria-label={`Type of field ${index + 1}`} value={field.type} options={TYPES} onChange={(event) => patch(index, { type: event.target.value as FactoryField['type'] })} />
                {field.type === 'select' ? (
                  <Textarea aria-label={`Choices of field ${index + 1}`} rows={3} placeholder="One choice on each line" value={field.choices} onChange={(event) => patch(index, { choices: event.target.value })} />
                ) : <span />}
                <Checkbox label="Must be filled" checked={field.required ?? false} onChange={(event) => patch(index, { required: event.target.checked })} />
                <Button variant="ghost" size="xs" icon="fa-solid fa-trash" aria-label={`Remove field ${index + 1}`} onClick={() => setCurrent((list) => list.filter((_, position) => position !== index))} />
              </li>
            ))}
          </ul>
          <Button className="mt-2" variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={() => setCurrent((list) => [...list, { key: '', label: '', type: 'text', choices: '' }])}>Add field</Button>
        </FormSection>
      </Form>
    </div>
  );
}
