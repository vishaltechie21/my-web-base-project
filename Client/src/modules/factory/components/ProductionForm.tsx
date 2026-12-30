/**
 * The work done at one stage. Made for a phone on the factory floor: choose the
 * work order and the stage, and type how many were good.
 */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Alert, Button, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { cn } from '@shared/utils/cn';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, todayInputValue, toNumber } from '@shared/utils/formatters';
import type { FactoryDocument, FieldValues } from '../factoryTypes';
import { useDocumentAction, useDocuments, useFactorySetup } from '../factoryQueries';
import { readyFor, recipeOf, totalOf } from '../workOrder';
import FactoryFields from './FactoryFields';

interface Entry {
  qty?: string;
  rework?: string;
  rejected?: string;
  reject_reason?: string;
}
const BOXES = [{ key: 'qty', label: 'Good' }, { key: 'rework', label: 'Do again' }, { key: 'rejected', label: 'Rejected' }] as const;

/** The first stage that has something to work on. */
const firstReady = (order: FactoryDocument | null) => {
  const { route } = order ? recipeOf(order) : { route: [] };
  return (route.find(({ stage_id }) => totalOf(readyFor(order!, stage_id)) > 0) ?? route[0])?.stage_id ?? '';
};

export default function ProductionForm({
  source,
  onClose,
  onSaved,
}: {
  /** The work order, when the form was opened from one. */
  source: FactoryDocument | null;
  onClose: () => void;
  onSaved: (saved: FactoryDocument) => void;
}) {
  const formId = useId();
  const { settings, workers, documents } = useFactorySetup();
  const definition = documents.production;
  const [order, setOrder] = useState(source);
  const [stageId, setStageId] = useState(() => firstReady(source));
  const [workerId, setWorkerId] = useState('');
  const [docDate, setDocDate] = useState(todayInputValue());
  const [data, setData] = useState<FieldValues>({});
  const [entries, setEntries] = useState<Record<number, Entry>>({});
  const [used, setUsed] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // The same key on a retry, so a slow save is never entered twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useDocumentAction('production', (body: object) => factoryApi.createDocument('production', body));
  const openOrders = useDocuments('work_order', { status: 'open', limit: 100 }, source === null);

  const chooseStage = (id: string) => {
    setStageId(id);
    setEntries({});
    setUsed({});
  };

  const chooseOrder = async (id: string) => {
    setProblem(null);
    setOrder(null);
    if (!id) return;
    setIsLoading(true);
    try {
      const chosen = await factoryApi.document('work_order', id);
      setOrder(chosen);
      chooseStage(firstReady(chosen));
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const recipe = order ? recipeOf(order) : null;
  const ready = order && stageId ? readyFor(order, stageId) : {};
  const type = (line: number, key: keyof Entry, value: string) => setEntries((all) => ({ ...all, [line]: { ...all[line], [key]: value } }));
  const sum = (key: 'qty' | 'rework' | 'rejected') => Object.values(entries).reduce((total, entry) => total + toNumber(entry[key]), 0);
  const [good, rejected] = [sum('qty'), sum('rejected')];
  const materials = recipe?.bom.filter(({ stage_id }) => stage_id === stageId) ?? [];

  const fillAll = () =>
    setEntries(Object.fromEntries((order?.lines ?? []).filter(({ size = '' }) => ready[size] > 0).map(({ line, size = '' }) => [line, { ...entries[line], qty: String(ready[size]) }])));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = !order ? 'Choose the work order' : good + rejected + sum('rework') === 0 ? 'Enter how many were done' : null;
    setProblem(wrong);
    if (wrong) return;
    save.mutate(
      {
        request_key: requestKey,
        parent_id: order?.id,
        stage_id: stageId,
        worker_id: workerId || undefined,
        doc_date: docDate,
        data,
        lines: Object.entries(entries).map(([line, entry]) => ({ parent_line: Number(line), ...entry })),
        materials: Object.entries(used).map(([item_id, qty]) => ({ item_id, qty })),
      },
      {
        onSuccess: (saved) => {
          toast.success(`${saved.data.stage}: ${formatCount(good)} good saved`);
          onSaved(saved);
        },
        onError: (error) => setProblem(errorMessage(error)),
      },
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={order ? `Work done on ${order.doc_no}` : 'Work done'}
      size="full"
      disableDismiss={save.isPending}
      footer={
        <FormActions
          formId={formId}
          submitLabel="Save"
          onCancel={onClose}
          saving={save.isPending}
          disabled={isLoading || !order}
          summary={<span className="tabular-nums"><strong className="text-sm text-neutral-900">{formatCount(good)}</strong> good{rejected > 0 && <>, {formatCount(rejected)} rejected</>}</span>}
        />
      }
    >
      <Form id={formId} onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Work order" required>
            <Select
              disabled={source !== null || isLoading}
              value={order?.id ?? ''}
              options={
                source
                  ? [{ value: source.id, label: `${source.doc_no}, ${source.data.articles}` }]
                  : [
                      { value: '', label: openOrders.data?.total === 0 ? 'No open work orders' : 'Choose the work order' },
                      ...(openOrders.data?.data ?? []).map(({ id, doc_no, data: facts }) => ({ value: id, label: `${doc_no}, ${facts.articles}` })),
                    ]
              }
              onChange={(event) => void chooseOrder(event.target.value)}
            />
          </FormField>
          <FormField label="Worker" hint={workers.length === 0 ? 'Add names under Workers' : undefined}>
            <Select
              value={workerId}
              options={[{ value: '', label: 'Not named' }, ...workers.map(({ id, name }) => ({ value: id, label: name }))]}
              onChange={(event) => setWorkerId(event.target.value)}
            />
          </FormField>
          <FormField label="Date" required>
            <Input type="date" required max={todayInputValue()} value={docDate} onChange={(event) => setDocDate(event.target.value)} />
          </FormField>
          <FactoryFields
            fields={[...definition.fields, ...(settings?.fields.production ?? [])]}
            values={data}
            settings={settings}
            onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))}
          />
        </FormGrid>

        {order && recipe && (
          <>
            <div role="radiogroup" aria-label="Stage" className="mt-3 flex flex-wrap gap-2">
              {recipe.route.map(({ stage_id, name }) => (
                <button
                  key={stage_id}
                  type="button"
                  role="radio"
                  aria-checked={stage_id === stageId}
                  onClick={() => chooseStage(stage_id)}
                  className={cn(
                    'min-h-11 cursor-pointer rounded-lg border px-3 py-1.5 text-left text-xs font-semibold',
                    stage_id === stageId ? 'border-primary bg-primary text-white' : 'border-neutral-300 bg-white text-neutral-800',
                  )}
                >
                  {name}
                  <span className="block text-[11px] font-normal">{formatCount(totalOf(readyFor(order, stage_id)))} to do</span>
                </button>
              ))}
            </div>

            <div className="mt-3 rounded-lg border border-neutral-200">
              <div className="flex items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50 px-2 py-1.5">
                <span className="text-xs font-semibold text-neutral-700">{order.data.articles}</span>
                <Button variant="secondary" size="xs" icon="fa-solid fa-check-double" disabled={totalOf(ready) === 0} onClick={fillAll}>All are good</Button>
              </div>
              <ul>
                {order.lines.map(({ line, size = '' }) => {
                  const entry = entries[line] ?? {};
                  const name = size ? `size ${size}` : 'the product';
                  return (
                    <li key={line} className="grid grid-cols-[4.5rem_1fr_1fr_1fr] items-end gap-1.5 border-t border-neutral-100 p-2 first:border-t-0 sm:grid-cols-[6rem_7rem_7rem_7rem_12rem]">
                      <p className="pb-1 text-sm font-bold text-neutral-900">
                        {size || 'All'}
                        <span className="block text-[11px] font-normal text-neutral-500">{formatCount(ready[size] ?? 0)} to do</span>
                      </p>
                      {BOXES.map(({ key, label }) => (
                        <label key={key} className="min-w-0">
                          <span className="block text-[11px] text-neutral-500">{label}</span>
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            inputMode="numeric"
                            className="text-center"
                            aria-label={`${label}, ${name}`}
                            value={entry[key] ?? ''}
                            onChange={(event) => type(line, key, event.target.value)}
                          />
                        </label>
                      ))}
                      {(toNumber(entry.rejected) > 0 || toNumber(entry.rework) > 0) && (
                        <Select
                          className="col-span-3 col-start-2 sm:col-auto"
                          aria-label={`Reason, ${name}`}
                          value={entry.reject_reason ?? ''}
                          options={[{ value: '', label: 'Why?' }, ...(settings?.reject_reasons ?? []).map((reason) => ({ value: reason, label: reason }))]}
                          onChange={(event) => type(line, 'reject_reason', event.target.value)}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
            <p className="mt-1 text-[11px] text-neutral-500">&ldquo;Do again&rdquo; stays at this stage. &ldquo;Rejected&rdquo; is thrown away and has to be started again.</p>

            {materials.length > 0 && (
              <div className="mt-3 rounded-lg border border-neutral-200 p-2">
                <p className="text-xs font-semibold text-neutral-700">Material used</p>
                <p className="mb-2 text-[11px] text-neutral-500">Filled from the recipe. Change it only if you measured something else.</p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {materials.map(({ item_id, name, unit, qty }) => (
                    <li key={item_id} className="grid grid-cols-[1fr_6rem] items-center gap-2 text-xs">
                      <span className="min-w-0 truncate">{name} <span className="text-neutral-500">({unit})</span></span>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        aria-label={`${name} used`}
                        placeholder={String(Number((qty * (good + rejected)).toFixed(3)))}
                        value={used[item_id] ?? ''}
                        onChange={(event) => setUsed((all) => ({ ...all, [item_id]: event.target.value }))}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </Form>
    </Modal>
  );
}
