/** One form for every paper with lines to fill in: orders, receipts, issues, counts, work orders. */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Alert, Button, CreatableSelect, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatDate, formatMoney, todayInputValue } from '@shared/utils/formatters';
import type { DocumentKindKey, FactoryDocument, FieldValues } from '../factoryTypes';
import { useDocumentAction, useDocuments, useFactorySetup, usePlaceStock, useKindFields, useSetupUpdate } from '../factoryQueries';
import { articleCountLines, articleLines, copiedLines, countLines, filledLines, lineAmount, lineProblem, newLine, receivableLines, requestLines, shelfOf, unplannedLines, unsentLines, type DraftLine } from '../documentDraft';
import ArticleLines from './ArticleLines';
import DocumentLines from './DocumentLines';
import FactoryFields from './FactoryFields';

export default function FactoryDocumentForm({
  kind,
  source,
  onClose,
  onSaved,
}: {
  kind: DocumentKindKey;
  /** The order this is made from, or an earlier paper to copy. */
  source: FactoryDocument | null;
  onClose: () => void;
  onSaved: (saved: FactoryDocument) => void;
}) {
  const formId = useId();
  const { settings, places, suppliers, customers, documents } = useFactorySetup();
  const updateSetup = useSetupUpdate();
  const definition = documents[kind];
  const isCount = definition.lineColumns.includes('counted');
  const isArticles = definition.itemKind === 'article';
  // A work order is for one product. A customer order may have several to choose from.
  const isSingle = kind === 'work_order';
  const fields = useKindFields(kind);
  const copied = source?.kind === kind ? source : null;
  const blankLine = () => newLine(isArticles ? { bySize: {} } : {});
  const linesFrom = (parent: FactoryDocument) => (isSingle ? unplannedLines(parent) : isArticles ? unsentLines(parent) : receivableLines(parent));

  const [order, setOrder] = useState(source && !copied ? source : null);
  const [partyId, setPartyId] = useState(source?.party_ledger_id ?? '');
  const [docDate, setDocDate] = useState(todayInputValue());
  const [dueDate, setDueDate] = useState('');
  const [placeId, setPlaceId] = useState(String(copied?.data.place_id ?? places[0]?.id ?? ''));
  const [data, setData] = useState<FieldValues>(() => Object.fromEntries(fields.filter(({ key }) => copied?.data[key]).map(({ key }) => [key, copied!.data[key]])));
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (copied) return isArticles ? articleLines(copied) : copiedLines(copied);
    if (source) return linesFrom(source).slice(0, isSingle ? 1 : undefined);
    return isCount ? [] : [blankLine()];
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // The same key on a retry, so a slow save is never entered twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useDocumentAction(kind, (body: object) => factoryApi.createDocument(kind, body));

  // What is in the store is shown under each size, for goods that leave it or are counted.
  const { data: inStore, isFetching: isShelfLoading, refetch: loadShelf } = usePlaceStock(placeId, isArticles ? 'article' : 'material', isArticles && (isCount || definition.takesStock === true));

  const parentKind = definition.parent ?? kind;
  const canChooseOrder = Boolean(definition.parent && (partyId || !definition.party));
  const openOrders = useDocuments(parentKind, { status: 'open', party_id: definition.party ? partyId : undefined, limit: 100 }, canChooseOrder);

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
      setLines([blankLine()]);
      return;
    }
    void load(async () => {
      const chosen = await factoryApi.document(parentKind, id);
      const offered = linesFrom(chosen);
      if (offered.length === 0) setProblem(`Everything on ${chosen.doc_no} is already ${isSingle ? 'planned' : isArticles ? 'sent' : 'received'}`);
      setOrder(chosen);
      setLines(offered.slice(0, isSingle ? 1 : undefined));
    });
  };

  const chooseParty = (id: string) => {
    setPartyId(id);
    if (order) chooseOrder('');
  };

  const party = definition.party ?? 'supplier';
  const partyLabel = party === 'supplier' ? 'Supplier' : 'Customer';
  const addParty = async (name: string) => {
    const list = party === 'supplier' ? 'suppliers' : 'customers';
    try {
      const added = await factoryApi.createParty(party, { name });
      updateSetup((setup) => ({ ...setup, [list]: [...setup[list], added].sort((a, b) => a.name.localeCompare(b.name)) }));
      return added.id;
    } catch (error) {
      toast.error(errorMessage(error));
      return undefined;
    }
  };

  const loadStore = () =>
    load(async () => {
      const rows = isArticles ? articleCountLines((await loadShelf({ throwOnError: true })).data ?? []) : countLines(await factoryApi.placeStock(placeId, 'material'));
      if (rows.length === 0) setProblem('This store has no stock on record. Add what you find, line by line.');
      setLines(rows);
    });

  const filled = filledLines(lines, definition, order !== null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = definition.party && !partyId ? `Choose the ${party}` : lineProblem(filled, definition);
    setProblem(wrong);
    if (wrong) return;
    save.mutate(
      {
        request_key: requestKey,
        party_ledger_id: partyId || undefined,
        parent_id: order?.id,
        doc_date: docDate,
        due_date: dueDate || undefined,
        data: { ...data, ...(definition.hasPlace && { place_id: placeId }) },
        lines: requestLines(filled, isCount),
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

  const orderArticles = isSingle && order ? unplannedLines(order) : [];
  const total = filled.reduce((sum, line) => sum + lineAmount(line), 0);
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
          summary={
            <span className="tabular-nums">
              {filled.length} {filled.length === 1 ? 'line' : 'lines'}
              {definition.lineColumns.includes('rate') && !isCount && <> · <strong className="text-sm text-neutral-900">{formatMoney(total)}</strong> before GST</>}
            </span>
          }
        />
      }
    >
      <Form id={formId} onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          {definition.party && (
            <FormField label={partyLabel} required>
              <CreatableSelect
                aria-label={partyLabel}
                placeholder={`Choose the ${party}`}
                addLabel={`Add ${party}`}
                options={(party === 'supplier' ? suppliers : customers).map(({ id, name }) => ({ value: id, label: name }))}
                value={partyId}
                onChange={chooseParty}
                onCreateInline={addParty}
              />
            </FormField>
          )}
          {definition.parent && (
            <FormField label="Against order" hint={canChooseOrder ? undefined : `Choose the ${party} first`}>
              <Select
                disabled={!canChooseOrder || isLoading}
                value={order?.id ?? ''}
                options={[
                  { value: '', label: 'Without an order' },
                  // The one chosen is listed even before the list has loaded.
                  ...(order && !openOrders.data?.data.some(({ id }) => id === order.id) ? [{ value: order.id, label: order.doc_no }] : []),
                  ...(canChooseOrder ? (openOrders.data?.data ?? []) : []).map(({ id, doc_no, doc_date, party: name }) => ({ value: id, label: `${doc_no}, ${definition.party ? formatDate(doc_date) : name}` })),
                ]}
                onChange={(event) => chooseOrder(event.target.value)}
              />
            </FormField>
          )}
          {orderArticles.length > 1 && (
            <FormField label="Product" required hint="One work order for each">
              <Select
                value={lines[0]?.item?.id ?? ''}
                options={orderArticles.map(({ item }) => ({ value: item!.id, label: item!.name }))}
                onChange={(event) => setLines(orderArticles.filter(({ item }) => item!.id === event.target.value).slice(0, 1))}
              />
            </FormField>
          )}
          {definition.hasPlace && (
            <FormField label="Store" required hint={definition.placeHint}>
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
            fields={fields}
            values={data}
            onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))}
          />
        </FormGrid>
        {isCount && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" icon="fa-solid fa-list-check" loading={isLoading || (isArticles && isShelfLoading)} disabled={!placeId} onClick={() => void loadStore()}>
              List everything in this store
            </Button>
            <span className="text-xs text-neutral-500">{isArticles ? 'Sizes' : 'Lines'} you leave empty are not changed.</span>
          </div>
        )}
        {isArticles ? (
          <ArticleLines lines={lines} hasRate={definition.lineColumns.includes('rate')} rateLabel={definition.rateLabel} isSingle={isSingle} isCount={isCount} fromOrder={order !== null} shelf={inStore && shelfOf(inStore)} onChange={setLines} />
        ) : (
          <DocumentLines
            kind={definition}
            lines={lines}
            settings={settings}
            placeId={definition.hasPlace ? placeId : ''}
            fromOrder={order !== null}
            onChange={setLines}
          />
        )}
      </Form>
    </Modal>
  );
}
