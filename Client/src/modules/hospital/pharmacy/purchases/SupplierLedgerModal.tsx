/** One supplier's account: every bill, return and payment behind the balance. */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, Modal, WhatsAppButton, type DataTableColumn } from '@shared/components/ui';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsSupplier } from '@hospital/types';
import { errorMessage, formatDate, formatMoney } from '../components/pharmacyFormat';
import { ledgerRows, type LedgerRow } from './supplierPayment';
import { SUPPLIERS_KEY } from './supplierQueries';

const amount = (value: number) => <span className="tabular-nums">{value ? formatMoney(value) : ''}</span>;
const COLUMNS: DataTableColumn<LedgerRow>[] = [
  { key: 'date', header: 'Date', cell: (row) => formatDate(row.date) },
  { key: 'what', header: 'Entry', isTitle: true },
  { key: 'billed', header: 'Billed', align: 'right', cell: (row) => amount(row.billed) },
  { key: 'settled', header: 'Paid or returned', align: 'right', cell: (row) => amount(row.settled) },
  { key: 'balance', header: 'You owe', align: 'right', cell: (row) => <strong className="tabular-nums">{formatMoney(row.balance)}</strong> },
];

export default function SupplierLedgerModal({
  supplier,
  onOpenBill,
  onClose,
}: {
  supplier: HmsSupplier;
  onOpenBill: (purchaseId: string) => void;
  onClose: () => void;
}) {
  const query = useQuery({
    // Under the supplier list's key, so a new bill or payment refreshes both.
    queryKey: [...SUPPLIERS_KEY, supplier.id, 'ledger'],
    queryFn: () => hospitalPharmacyApi.supplierLedger(supplier.id),
  });
  const rows = useMemo(() => (query.data ? ledgerRows(supplier, query.data) : []), [supplier, query.data]);

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={supplier.name}
      subtitle={`You owe ${formatMoney(supplier.balance)}`}
      icon="fa-solid fa-book"
      footer={
        <WhatsAppButton
          label="Send account"
          phone={supplier.phone}
          message={() =>
            [
              `Account with ${supplier.name}, balance ${formatMoney(supplier.balance)}:`,
              ...rows.slice(0, 20).map((row) => `${formatDate(row.date)}: ${row.what}, ${formatMoney(row.billed || row.settled)}`),
            ].join('\n')
          }
        />
      }
    >
      <DataTable<LedgerRow>
        data={rows}
        columns={COLUMNS}
        loading={query.isPending}
        showHeader={false}
        showSearch={false}
        defaultItemsPerPage={25}
        onRowClick={(row) => row.purchaseId && onOpenBill(row.purchaseId)}
        emptyTitle={query.isError ? errorMessage(query.error) : 'No bills or payments yet'}
      />
    </Modal>
  );
}
