/** What is in stock, what is low, and what is on its way. */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Button, PageHeader, Select } from '@shared/components/ui';
import { SearchPane, StatusDotCell, type RecordColumn } from '@shared/components/workbench';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatMoney } from '@shared/utils/formatters';
import type { FactoryStockRow } from '../factoryTypes';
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
  const { places } = useFactorySetup();
  const list = useListState(params.get('filter') ?? '');
  const [placeId, setPlaceId] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const query = { ...list.query, filter: list.filter || undefined, place_id: placeId || undefined };
  const { data, isPending, error, refetch } = useStock(query);
  const showValue = data?.value !== undefined;

  const columns = useMemo(
    (): RecordColumn<FactoryStockRow>[] => [
      { key: 'name', header: 'Material', cell: (row) => <strong>{row.name}</strong> },
      { key: 'code', header: 'Code' },
      { key: 'category', header: 'Category', cell: (row) => row.category ?? '—' },
      { key: 'qty', header: 'In stock', align: 'right', cell: (row) => <strong className="tabular-nums">{formatCount(row.qty)} {row.unit}</strong> },
      { key: 'on_order', header: 'On order', align: 'right', cell: (row) => formatCount(row.on_order) },
      { key: 'reorder_level', header: 'Reorder level', align: 'right', cell: (row) => formatCount(row.reorder_level) },
      ...(showValue ? [{ key: 'value', header: 'Value', align: 'right' as const, cell: (row: FactoryStockRow) => formatMoney(row.value) }] : []),
      { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...stockStatus(row)} /> },
    ],
    [showValue],
  );

  const exportRows = async () => {
    const rows = await allRows((paging) => factoryApi.stock({ ...query, ...paging }));
    return rows.map((row) => ({
      Code: row.code,
      Material: row.name,
      Category: row.category ?? '',
      Unit: row.unit,
      'In stock': row.qty,
      'On order': row.on_order,
      'Reorder level': row.reorder_level,
      ...(row.value !== undefined && { Value: row.value }),
    }));
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader title="Stock" icon="fa-solid fa-boxes-stacked" subtitle={showValue ? `Worth ${formatMoney(data?.value)}` : undefined} />
      {error && <Alert action={<Button variant="secondary" size="xs" onClick={() => void refetch()}>Try again</Button>}>{errorMessage(error)}</Alert>}
      <SearchPane<FactoryStockRow>
        key={showValue ? 'priced' : 'plain'}
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Name or code"
        chips={CHIPS.map((chip) => ({ ...chip, count: data?.counts[chip.key || 'all'] }))}
        chipValue={list.filter}
        onChipChange={list.setFilter}
        columns={columns}
        rows={data?.data ?? []}
        rowKey={(row) => row.id}
        onSelect={(row) => setOpenId(row.id)}
        emptyMessage={list.search || list.filter ? 'Nothing matched your search.' : 'No materials yet. Add them under Materials, or load them from Excel.'}
        page={list.page}
        limit={list.limit}
        total={data?.total ?? 0}
        onPageChange={list.setPage}
        onLimitChange={list.setLimit}
        itemLabel="materials"
        loading={isPending}
        toolbarExtra={
          <>
            {places.length > 1 && (
              <Select
                aria-label="Store"
                className="w-40!"
                value={placeId}
                options={[{ value: '', label: 'All stores' }, ...places.map(({ id, name }) => ({ value: id, label: name }))]}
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
