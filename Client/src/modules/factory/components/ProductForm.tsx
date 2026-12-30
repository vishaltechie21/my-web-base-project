/** A product: its colours, its sizes, the stages it goes through and the material each piece needs. */
import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Button, Checkbox, Form, FormField, FormGrid, FormSection, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import type { FactoryMaster, FieldValues, Named, Recipe } from '../factoryTypes';
import type { DraftItem } from '../documentDraft';
import { useFactorySetup, useRefreshFactory } from '../factoryQueries';
import FactoryFields from './FactoryFields';
import MaterialPicker from './MaterialPicker';

interface Colour { id?: string; name: string }
interface Stage { stage_id: string; name: string; rate: string }
interface Need { item: DraftItem | null; qty: string; stage_id: string }

/** `data` of a product is typed for its plain fields only. */
const savedParts = (record: FactoryMaster | null) => (record?.data ?? {}) as unknown as Partial<Recipe> & { colours?: Colour[] };
const without = <T,>(list: T[], index: number) => list.filter((_, position) => position !== index);
const changed = <T,>(list: T[], index: number, change: Partial<T>) => list.map((row, position) => (position === index ? { ...row, ...change } : row));

export default function ProductForm({ record, onClose, onSaved }: { record: FactoryMaster | null; onClose: () => void; onSaved: (saved: FactoryMaster) => void }) {
  const formId = useId();
  const { settings, masters, stages: allStages } = useFactorySetup();
  const refresh = useRefreshFactory();
  const saved = savedParts(record);

  const [name, setName] = useState(record?.name ?? '');
  const [code, setCode] = useState(record?.code ?? '');
  const units = settings?.units ?? [];
  const [unit, setUnit] = useState(record?.unit ?? (units.includes('pair') ? 'pair' : units.includes('pcs') ? 'pcs' : ''));
  const [data, setData] = useState<FieldValues>(record?.data ?? {});
  const [isActive, setIsActive] = useState(record?.is_active ?? true);
  const [colours, setColours] = useState<Colour[]>(() => {
    const named = saved.colours?.filter((colour) => colour.name) ?? [];
    return named.length > 0 ? named : [{ name: '' }];
  });
  // A new product starts with every stage, because taking one away is quicker than adding five.
  const [route, setRoute] = useState<Stage[]>(() =>
    record ? (saved.route ?? []).map(({ rate, ...stage }) => ({ ...stage, rate: rate ? String(rate) : '' })) : allStages.map(({ id, name: stage }) => ({ stage_id: id, name: stage, rate: '' })),
  );
  const [needs, setNeeds] = useState<Need[]>(() =>
    (saved.bom ?? []).map(({ item_id, name: material, unit: measure, qty, stage_id }) => ({ item: { id: item_id, name: material, unit: measure, code: '' }, qty: String(qty), stage_id })),
  );

  const save = useMutation({
    mutationFn: () =>
      factoryApi.saveMaster('style', record?.id ?? null, {
        name,
        code,
        unit,
        data,
        colours,
        route,
        bom: needs.filter(({ item, qty }) => item || qty).map(({ item, qty, stage_id }) => ({ item_id: item?.id, qty, stage_id })),
        version: record?.version,
        ...(record && { is_active: isActive }),
      }),
    onSuccess: (product) => {
      toast.success(`${product.name} saved`);
      void refresh();
      onSaved(product);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  const unused = (current?: string): Named[] => allStages.filter(({ id }) => id === current || !route.some(({ stage_id }) => stage_id === id));
  const move = (index: number, by: number) =>
    setRoute((list) => {
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  const removeStage = (index: number) => {
    const gone = route[index].stage_id;
    setRoute((list) => without(list, index));
    setNeeds((list) => list.map((need) => (need.stage_id === gone ? { ...need, stage_id: '' } : need)));
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="full"
      title={record ? `Change ${record.name}` : 'New product'}
      icon={masters.style.icon}
      closeOnBackdrop={false}
      disableDismiss={save.isPending}
      footer={<FormActions formId={formId} submitLabel="Save" onCancel={onClose} saving={save.isPending} />}
    >
      <Form id={formId} onSubmit={submit}>
        {save.isError && <Alert className="mb-2">{errorMessage(save.error)}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Name" required>
            <Input autoFocus required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
          </FormField>
          <FormField label="Code" hint={record ? undefined : 'Leave empty to get the next number'}>
            <Input maxLength={30} value={code} onChange={(event) => setCode(event.target.value)} />
          </FormField>
          <FormField label="Counted in" required>
            <Select required value={unit} options={[{ value: '', label: 'Choose' }, ...(unit && !units.includes(unit) ? [unit, ...units] : units).map((entry) => ({ value: entry, label: entry }))]} onChange={(event) => setUnit(event.target.value)} />
          </FormField>
          <FactoryFields
            fields={[...masters.style.fields, ...(settings?.fields.style ?? [])]}
            values={data}
            settings={settings}
            onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))}
          />
        </FormGrid>

        <FormSection title="Colours" description="Leave empty if it comes in one kind only.">
          <div className="flex flex-wrap items-center gap-2">
            {colours.map((colour, index) => (
              <span key={index} className="flex items-center">
                <Input className="w-32" aria-label={`Colour ${index + 1}`} maxLength={40} placeholder="Black" value={colour.name} onChange={(event) => setColours((list) => changed(list, index, { name: event.target.value }))} />
                <Button variant="ghost" size="xs" icon="fa-solid fa-xmark" aria-label={`Remove colour ${index + 1}`} onClick={() => setColours((list) => without(list, index))} />
              </span>
            ))}
            <Button variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={() => setColours((list) => [...list, { name: '' }])}>Add colour</Button>
          </div>
        </FormSection>

        <FormSection title="Stages" description="In the order of the work. The rate is paid for each good piece.">
          <ol className="space-y-1.5">
            {route.map((stage, index) => (
              <li key={stage.stage_id || `new-${index}`} className="flex items-center gap-1.5">
                <span className="w-5 text-right text-xs font-semibold text-neutral-500">{index + 1}</span>
                <Select
                  className="min-w-0 flex-1 sm:w-56! sm:flex-none"
                  aria-label={`Stage ${index + 1}`}
                  value={stage.stage_id}
                  options={[
                    { value: '', label: 'Choose the stage' },
                    // A stage no longer in use stays readable on what already has it.
                    ...(stage.stage_id && !allStages.some(({ id }) => id === stage.stage_id) ? [{ value: stage.stage_id, label: `${stage.name} (not in use)` }] : []),
                    ...unused(stage.stage_id).map(({ id, name: label }) => ({ value: id, label })),
                  ]}
                  onChange={(event) => setRoute((list) => changed(list, index, { stage_id: event.target.value }))}
                />
                <Input className="w-24!" type="number" min={0} step="any" inputMode="decimal" placeholder="Rate" aria-label={`Rate for stage ${index + 1}`} value={stage.rate} onChange={(event) => setRoute((list) => changed(list, index, { rate: event.target.value }))} />
                <Button variant="ghost" size="xs" icon="fa-solid fa-arrow-up" aria-label={`Move stage ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} />
                <Button variant="ghost" size="xs" icon="fa-solid fa-trash" aria-label={`Remove stage ${index + 1}`} onClick={() => removeStage(index)} />
              </li>
            ))}
          </ol>
          <Button className="self-start" variant="secondary" size="sm" icon="fa-solid fa-plus" disabled={unused().length === 0} onClick={() => setRoute((list) => [...list, { stage_id: '', name: '', rate: '' }])}>Add stage</Button>
        </FormSection>

        <FormSection title={`Material for one ${unit || 'piece'}`} description="Taken out of stock by itself when the work of that stage is entered.">
          <ul className="space-y-2">
            {needs.map((need, index) => (
              <li key={index} className="grid grid-cols-[1fr_1fr_auto] items-start gap-1.5 sm:grid-cols-[minmax(12rem,1fr)_8rem_12rem_auto]">
                <div className="col-span-3 min-w-0 sm:col-span-1">
                  <MaterialPicker kind="material" item={need.item} label={`Material ${index + 1}`} onChange={(item) => setNeeds((list) => changed(list, index, { item }))} />
                </div>
                <div>
                  <Input type="number" min={0} step="any" inputMode="decimal" placeholder="Quantity" aria-label={`Quantity of material ${index + 1}`} value={need.qty} onChange={(event) => setNeeds((list) => changed(list, index, { qty: event.target.value }))} />
                  {need.item && <span className="block text-[11px] text-neutral-500">{need.item.unit} for one {unit}</span>}
                </div>
                <Select
                  aria-label={`Stage of material ${index + 1}`}
                  value={need.stage_id}
                  options={[{ value: '', label: 'Used at' }, ...route.filter(({ stage_id }) => stage_id).map(({ stage_id, name: label }) => ({ value: stage_id, label: allStages.find(({ id }) => id === stage_id)?.name ?? label }))]}
                  onChange={(event) => setNeeds((list) => changed(list, index, { stage_id: event.target.value }))}
                />
                <Button variant="ghost" size="xs" icon="fa-solid fa-trash" aria-label={`Remove material ${index + 1}`} onClick={() => setNeeds((list) => without(list, index))} />
              </li>
            ))}
          </ul>
          <Button className="self-start" variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={() => setNeeds((list) => [...list, { item: null, qty: '', stage_id: route[0]?.stage_id ?? '' }])}>Add material</Button>
        </FormSection>
        {record && (
          <div className="mt-3">
            <Checkbox label="In use" description="Switch off to hide it from new orders" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          </div>
        )}
      </Form>
    </Modal>
  );
}
