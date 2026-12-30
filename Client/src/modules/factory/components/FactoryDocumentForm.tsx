/** One form for every paper: order, receipt, issue, count. */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Alert, Button, CreatableSelect, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatDate, formatMoney, todayInputValue } from '@shared/utils/formatters';
import type { DocumentKindKey, FactoryDocument, FieldValues } from '../factoryTypes';
import { useDocumentAction, useDocuments, useFactorySetup, useSetupUpdate } from '../factoryQueries';
import { copiedLines, countLines, filledLines, lineAmount, lineProblem, newLine, receivableLines, requestLines, type DraftLine } from '../documentDraft';
import DocumentLines from './DocumentLines';
import FactoryFields from './FactoryFields';

export default function FactoryDocumentForm({
  kind,
  source,
  onClose,
  onSaved,
}: {
  kind: DocumentKindKey;
  /** The order being received, or an earlier paper to copy. */
  source: FactoryDocument | null;
  onClose: () => void;
  onSaved: (saved: FactoryDocument) => void;
}) {
  const formId = useId();
  const { settings, places, suppliers, documents } = useFactorySetup();
  const updateSetup = useSetupUpdate();
  const definition = documents[kind];
  const isCount = definition.lineColumns.includes('counted');
  const copied = source?.kind === kind ? source : null;

  const [order, setOrder] = useState(source && !copied ? source : null);
  const [partyId, setPartyId] = useState(source?.party_ledger_id ?? '');
  const [docDate, setDocDate] = useState(todayInputValue());
  const [dueDate, setDueDate] = useState('');
  const [placeId, setPlaceId] = useState(String(copied?.data.place_id ?? places[0]?.id ?? ''));
  const [data, setData] = useState<FieldValues>(copied?.data ?? {});
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (copied) return copiedLines(copied);
    if (source) return receivableLines(source);
    return isCount ? [] : [newLine()];
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // The same key on a retry, so a slow save is never entered twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useDocumentAction(kind, (body: object) => factoryApi.createDocument(kind, body));

  const openOrders = useDocuments('purchase_order', { status: 'open', party_id: partyId, limit: 100 }, Boolean(definition.parent && partyId));

  /** Fetches something to fill the lines with, and shows what goes wrong. */
  const load = async (work: () => Promise<void>) => {
    setIsLoading(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const chooseOrder = (id: string) => {
    if (!id) {
      setOrder(null);
      setLines([newLine()]);
      return;
    }
    void load(async () => {
      const chosen = await factoryApi.document('purchase_order', id);
      setOrder(chosen);
      setLines(receivableLines(chosen));
    });
  };

  const chooseParty = (id: string) => {
    setPartyId(id);
    if (order) chooseOrder('');
  };

  const addSupplier = async (name: string) => {
    try {
      const supplier = await factoryApi.createSupplier({ name });
      updateSetup((setup) => ({ ...setup, suppliers: [...setup.suppliers, supplier].sort((a, b) => a.name.localeCompare(b.name)) }));
      return supplier.id;
    } catch (error) {
      toast.error(errorMessage(error));
      return undefined;
    }
  };

  const loadStore = () =>
    load(async () => {
      const rows = countLines(await factoryApi.placeStock(placeId));
      if (rows.length === 0) setProblem('This store has no stock on record. Add what you find, line by line.');
      setLines(rows);
    });

  const filled = filledLines(lines, definition);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = definition.hasParty && !partyId ? 'Choose the supplier' : lineProblem(filled, definition);
    setProblem(wrong);
    if (wrong) return;
    save.mutate(
      {
        request_key: requestKey,
        party_ledger_id: partyId || undefined,
        parent_id: order?.id,
        doc_date: docDate,
        due_date: dueDate || undefined,
        data: { ...data, place_id: placeId },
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

  const total = filled.reduce((sum, line) => sum + lineAmount(line), 0);
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={order ? `Receive ${order.doc_no}` : `New ${definition.label.toLowerCase()}`}
      size="full"
      disableDismiss={save.isPending}
      footer={
        <FormActions
          formId={formId}
          submitLabel="Save"
          onCancel={onClose}
          saving={save.isPending}
          disabled={isLoading}
          summary={
            <span className="tabular-nums">
              {filled.length} {filled.length === 1 ? 'line' : 'lines'}
              {definition.lineColumns.includes('rate') && <> · <strong className="text-sm text-neutral-900">{formatMoney(total)}</strong> before GST</>}
            </span>
          }
        />
      }
    >
      <Form id={formId} onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          {definition.hasParty && (
            <FormField label="Supplier" required>
              <CreatableSelect
                size="md"
                aria-label="Supplier"
                placeholder="Choose the supplier"
                addLabel="Add supplier"
                options={suppliers.map(({ id, name }) => ({ value: id, label: name }))}
                value={partyId}
                onChange={chooseParty}
                onCreateInline={addSupplier}
              />
            </FormField>
          )}
          {definition.parent && (
            <FormField label="Against order" hint={partyId ? undefined : 'Choose the supplier first'}>
              <Select
                disabled={!partyId || isLoading}
                value={order?.id ?? ''}
                options={[
                  { value: '', label: 'Without an order' },
                  // The one being received is listed even before the list has loaded.
                  ...(order && !openOrders.data?.data.some(({ id }) => id === order.id) ? [{ value: order.id, label: order.doc_no }] : []),
                  ...(partyId ? (openOrders.data?.data ?? []) : []).map(({ id, doc_no, doc_date }) => ({ value: id, label: `${doc_no}, ${formatDate(doc_date)}` })),
                ]}
                onChange={(event) => chooseOrder(event.target.value)}
              />
            </FormField>
          )}
          {definition.hasPlace && (
            <FormField label="Store" required>
              <Select
                value={placeId}
                options={places.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(event) => {
                  setPlaceId(event.target.value);
                  // What was on record belongs to the other store.
                  if (isCount) setLines([]);
                  else if (!order) setLines((current) => current.map((line) => ({ ...line, known: undefined })));
                }}
              />
            </FormField>
          )}
          <FormField label="Date" required>
            <Input type="date" required max={todayInputValue()} value={docDate} onChange={(event) => setDocDate(event.target.value)} />
          </FormField>
          {definition.dueLabel && (
            <FormField label={definition.dueLabel}>
              <Input type="date" min={docDate} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </FormField>
          )}
          <FactoryFields
            fields={[...definition.fields, ...(settings?.fields[kind] ?? [])]}
            values={data}
            settings={settings}
            onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))}
          />
        </FormGrid>
        {isCount && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" icon="fa-solid fa-list-check" loading={isLoading} disabled={!placeId} onClick={() => void loadStore()}>
              List everything in this store
            </Button>
            <span className="text-xs text-neutral-500">Lines you leave empty are not changed.</span>
          </div>
        )}
        <DocumentLines
          kind={definition}
          lines={lines}
          settings={settings}
          placeId={definition.hasPlace ? placeId : ''}
          fromOrder={order !== null}
          onChange={setLines}
        />
      </Form>
    </Modal>
  );
}
