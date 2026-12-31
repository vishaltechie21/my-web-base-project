/** What a customer sent back: good pieces for the store, and damaged ones. */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Alert, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatMoney, todayInputValue, toNumber } from '@shared/utils/formatters';
import type { FactoryDocument, FieldValues } from '../factoryTypes';
import { useChosenPaper, useDocumentAction, useFactorySetup, useKindFields } from '../factoryQueries';
import { leftWith } from '../jobWork';
import EntryRows, { type Entries } from './EntryRows';
import FactoryFields from './FactoryFields';

const BOXES = [{ key: 'qty', label: 'Good' }, { key: 'rejected', label: 'Damaged' }];

export default function SalesReturnForm({
  source,
  onClose,
  onSaved,
}: {
  /** The dispatch, when the form was opened from one. */
  source: FactoryDocument | null;
  onClose: () => void;
  onSaved: (saved: FactoryDocument) => void;
}) {
  const formId = useId();
  const { documents, places } = useFactorySetup();
  const definition = documents.sales_return;
  const fields = useKindFields('sales_return');
  const [entries, setEntries] = useState<Entries>({});
  const [placeId, setPlaceId] = useState(String(source?.data.place_id ?? places[0]?.id ?? ''));
  const [docDate, setDocDate] = useState(todayInputValue());
  const [data, setData] = useState<FieldValues>({});
  const [problem, setProblem] = useState<string | null>(null);
  // The same key on a retry, so a slow save is never entered twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useDocumentAction('sales_return', (body: object) => factoryApi.createDocument('sales_return', body));
  const { paper: sent, choose, options, isLoading, isFixed } = useChosenPaper('dispatch', source, () => setEntries({}));

  const typed = (line: number, key: string) => toNumber(entries[line]?.[key]);
  const lines = sent?.lines ?? [];
  const good = lines.reduce((sum, { line }) => sum + typed(line, 'qty'), 0);
  const damaged = lines.reduce((sum, { line }) => sum + typed(line, 'rejected'), 0);
  const value = lines.reduce((sum, { line, rate = 0 }) => sum + (typed(line, 'qty') + typed(line, 'rejected')) * rate, 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = !sent ? 'Choose the dispatch' : good + damaged === 0 ? 'Enter how many came back' : null;
    setProblem(wrong);
    if (wrong) return;
    save.mutate(
      {
        request_key: requestKey,
        parent_id: sent?.id,
        doc_date: docDate,
        data: { ...data, place_id: placeId },
        lines: Object.entries(entries).map(([line, entry]) => ({ parent_line: Number(line), ...entry })),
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
      title={sent ? `${definition.fromParentLabel}: ${sent.doc_no}` : `New ${definition.label.toLowerCase()}`}
      size="full"
      disableDismiss={save.isPending}
      footer={
        <FormActions
          formId={formId}
          submitLabel="Save"
          onCancel={onClose}
          saving={save.isPending}
          disabled={isLoading || !sent}
          summary={<span className="tabular-nums">{formatCount(good)} good, {formatCount(damaged)} damaged · <strong className="text-sm text-neutral-900">{formatMoney(value)}</strong> before GST</span>}
        />
      }
    >
      <Form id={formId} onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Dispatch" required hint={sent?.party ?? undefined}>
            <Select disabled={isFixed || isLoading} value={sent?.id ?? ''} options={options('Choose the dispatch')} onChange={(event) => void choose(event.target.value)} />
          </FormField>
          <FormField label="Store" required hint={definition.placeHint}>
            <Select value={placeId} options={places.map(({ id, name }) => ({ value: id, label: name }))} onChange={(event) => setPlaceId(event.target.value)} />
          </FormField>
          <FormField label="Date" required>
            <Input type="date" required min={sent?.doc_date} max={todayInputValue()} value={docDate} onChange={(event) => setDocDate(event.target.value)} />
          </FormField>
          <FactoryFields fields={fields} values={data} onChange={(key, entry) => setData((current) => ({ ...current, [key]: entry }))} />
        </FormGrid>
        {sent && (
          <EntryRows
            title="What came back"
            isWide
            boxes={BOXES}
            rows={lines.filter((line) => leftWith(line) > 0).map((line) => {
              const label = `${sent.items[line.item_id]?.name}${line.size ? `, size ${line.size}` : ''}`;
              return { key: line.line, label, name: label, note: `${formatCount(leftWith(line))} with the customer` };
            })}
            values={entries}
            onType={(line, box, entry) => setEntries((all) => ({ ...all, [line]: { ...all[line], [box]: entry } }))}
          />
        )}
      </Form>
    </Modal>
  );
}
