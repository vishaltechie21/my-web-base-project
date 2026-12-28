/** Purchase bills and returns: enter one on the left tab, find one on the right. */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import { Alert, Button, DataTable, PageHeader, Pagination, Select, type DataTableColumn } from '@shared/components/ui';
import { EntrySearch } from '@shared/components/workbench';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsPurchase } from '@hospital/types';
import { errorMessage, formatDate, formatMoney } from '../components/pharmacyFormat';
import PurchaseBillForm from '../purchases/PurchaseBillForm';
import PurchaseDetailModal from '../purchases/PurchaseDetailModal';
import { PURCHASES_KEY, useSuppliers } from '../purchases/supplierQueries';

const COLUMNS: DataTableColumn<HmsPurchase>[] = [
  { key: 'bill_date', header: 'Date', cell: (row) => formatDate(row.bill_date) },
  {
    key: 'purchase_no',
    header: 'Bill',
    isTitle: true,
    cell: (row) => <><strong>{row.bill_no || row.purchase_no}</strong><span className="block text-[11px] text-neutral-500">{row.kind === 'return' ? 'Return' : 'Purchase'} {row.purchase_no}</span></>,
  },
  { key: 'supplier', header: 'Supplier', cell: (row) => row.supplier?.name ?? '--' },
  { key: 'tax_amount', header: 'GST', align: 'right', cell: (row) => formatMoney(row.tax_amount) },
  {
    key: 'grand_total',
    header: 'Total',
    align: 'right',
    cell: (row) => <strong className={`tabular-nums ${row.kind === 'return' ? 'text-rose-700' : ''}`}>{row.kind === 'return' ? '-' : ''}{formatMoney(row.grand_total)}</strong>,
  },
];

export default function PurchasesPage() {
  const [params] = useSearchParams();
  const canManage = usePermissions().hasPermission('manage_hospital_pharmacy');
  const entry = useEntrySearch<HmsPurchase>();
  const suppliers = useSuppliers();
  const [openId, setOpenId] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState(params.get('supplier') ?? '');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: [...PURCHASES_KEY, 'list', { supplierId, kind, page }],
    queryFn: () => hospitalPharmacyApi.purchases({ page, limit: 25, supplier_id: supplierId || undefined, kind: kind || undefined }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader title="Purchase Bills" subtitle="Every bill adds its medicines to the stock" icon="fa-solid fa-truck-ramp-box" />
      <EntrySearch
        state={entry}
        newLabel="New bill"
        canCreate={canManage}
        entry={
          <PurchaseBillForm
            active={entry.mode === 'entry'}
            onClose={entry.close}
            onSaved={(saved) => {
              entry.close();
              setOpenId(saved.id);
            }}
          />
        }
      >
        {query.isError && <Alert action={<Button variant="secondary" size="xs" onClick={() => void query.refetch()}>Try again</Button>}>{errorMessage(query.error)}</Alert>}
        <DataTable<HmsPurchase>
          title="Bills and returns"
          data={query.data?.data ?? []}
          columns={COLUMNS}
          loading={query.isPending}
          onRowClick={(row) => setOpenId(row.id)}
          showSearch={false}
          showItemsPerPageSelector={false}
          defaultItemsPerPage={25}
          emptyTitle="No purchase bills yet"
          headerActions={
            <div className="flex flex-wrap gap-2">
              <Select
                aria-label="Supplier"
                className="w-44!"
                value={supplierId}
                options={[{ value: '', label: 'All suppliers' }, ...(suppliers.data ?? []).map(({ id, name }) => ({ value: id, label: name }))]}
                onChange={(event) => { setSupplierId(event.target.value); setPage(1); }}
              />
              <Select
                aria-label="Kind"
                className="w-36!"
                value={kind}
                options={[{ value: '', label: 'Bills and returns' }, { value: 'purchase', label: 'Bills' }, { value: 'return', label: 'Returns' }]}
                onChange={(event) => { setKind(event.target.value); setPage(1); }}
              />
            </div>
          }
        />
        <Pagination page={page} limit={25} total={query.data?.total ?? 0} itemLabel="bills" onPageChange={setPage} />
      </EntrySearch>
      {openId && <PurchaseDetailModal key={openId} purchaseId={openId} onClose={() => setOpenId(null)} onOpen={(purchase) => setOpenId(purchase.id)} />}
    </div>
  );
}
