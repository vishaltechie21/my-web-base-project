/** Sends pieces of a work order, material, or both to somebody who works outside the factory. */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Alert, Button, CreatableSelect, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatMoney, todayInputValue, toNumber } from '@shared/utils/formatters';
import type { FactoryDocument, FieldValues } from '../factoryTypes';
import { useChosenPaper, useDocumentAction, useFactorySetup, useKindFields, useSetupUpdate } from '../factoryQueries';
import { filledLines, lastDueDate, lineAmount, lineProblem, newLine, requestLines, type DraftLine } from '../documentDraft';
import { firstReadyStage, readyFor, recipeOf, totalOf } from '../workOrder';
import DocumentLines from './DocumentLines';
import EntryRows, { type Entries } from './EntryRows';
import FactoryFields from './FactoryFields';
import StageChoice from './StageChoice';

export default function JobWorkOutForm({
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
  const { settings, places, job_workers: jobWorkers, documents } = useFactorySetup();
  const updateSetup = useSetupUpdate();
  const definition = documents.jobwork_out;
  const fields = useKindFields('jobwork_out');
  const [jobWorkerId, setJobWorkerId] = useState('');
  const [stageId, setStageId] = useState(() => firstReadyStage(source));
  const [pieces, setPieces] = useState<Entries>({});
  const [pieceRate, setPieceRate] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [placeId, setPlaceId] = useState(String(source?.data.place_id ?? places[0]?.id ?? ''));
  const [docDate, setDocDate] = useState(todayInputValue());
  const [dueDate, setDueDate] = useState('');
  const [data, setData] = useState<FieldValues>({});
  const [problem, setProblem] = useState<string | null>(null);
  // The same key on a retry, so a slow save is never entered twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useDocumentAction('jobwork_out', (body: object) => factoryApi.createDocument('jobwork_out', body));

  const chooseStage = (id: string) => {
    setStageId(id);
    setPieces({});
  };
  const { paper: order, choose, options, isLoading, isFixed } = useChosenPaper('work_order', source, (chosen) => {
    chooseStage(firstReadyStage(chosen));
    if (chosen) setPlaceId(String(chosen.data.place_id));
  });

  const addJobWorker = async (name: string) => {
    try {
      const added = await factoryApi.saveMaster('job_worker', null, { name, data: {} });
      updateSetup((setup) => ({ ...setup, job_workers: [...setup.job_workers, added].sort((a, b) => a.name.localeCompare(b.name)) }));
      return added.id;
    } catch (error) {
      toast.error(errorMessage(error));
      return undefined;
    }
  };

  const ready = order ? readyFor(order, stageId) : {};
  const count = Object.values(pieces).reduce((sum, entry) => sum + toNumber(entry.qty), 0);
  const recipe = order ? recipeOf(order).bom.filter(({ stage_id }) => stage_id === stageId) : [];
  const missing = recipe.filter(({ item_id }) => !lines.some(({ item }) => item?.id === item_id));
  const addRecipe = () =>
    setLines((current) => [
      ...current.filter(({ item }) => item),
      ...missing.map(({ item_id, name, unit, qty }) =>
        newLine({
          item: { id: item_id, name, unit, code: '' },
          values: { qty: String(Number((qty * count).toFixed(3))) },
          known: placeId === order?.data.place_id ? order?.needs?.find((need) => need.item_id === item_id)?.in_stock : undefined,
        }),
      ),
    ]);

  // With pieces, the charge is for each piece and not for the material.
  const lineKind = { ...definition, lineColumns: definition.lineColumns.filter((column) => !order || column !== 'rate') };
  const filled = filledLines(lines, lineKind);
  const charge = order ? count * toNumber(pieceRate) : filled.reduce((sum, line) => sum + lineAmount(line), 0);

  const problemNow = () => {
    if (!jobWorkerId) return 'Choose the job worker';
    if (order && count === 0) return 'Enter how many pieces';
    return order && filled.length === 0 ? null : lineProblem(filled, lineKind);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = problemNow();
    setProblem(wrong);
    if (wrong) return;
    save.mutate(
      {
        request_key: requestKey,
        parent_id: order?.id,
        job_worker_id: jobWorkerId,
        doc_date: docDate,
        due_date: dueDate || undefined,
        data: { ...data, place_id: placeId },
        ...(order && {
          stage_id: stageId,
          piece_rate: pieceRate,
          pieces: Object.entries(pieces).map(([line, { qty }]) => ({ parent_line: Number(line), qty })),
        }),
        lines: requestLines(filled),
      },
      {
        onSuccess: (saved) => {
          toast.success(`${definition.label} ${saved.doc_no} saved`);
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
      title={order ? `${definition.fromParentLabel}: ${order.doc_no}` : `New ${definition.label.toLowerCase()}`}
      size="full"
      disableDismiss={save.isPending}
      footer={
        <FormActions
          formId={formId}
          submitLabel="Save"
          onCancel={onClose}
          saving={save.isPending}
          disabled={isLoading}
          summary={<span className="tabular-nums">{order && <>{formatCount(count)} pieces · </>}<strong className="text-sm text-neutral-900">{formatMoney(charge)}</strong> job charge</span>}
        />
      }
    >
      <Form id={formId} onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Job worker" required>
            <CreatableSelect
              aria-label="Job worker"
              placeholder="Choose the job worker"
              addLabel="Add job worker"
              options={jobWorkers.map(({ id, name }) => ({ value: id, label: name }))}
              value={jobWorkerId}
              onChange={setJobWorkerId}
              onCreateInline={addJobWorker}
            />
          </FormField>
          <FormField label="Work order">
            <Select disabled={isFixed || isLoading} value={order?.id ?? ''} options={options('None, only material')} onChange={(event) => void choose(event.target.value)} />
          </FormField>
          <FormField label="Date" required>
            <Input type="date" required max={todayInputValue()} value={docDate} onChange={(event) => setDocDate(event.target.value)} />
          </FormField>
          <FormField label={definition.dueLabel ?? ''} hint="By law within 1 year. Empty means the last day.">
            <Input type="date" min={docDate} max={lastDueDate(docDate, definition)} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </FormField>
          {places.length > 1 && (
            <FormField label="Store" required hint={definition.placeHint}>
              <Select value={placeId} options={places.map(({ id, name }) => ({ value: id, label: name }))} onChange={(event) => setPlaceId(event.target.value)} />
            </FormField>
          )}
          {order && (
            <FormField label="Job charge for each piece">
              <Input type="number" min={0} step="any" inputMode="decimal" value={pieceRate} onChange={(event) => setPieceRate(event.target.value)} />
            </FormField>
          )}
          <FactoryFields fields={fields} values={data} onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))} />
        </FormGrid>

        {order && (
          <>
            <StageChoice order={order} value={stageId} onChange={chooseStage} />
            <EntryRows
              title={order.data.articles}
              action={
                <Button
                  variant="secondary"
                  size="xs"
                  icon="fa-solid fa-check-double"
                  disabled={totalOf(ready) === 0}
                  onClick={() => setPieces(Object.fromEntries(order.lines.filter(({ size = '' }) => ready[size] > 0).map(({ line, size = '' }) => [line, { qty: String(ready[size]) }])))}
                >
                  Send all
                </Button>
              }
              boxes={[{ key: 'qty', label: 'Send' }]}
              rows={order.lines.map(({ line, size = '' }) => ({ key: line, label: size || 'All', name: size ? `size ${size}` : 'the product', note: `${formatCount(ready[size] ?? 0)} to do` }))}
              values={pieces}
              onType={(line, key, value) => setPieces((all) => ({ ...all, [line]: { ...all[line], [key]: value } }))}
            />
            {missing.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" icon="fa-solid fa-layer-group" disabled={count === 0} onClick={addRecipe}>Add material from the recipe</Button>
                <span className="text-xs text-neutral-500">{missing.map(({ name }) => name).join(', ')}</span>
              </div>
            )}
          </>
        )}
        <DocumentLines kind={lineKind} lines={lines} settings={settings} placeId={placeId} fromOrder={false} onChange={setLines} />
      </Form>
    </Modal>
  );
}
