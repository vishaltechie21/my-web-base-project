/** Every kind of paper, from purchase orders to production: one page, told which by its route. */
import { useMemo, useState, type ComponentType } from 'react';
import { useSearchParams } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import { Alert, Button, PageHeader } from '@shared/components/ui';
import { EntrySearch, SearchPane, StatusDotCell, type CountChip, type RecordColumn } from '@shared/components/workbench';
import { factoryApi } from '@shared/api/factoryApi';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import { findFactoryPage } from '@shared/utils/factoryNav';
import type { DocumentKind, DocumentKindKey, FactoryDocument, FactoryDocumentRow } from '../factoryTypes';
import { allRows, useDocument, useDocuments, useFactoryAccess, useFactorySetup, useListState } from '../factoryQueries';
import ExcelButton from '../components/ExcelButton';
import FactoryDocumentDetail from '../components/FactoryDocumentDetail';
import FactoryDocumentForm from '../components/FactoryDocumentForm';
import JobWorkInForm from '../components/JobWorkInForm';
import JobWorkOutForm from '../components/JobWorkOutForm';
import ProductionForm from '../components/ProductionForm';
import SalesReturnForm from '../components/SalesReturnForm';
import WageSheetForm from '../components/WageSheetForm';
import { DOCUMENT_PATHS, documentStatus } from '../components/documentLinks';

const CHIPS = [
  { key: '', label: 'All', dotClass: 'bg-neutral-400' },
  { key: 'open', label: 'Open', dotClass: 'bg-sky-500' },
  { key: 'late', label: 'Late', dotClass: 'bg-rose-500' },
  { key: 'unbilled', label: 'No bill yet', dotClass: 'bg-amber-500' },
  { key: 'done', label: 'Done', dotClass: 'bg-emerald-500' },
  { key: 'cancelled', label: 'Cancelled', dotClass: 'bg-neutral-300' },
];
/** Only an order can be open or late, and only some papers have a bill. */
const chipsOf = ({ isOrder, bill }: DocumentKind) => CHIPS.filter(({ key }) => (key === 'open' || key === 'late' ? isOrder : key === 'unbilled' ? bill : true));

const HIDDEN_FIELDS = new Set(['vehicle_no', 'lr_no', 'ship_to', 'transporter', 'eway_no', 'eway_till']);

interface FormProps {
  source: FactoryDocument | null;
  onClose: () => void;
  onSaved: (saved: FactoryDocument) => void;
}
/** Papers that are not simply lines to fill in. */
const OWN_FORM: Partial<Record<DocumentKindKey, ComponentType<FormProps>>> = {
  production: ProductionForm,
  jobwork_out: JobWorkOutForm,
  jobwork_in: JobWorkInForm,
  wage_sheet: WageSheetForm,
  sales_return: SalesReturnForm,
};

