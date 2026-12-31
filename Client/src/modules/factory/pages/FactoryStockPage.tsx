/** What is in stock, what is low, and what is on its way. */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Button, PageHeader, Select } from '@shared/components/ui';
import { SearchPane, StatusDotCell, type RecordColumn } from '@shared/components/workbench';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatMoney } from '@shared/utils/formatters';
import type { FactoryStockRow, ItemKind } from '../factoryTypes';
import { allRows, useFactorySetup, useListState, useStock } from '../factoryQueries';
import ExcelButton from '../components/ExcelButton';
import StockLedgerDialog from '../components/StockLedgerDialog';

const CHIPS = [
  { key: '', label: 'All' },
  { key: 'in', label: 'In stock', dotClass: 'bg-emerald-500' },
  { key: 'low', label: 'Low', dotClass: 'bg-amber-500' },
  { key: 'out', label: 'None left', dotClass: 'bg-rose-500' },
];

function stockStatus(row: FactoryStockRow) {
  if (row.qty === 0) return { label: 'None left', tone: 'danger' as const };
  return row.is_low ? { label: 'Low', tone: 'warning' as const } : { label: 'In stock', tone: 'success' as const };
}

export default function FactoryStockPage() {
  const [params] = useSearchParams();
  const { places, job_workers: jobWorkers } = useFactorySetup();
  const list = useListState(params.get('filter') ?? '');
  const [kind, setKind] = useState<ItemKind>('material');
  const isProducts = kind === 'article';
  const [placeId, setPlaceId] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const query = { ...list.query, kind, filter: list.filter || undefined, place_id: placeId || undefined };
  const { data, isPending, error, refetch } = useStock(query);
  const showValue = data?.value !== undefined;
  const isAway = !isProducts && Boolean(data?.data.some((row) => row.in_progress > 0));

  const columns = useMemo(
    (): RecordColumn<FactoryStockRow>[] => [
      { key: 'name', header: isProducts ? 'Product' : 'Material', cell: (row) => <strong>{row.name}</strong> },
      { key: 'code', header: 'Code' },
      { key: 'qty', header: 'In stock', align: 'right', cell: (row) => <strong className="tabular-nums">{formatCount(row.qty)} {row.unit}</strong> },
      ...(isProducts
        ? [{ key: 'in_progress', header: 'Being made', align: 'right' as const, cell: (row: FactoryStockRow) => formatCount(row.in_progress) }]
        : [
            { key: 'category', header: 'Category', cell: (row: FactoryStockRow) => row.category ?? '—' },
            ...(isAway ? [{ key: 'in_progress', header: 'With job workers', align: 'right' as const, cell: (row: FactoryStockRow) => formatCount(row.in_progress) }] : []),
            { key: 'on_order', header: 'On order', align: 'right' as const, cell: (row: FactoryStockRow) => formatCount(row.on_order) },
            { key: 'reorder_level', header: 'Reorder level', align: 'right' as const, cell: (row: FactoryStockRow) => formatCount(row.reorder_level) },
          ]),
      ...(showValue ? [{ key: 'value', header: 'Value', align: 'right' as const, cell: (row: FactoryStockRow) => formatMoney(row.value) }] : []),
      { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...stockStatus(row)} /> },
    ],
    [isProducts, showValue, isAway],
  );

  const exportRows = async () => {
    const rows = await allRows((paging) => factoryApi.stock({ ...query, ...paging }));
    return rows.map((row) => ({
      Code: row.code,
      [isProducts ? 'Product' : 'Material']: row.name,
      Unit: row.unit,
      'In stock': row.qty,
      ...(isProducts ? { 'Being made': row.in_progress } : { Category: row.category ?? '', 'With job workers': row.in_progress, 'On order': row.on_order, 'Reorder level': row.reorder_level }),
      ...(row.value !== undefined && { Value: row.value }),
    }));
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader title="Stock" icon="fa-solid fa-boxes-stacked" subtitle={showValue ? `Worth ${formatMoney(data?.value)}` : undefined} />
      {error && <Alert action={<Button variant="secondary" size="xs" onClick={() => void refetch()}>Try again</Button>}>{errorMessage(error)}</Alert>}
      <SearchPane<FactoryStockRow>
        key={`${kind}-${showValue}-${isAway}`}
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Name or code"
        chips={CHIPS.filter(({ key }) => !isProducts || key !== 'low').map((chip) => ({ ...chip, count: data?.counts[chip.key || 'all'] }))}
        chipValue={list.filter}
        onChipChange={list.setFilter}
        columns={columns}
        rows={data?.data ?? []}
        rowKey={(row) => row.id}
        onSelect={(row) => setOpenId(row.id)}
        emptyMessage={list.search || list.filter ? 'Nothing matched your search.' : isProducts ? 'No products yet. Add them under Products.' : 'No materials yet. Add them under Materials, or load them from Excel.'}
        page={list.page}
        limit={list.limit}
        total={data?.total ?? 0}
        onPageChange={list.setPage}
        onLimitChange={list.setLimit}
        itemLabel={isProducts ? 'products' : 'materials'}
        loading={isPending}
        toolbarExtra={
          <>
            <Select
              aria-label="What to show"
              className="w-32!"
              value={kind}
              options={[{ value: 'material', label: 'Materials' }, { value: 'article', label: 'Products' }]}
              onChange={(event) => {
                setKind(event.target.value as ItemKind);
                list.setFilter('');
              }}
            />
            {places.length + jobWorkers.length > 1 && (
              <Select
                aria-label="Store"
                className="w-40!"
                value={placeId}
                options={[{ value: '', label: 'All stores' }, ...places.map(({ id, name }) => ({ value: id, label: name })), ...jobWorkers.map(({ id, name }) => ({ value: id, label: `With ${name}` }))]}
                onChange={(event) => {
                  setPlaceId(event.target.value);
                  list.setPage(1);
                }}
              />
            )}
            <ExcelButton filename="Stock" rows={exportRows} disabled={!data?.total} />
          </>
        }
      />
      {openId && <StockLedgerDialog key={openId} id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
