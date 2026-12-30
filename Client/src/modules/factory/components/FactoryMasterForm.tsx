/** Add or change one entry of a plain list: a material, a store, a stage, a worker. */
import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Checkbox, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import type { FactoryMaster, FieldValues, MasterKindKey } from '../factoryTypes';
import { useFactorySetup, useRefreshFactory, useSetupUpdate } from '../factoryQueries';
import FactoryFields from './FactoryFields';

/** Lists every form needs are kept in the setup, and only while in use. */
const SETUP_LISTS = { place: 'places', stage: 'stages', worker: 'workers' } as const;

export default function FactoryMasterForm({
  kind,
  record,
  initialName = '',
  onClose,
  onSaved,
}: {
  kind: MasterKindKey;
  record: FactoryMaster | null;
  initialName?: string;
  onClose: () => void;
  onSaved: (saved: FactoryMaster) => void;
}) {
  const formId = useId();
  const { settings, masters } = useFactorySetup();
  const definition = masters[kind];
  const label = definition.label.toLowerCase();
  const refresh = useRefreshFactory();
  const updateSetup = useSetupUpdate();

  const [name, setName] = useState(record?.name ?? initialName);
  const [code, setCode] = useState(record?.code ?? '');
  const [unit, setUnit] = useState(record?.unit ?? '');
  const [reorderLevel, setReorderLevel] = useState(record ? String(record.reorder_level) : '');
  const [data, setData] = useState<FieldValues>(record?.data ?? {});
  const [isActive, setIsActive] = useState(record?.is_active ?? true);

  const save = useMutation({
    mutationFn: () =>
      factoryApi.saveMaster(kind, record?.id ?? null, {
        name,
        code,
        data,
        version: record?.version,
        ...(definition.hasStock && { unit, reorder_level: reorderLevel }),
        ...(record && { is_active: isActive }),
      }),
    onSuccess: (saved) => {
      toast.success(`${saved.name} saved`);
      void refresh();
      if (kind in SETUP_LISTS) {
        const list = SETUP_LISTS[kind as keyof typeof SETUP_LISTS];
        updateSetup((setup) => {
          const isKnown = setup[list].some(({ id }) => id === saved.id);
          const entries = isKnown ? setup[list].map((entry) => (entry.id === saved.id ? saved : entry)) : [...setup[list], saved];
          return { ...setup, [list]: entries.filter(({ id }) => id !== saved.id || saved.is_active) };
        });
      }
      onSaved(saved);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // This form also opens from inside a paper, which must not be saved with it.
    event.stopPropagation();
    save.mutate();
  };

  const units = settings?.units ?? [];
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={record ? `Change ${label}` : `New ${label}`}
      icon={definition.icon}
      closeOnBackdrop={false}
      disableDismiss={save.isPending}
      footer={<FormActions formId={formId} submitLabel="Save" onCancel={onClose} saving={save.isPending} />}
    >
      <Form id={formId} onSubmit={submit}>
        {save.isError && <Alert className="mb-2">{errorMessage(save.error)}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Name" required>
            <Input autoFocus required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} />
          </FormField>
          <FormField label="Code" hint={record ? undefined : 'Leave empty to get the next number'}>
            <Input maxLength={40} value={code} onChange={(event) => setCode(event.target.value)} />
          </FormField>
          {definition.hasStock && (
            <>
              <FormField label="Unit" required hint={record ? 'Cannot change after stock has moved' : undefined}>
                <Select
                  required
                  value={unit}
                  options={[
                    { value: '', label: 'Choose' },
                    ...(unit && !units.includes(unit) ? [unit, ...units] : units).map((entry) => ({ value: entry, label: entry })),
                  ]}
                  onChange={(event) => setUnit(event.target.value)}
                />
              </FormField>
              <FormField label="Reorder level" hint="Shown as low at or under this. 0 for no warning.">
                <Input type="number" min={0} step="any" value={reorderLevel} onChange={(event) => setReorderLevel(event.target.value)} />
              </FormField>
            </>
          )}
          <FactoryFields
            fields={[...definition.fields, ...(settings?.fields[kind] ?? [])]}
            values={data}
            settings={settings}
            onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))}
          />
        </FormGrid>
        {record && (
          <div className="mt-3">
            <Checkbox label="In use" description="Switch off to hide it from new papers" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          </div>
        )}
      </Form>
    </Modal>
  );
}