export default function FactoryDocumentPage({ kind }: { kind: DocumentKindKey }) {
  const [params, setParams] = useSearchParams();
  const { documents, places } = useFactorySetup();
  const definition = documents[kind];
  const canCreate = useFactoryAccess().may(definition.permission);
  const entry = useEntrySearch<FactoryDocument>();
  const [openId, setOpenId] = useState(params.get('open'));
  const orderId = definition.parent ? params.get('order') : null;
  const order = useDocument(definition.parent ?? kind, orderId);
  const list = useListState(params.get('filter') ?? '');
  const query = { ...list.query, status: list.filter || undefined };
  const { data, isPending, error, refetch } = useDocuments(kind, query, entry.mode === 'search');
  const page = findFactoryPage(DOCUMENT_PATHS[kind]);
  const amountLabel = definition.amountLabel ?? (definition.lineColumns.includes('rate') ? 'Before GST' : undefined);
  const hasRate = amountLabel !== undefined && data?.data.some((row) => row.total_amount !== undefined);
  const OwnForm = OWN_FORM[kind];

  const partyLabel = definition.party === 'customer' ? 'Customer' : 'Supplier';
  const { itemKind } = definition;
  const isArticles = itemKind === 'article';
  const facts = useMemo(() => definition.facts ?? [], [definition]);

  /** Drops `?open=` and `?order=` once used, so they do not come back on the next form. */
  const clearLink = () => {
    if (params.size > 0) setParams({}, { replace: true });
  };

  const columns = useMemo((): RecordColumn<FactoryDocumentRow>[] => {
    const placeName = (id: unknown) => places.find((place) => place.id === id)?.name ?? '—';
    return [
      { key: 'doc_no', header: 'Number', cell: (row) => <strong>{row.doc_no}</strong> },
      { key: 'doc_date', header: 'Date', cell: (row) => formatDate(row.doc_date) },
      ...(definition.party ? [{ key: 'party', header: partyLabel, cell: (row: FactoryDocumentRow) => row.party ?? '—' }] : []),
      ...facts.map(({ key, label, isNumber }) => ({
        key,
        header: label,
        ...(isNumber && { align: 'right' as const }),
        cell: (row: FactoryDocumentRow) => (isNumber ? formatCount(Number(row.data[key] ?? 0)) : (row.data[key] ?? '—')),
      })),
      ...definition.fields
        .filter(({ key }) => key !== 'notes')
        .map(({ key, label }) => ({ key, header: label, hiddenByDefault: HIDDEN_FIELDS.has(key), cell: (row: FactoryDocumentRow) => row.data[key] ?? '—' })),
      ...(definition.hasPlace ? [{ key: 'place', header: 'Store', cell: (row: FactoryDocumentRow) => placeName(row.data.place_id) }] : []),
      ...(isArticles ? [{ key: 'total_qty', header: kind === 'production' ? 'Good' : 'Quantity', align: 'right' as const, cell: (row: FactoryDocumentRow) => formatCount(row.total_qty) }] : []),
      ...(itemKind === 'material' ? [{ key: 'line_count', header: 'Materials', align: 'right' as const, cell: (row: FactoryDocumentRow) => formatCount(row.line_count) }] : []),
      ...(definition.isOrder
        ? [
            { key: 'due_date', header: definition.dueLabel ?? 'Due', cell: (row: FactoryDocumentRow) => formatDate(row.due_date) },
          ]
        : []),
      ...(definition.progressLabel ? [{ key: 'progress', header: definition.progressLabel, align: 'right' as const, cell: (row: FactoryDocumentRow) => `${Math.floor(row.progress)}%` }] : []),
      ...(hasRate ? [{ key: 'total_amount', header: amountLabel, align: 'right' as const, cell: (row: FactoryDocumentRow) => formatMoney(row.total_amount) }] : []),
      ...(definition.bill ? [{ key: 'voucher_no', header: definition.bill.label, cell: (row: FactoryDocumentRow) => row.voucher_no ?? '—' }] : []),
      { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...documentStatus(row)} /> },
    ];
  }, [definition, facts, isArticles, itemKind, kind, partyLabel, places, hasRate, amountLabel]);

  const chips: CountChip[] = chipsOf(definition).map((chip) => ({ ...chip, count: data?.counts[chip.key || 'all'] }));

  const exportRows = async () => {
    const rows = await allRows((paging) => factoryApi.documents(kind, { ...query, ...paging }));
    return rows.map((row) => ({
      Date: row.doc_date,
      Number: row.doc_no,
      ...(definition.party && { [partyLabel]: row.party ?? '' }),
      ...Object.fromEntries(facts.map(({ key, label }) => [label, String(row.data[key] ?? '')])),
      ...Object.fromEntries(definition.fields.map(({ key, label }) => [label, String(row.data[key] ?? '')])),
      ...(definition.isOrder && { [definition.dueLabel ?? 'Due']: row.due_date ?? '' }),
      ...(definition.progressLabel && { [`${definition.progressLabel} %`]: row.progress }),
      ...(isArticles && { Quantity: row.total_qty }),
      ...(itemKind === 'material' && { Materials: row.line_count }),
      ...(row.total_amount !== undefined && amountLabel && { [amountLabel]: row.total_amount }),
      ...(definition.bill && { [definition.bill.label]: row.voucher_no ?? '', ...(row.billed !== undefined && { Billed: row.billed ?? '' }) }),
      Status: documentStatus(row).label,
    }));
  };

  const form = {
    source: entry.record ?? order.data ?? null,
    onClose: () => {
      clearLink();
      entry.close();
    },
    onSaved: (saved: FactoryDocument) => {
      clearLink();
      entry.close();
      setOpenId(saved.id);
    },
  };
  // A link from an order opens the next paper already filled with what is still to do.
  const isWaiting = orderId !== null && order.isPending;
  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader title={definition.plural} icon={page?.icon} />
      <EntrySearch
        state={entry}
        newLabel={`New ${definition.label.toLowerCase()}`}
        canCreate={canCreate}
        entry={
          isWaiting ? <Loader embedded /> : (
            <>
              {order.error && <Alert className="mb-2">{errorMessage(order.error)}</Alert>}
              {OwnForm ? <OwnForm {...form} /> : <FactoryDocumentForm kind={kind} {...form} />}
            </>
          )
        }
      >
        {error && <Alert action={<Button variant="secondary" size="xs" onClick={() => void refetch()}>Try again</Button>}>{errorMessage(error)}</Alert>}
        <SearchPane<FactoryDocumentRow>
          // Columns can appear once the first rows are here.
          key={hasRate ? 'priced' : 'plain'}
          search={list.search}
          onSearchChange={list.setSearch}
          searchPlaceholder={isArticles ? 'Number, product or customer' : definition.party ? 'Number, supplier or bill' : itemKind === 'both' ? 'Number, job worker or product' : 'Number or name'}
          chips={chips}
          chipValue={list.filter}
          onChipChange={list.setFilter}
          columns={columns}
          rows={data?.data ?? []}
          rowKey={(row) => row.id}
          onSelect={(row) => setOpenId(row.id)}
          emptyMessage={list.search || list.filter ? 'Nothing matched your search.' : `No ${definition.plural.toLowerCase()} yet.`}
          page={list.page}
          limit={list.limit}
          total={data?.total ?? 0}
          onPageChange={list.setPage}
          onLimitChange={list.setLimit}
          itemLabel={definition.plural.toLowerCase()}
          loading={isPending}
          toolbarExtra={<ExcelButton filename={definition.plural} rows={exportRows} disabled={!data?.total} />}
        />
      </EntrySearch>
      {openId && (
        <FactoryDocumentDetail
          key={openId}
          kind={kind}
          id={openId}
          onClose={() => {
            clearLink();
            setOpenId(null);
          }}
          onCopy={(source) => {
            clearLink();
            setOpenId(null);
            entry.open(source);
          }}
        />
      )}
    </div>
  );
}
