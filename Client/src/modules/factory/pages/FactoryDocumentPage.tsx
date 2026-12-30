/** Purchase orders, goods receipts, material issues and stock counts: one page, told which by its route. */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import { Alert, Button, PageHeader } from '@shared/components/ui';
import { EntrySearch, SearchPane, StatusDotCell, type CountChip, type RecordColumn } from '@shared/components/workbench';
import { factoryApi } from '@shared/api/factoryApi';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import { findFactoryPage } from '@shared/utils/factoryNav';
import type { DocumentKindKey, FactoryDocument, FactoryDocumentRow } from '../factoryTypes';
import { allRows, useDocument, useDocuments, useFactoryAccess, useFactorySetup, useListState } from '../factoryQueries';
import ExcelButton from '../components/ExcelButton';
import FactoryDocumentDetail from '../components/FactoryDocumentDetail';
import FactoryDocumentForm from '../components/FactoryDocumentForm';
import { DOCUMENT_PATHS, documentStatus } from '../components/documentLinks';

const ORDER_CHIPS = [
  { key: '', label: 'All', dotClass: 'bg-neutral-400' },
  { key: 'open', label: 'Open', dotClass: 'bg-sky-500' },
  { key: 'late', label: 'Late', dotClass: 'bg-rose-500' },
  { key: 'done', label: 'Done', dotClass: 'bg-emerald-500' },
  { key: 'cancelled', label: 'Cancelled', dotClass: 'bg-neutral-300' },
];
/** Only an order can be open or late. */
const ENTRY_CHIPS = ORDER_CHIPS.filter(({ key }) => key !== 'open' && key !== 'late');

export default function FactoryDocumentPage({ kind }: { kind: DocumentKindKey }) {
  const [params, setParams] = useSearchParams();
  const { documents, places } = useFactorySetup();
  const definition = documents[kind];
  const canCreate = useFactoryAccess().may(definition.permission);
  const entry = useEntrySearch<FactoryDocument>();
  const [openId, setOpenId] = useState(params.get('open'));
  const orderId = definition.parent ? params.get('order') : null;
  const order = useDocument('purchase_order', orderId);
  const list = useListState();
  const query = { ...list.query, status: list.filter || undefined };
  const { data, isPending, error, refetch } = useDocuments(kind, query, entry.mode === 'search');
  const page = findFactoryPage(DOCUMENT_PATHS[kind]);
  const hasRate = definition.lineColumns.includes('rate') && data?.data.some((row) => row.total_amount !== undefined);

  /** Drops `?open=` and `?order=` once used, so they do not come back on the next form. */
  const clearLink = () => {
    if (params.size > 0) setParams({}, { replace: true });
  };

  const columns = useMemo((): RecordColumn<FactoryDocumentRow>[] => {
    const placeName = (id: unknown) => places.find((place) => place.id === id)?.name ?? '—';
    return [
      { key: 'doc_no', header: 'Number', cell: (row) => <strong>{row.doc_no}</strong> },
      { key: 'doc_date', header: 'Date', cell: (row) => formatDate(row.doc_date) },
      ...(definition.hasParty ? [{ key: 'party', header: 'Supplier', cell: (row: FactoryDocumentRow) => row.party ?? '—' }] : []),
      ...definition.fields
        .filter(({ key }) => key !== 'notes')
        .map(({ key, label }) => ({ key, header: label, hiddenByDefault: key === 'vehicle_no', cell: (row: FactoryDocumentRow) => row.data[key] ?? '—' })),
      ...(definition.hasPlace ? [{ key: 'place', header: 'Store', cell: (row: FactoryDocumentRow) => placeName(row.data.place_id) }] : []),
      { key: 'line_count', header: 'Materials', align: 'right', cell: (row) => formatCount(row.line_count) },
      ...(definition.isOrder
        ? [
            { key: 'due_date', header: definition.dueLabel ?? 'Due', cell: (row: FactoryDocumentRow) => formatDate(row.due_date) },
            { key: 'progress', header: 'Received', align: 'right' as const, cell: (row: FactoryDocumentRow) => `${Math.floor(row.progress)}%` },
          ]
        : []),
      ...(hasRate ? [{ key: 'total_amount', header: 'Before GST', align: 'right' as const, cell: (row: FactoryDocumentRow) => formatMoney(row.total_amount) }] : []),
      { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...documentStatus(row)} /> },
    ];
  }, [definition, places, hasRate]);

  const chips: CountChip[] = (definition.isOrder ? ORDER_CHIPS : ENTRY_CHIPS).map((chip) => ({ ...chip, count: data?.counts[chip.key || 'all'] }));

  const exportRows = async () => {
    const rows = await allRows((paging) => factoryApi.documents(kind, { ...query, ...paging }));
    return rows.map((row) => ({
      Date: row.doc_date,
      Number: row.doc_no,
      ...(definition.hasParty && { Supplier: row.party ?? '' }),
      ...Object.fromEntries(definition.fields.map(({ key, label }) => [label, String(row.data[key] ?? '')])),
      ...(definition.isOrder && { [definition.dueLabel ?? 'Due']: row.due_date ?? '', 'Received %': row.progress }),
      Materials: row.line_count,
      ...(row.total_amount !== undefined && definition.lineColumns.includes('rate') && { 'Before GST': row.total_amount }),
      Status: documentStatus(row).label,
    }));
  };

  // A link from an order opens a receipt already filled with what is still to come.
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
              <FactoryDocumentForm
                kind={kind}
                source={entry.record ?? order.data ?? null}
                onClose={() => {
                  clearLink();
                  entry.close();
                }}
                onSaved={(saved) => {
                  clearLink();
                  entry.close();
                  setOpenId(saved.id);
                }}
              />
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
          searchPlaceholder={definition.hasParty ? 'Number, supplier or bill' : 'Number or name'}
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
