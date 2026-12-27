/** Suppliers, what is owed to each, and paying them. */
import { useState } from 'react';
import { usePermissions } from '@core/auth/permissions-context';
import { Alert, Button, DataTable, PageHeader, WhatsAppButton, type DataTableColumn } from '@shared/components/ui';
import { EntrySearch } from '@shared/components/workbench';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import type { HmsSupplier } from '@hospital/types';
import { errorMessage, formatDate, formatMoney } from '../components/pharmacyFormat';
import PurchaseDetailModal from '../purchases/PurchaseDetailModal';
import SupplierFormModal from '../purchases/SupplierFormModal';
import SupplierLedgerModal from '../purchases/SupplierLedgerModal';
import SupplierPaymentModal from '../purchases/SupplierPaymentModal';
import { useSuppliers } from '../purchases/supplierQueries';

const COLUMNS: DataTableColumn<HmsSupplier>[] = [
  {
    key: 'name',
    header: 'Supplier',
    isTitle: true,
    cell: (row) => <><strong>{row.name}</strong><span className="block text-[11px] text-neutral-500">{[row.phone, row.gstin, !row.is_active && 'Not in use'].filter(Boolean).join(' · ')}</span></>,
  },
  { key: 'last_bill_date', header: 'Last bill', cell: (row) => formatDate(row.last_bill_date) },
  { key: 'purchased', header: 'Bought', align: 'right', cell: (row) => formatMoney(row.purchased) },
  { key: 'returned', header: 'Returned', align: 'right', cell: (row) => formatMoney(row.returned) },
  { key: 'paid', header: 'Paid', align: 'right', cell: (row) => formatMoney(row.paid) },
  { key: 'balance', header: 'You owe', align: 'right', cell: (row) => <strong className="tabular-nums">{formatMoney(row.balance)}</strong> },
];

export default function SuppliersPage() {
  const query = useSuppliers();
  const canManage = usePermissions().hasPermission('manage_hospital_pharmacy');
  const entry = useEntrySearch<HmsSupplier>();
  const [ledgerId, setLedgerId] = useState<string | null>(null);
  const [purchaseId, setPurchaseId] = useState<string | null>(null);
  const suppliers = query.data ?? [];
  const ledgerOf = suppliers.find(({ id }) => id === ledgerId);
  const owed = suppliers.reduce((sum, row) => sum + Math.max(0, row.balance), 0);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader title="Suppliers" subtitle={query.data ? `You owe ${formatMoney(owed)} in all` : 'What you owe to each'} icon="fa-solid fa-truck" />
      <EntrySearch
        state={entry}
        newLabel="New supplier"
        canCreate={canManage}
        entry={
          entry.kind === 'pay' && entry.record ? (
            <SupplierPaymentModal supplier={entry.record} onClose={entry.close} />
          ) : (
            <SupplierFormModal supplier={entry.record} onClose={entry.close} onSaved={entry.close} />
          )
        }
      >
        {query.isError && <Alert action={<Button variant="secondary" size="xs" onClick={() => void query.refetch()}>Try again</Button>}>{errorMessage(query.error)}</Alert>}
        <DataTable<HmsSupplier>
          title="Suppliers"
          subtitle="Click one to see its account"
          data={suppliers}
          columns={COLUMNS}
          loading={query.isPending}
          onRowClick={(row) => setLedgerId(row.id)}
          searchPlaceholder="Search name, phone or GSTIN"
          searchKeys={['name', 'phone', 'gstin']}
          defaultItemsPerPage={25}
          emptyTitle="No suppliers yet"
          rowActions={(row) => (
            <div className="flex justify-end gap-1.5">
              <WhatsAppButton iconOnly size="xs" label={`Message ${row.name}`} phone={row.phone} message={() => `Hello ${row.name},`} />
              {canManage && <Button size="xs" variant="secondary" onClick={() => entry.open(row, 'pay')}>Pay</Button>}
              {canManage && <Button size="xs" variant="secondary" iconOnly icon="fa-solid fa-pen" aria-label={`Edit ${row.name}`} onClick={() => entry.open(row, 'edit')} />}
            </div>
          )}
        />
      </EntrySearch>
      {ledgerOf && !purchaseId && <SupplierLedgerModal supplier={ledgerOf} onOpenBill={setPurchaseId} onClose={() => setLedgerId(null)} />}
      {purchaseId && <PurchaseDetailModal key={purchaseId} purchaseId={purchaseId} onClose={() => setPurchaseId(null)} onOpen={(purchase) => setPurchaseId(purchase.id)} />}
    </div>
  );
}
