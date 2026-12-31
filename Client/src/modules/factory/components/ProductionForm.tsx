/**
 * The work done at one stage. Made for a phone on the factory floor: choose the
 * work order and the stage, and type how many were good.
 */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '@core/auth/auth-context';
import { NoReplyError } from '@core/http/fetchWithRetry';
import { Alert, Button, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, todayInputValue, toNumber } from '@shared/utils/formatters';
import { keepForLater } from '../factoryOutbox';
import type { FactoryDocument, FieldValues } from '../factoryTypes';
import { SAVE_TIMEOUT_MS, useChosenPaper, useDocumentAction, useFactorySetup, useKindFields } from '../factoryQueries';
import { firstReadyStage, readyFor, recipeOf, totalOf } from '../workOrder';
import EntryRows, { type Entries } from './EntryRows';
import FactoryFields from './FactoryFields';
import StageChoice from './StageChoice';

const BOXES = [{ key: 'qty', label: 'Good' }, { key: 'rework', label: 'Do again' }, { key: 'rejected', label: 'Rejected' }];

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
  const userId = useAuth().user?.id ?? '';
  const { workers } = useFactorySetup();
  const fields = useKindFields('production');
  const [stageId, setStageId] = useState(() => firstReadyStage(source));
  const [workerId, setWorkerId] = useState('');
  const [docDate, setDocDate] = useState(todayInputValue());
  const [data, setData] = useState<FieldValues>({});
  const [entries, setEntries] = useState<Entries>({});
  const [used, setUsed] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  // The same key on a retry, so a slow save is never entered twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useDocumentAction('production', (body: object) => factoryApi.createDocument('production', body, AbortSignal.timeout(SAVE_TIMEOUT_MS)));

  const chooseStage = (id: string) => {
    setStageId(id);
    setEntries({});
    setUsed({});
  };
  const { paper: order, choose, options, isLoading, isFixed } = useChosenPaper('work_order', source, (chosen) => chooseStage(firstReadyStage(chosen)));

  const recipe = order ? recipeOf(order) : null;
  const ready = order && stageId ? readyFor(order, stageId) : {};
  const type = (line: number, key: string, value: string) => setEntries((all) => ({ ...all, [line]: { ...all[line], [key]: value } }));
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
    const body = {
      request_key: requestKey,
      parent_id: order?.id,
      stage_id: stageId,
      worker_id: workerId || undefined,
      doc_date: docDate,
      data,
      lines: Object.entries(entries).map(([line, entry]) => ({ parent_line: Number(line), ...entry })),
      materials: Object.entries(used).map(([item_id, qty]) => ({ item_id, qty })),
    };
    save.mutate(
      body,
      {
        onSuccess: (saved) => {
          toast.success(`${saved.data.stage}: ${formatCount(good)} good saved`);
          onSaved(saved);
        },
        onError: (error) => {
          if (!(error instanceof NoReplyError)) return setProblem(errorMessage(error));
          try {
            const stage = recipe?.route.find(({ stage_id }) => stage_id === stageId)?.name;
            keepForLater(userId, { id: requestKey, label: `${order?.doc_no}, ${stage}, ${formatCount(good)} good`, body });
          } catch {
            return setProblem('There is no internet, and this browser cannot keep the entry. Leave this form open and save again later.');
          }
          toast.info('No internet. The entry is kept on this phone and sent later.');
          onClose();
        },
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
            <Select disabled={isFixed || isLoading} value={order?.id ?? ''} options={options('Choose the work order')} onChange={(event) => void choose(event.target.value)} />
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
            fields={fields}
            values={data}
            onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))}
          />
        </FormGrid>

        {order && recipe && (
          <>
            <StageChoice order={order} value={stageId} onChange={chooseStage} />
            <EntryRows
              title={order.data.articles}
              action={<Button variant="secondary" size="xs" icon="fa-solid fa-check-double" disabled={totalOf(ready) === 0} onClick={fillAll}>All are good</Button>}
              boxes={BOXES}
              rows={order.lines.map(({ line, size = '' }) => ({ key: line, label: size || 'All', name: size ? `size ${size}` : 'the product', note: `${formatCount(ready[size] ?? 0)} to do` }))}
              values={entries}
              onType={type}
              reasonFor={['rejected', 'rework']}
            />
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
