/** One purchase bill or return: print it, send it, print stickers, send goods back. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import Loader from '@shared/components/Loader';
import { Alert, Button, DataTable, Modal, WhatsAppButton, type DataTableColumn } from '@shared/components/ui';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import { PrintableScreen } from '@shared/print';
import type { HmsPurchase, HmsPurchaseItem } from '@hospital/types';
import BatchLabelsModal from '../components/BatchLabelsModal';
import { errorMessage, formatCount, formatDate, formatMoney, toNumber } from '../components/pharmacyFormat';
import PurchaseReturnModal from './PurchaseReturnModal';
import { PURCHASES_KEY } from './supplierQueries';

const COLUMNS: DataTableColumn<HmsPurchaseItem>[] = [
  {
    key: 'item',
    header: 'Medicine',
    isTitle: true,
    cell: (row) => (
      <>
        <strong>{row.item?.name}</strong>
        <span className="block text-[11px] text-neutral-500">Batch {row.batch?.batch_number ?? '--'}, exp {formatDate(row.batch?.expiry_date, 'MM/yy', '--')}</span>
      </>
    ),
  },
  { key: 'quantity', header: 'Quantity', align: 'right', cell: (row) => `${formatCount(row.quantity)}${toNumber(row.free_quantity) ? ` + ${formatCount(row.free_quantity)} free` : ''} ${row.item?.unit ?? ''}` },
  { key: 'rate', header: 'Rate', align: 'right', cell: (row) => formatMoney(row.rate) },
  { key: 'mrp', header: 'MRP', align: 'right', cell: (row) => formatMoney(row.mrp) },
  { key: 'discount_percent', header: 'Disc.', align: 'right', cell: (row) => `${toNumber(row.discount_percent)}%` },
  { key: 'gst_rate', header: 'GST', align: 'right', cell: (row) => `${toNumber(row.gst_rate)}%` },
  { key: 'taxable_amount', header: 'Amount', align: 'right', cell: (row) => formatMoney(toNumber(row.taxable_amount) + toNumber(row.tax_amount)) },
];

export default function PurchaseDetailModal({
  purchaseId,
  onClose,
  onOpen,
}: {
  purchaseId: string;
  onClose: () => void;
  /** Shows another one, such as the return just made from this bill. */
  onOpen: (purchase: HmsPurchase) => void;
}) {
  const [step, setStep] = useState<'view' | 'labels' | 'return'>('view');
  const canManage = usePermissions().hasPermission('manage_hospital_pharmacy');
  const query = useQuery({ queryKey: [...PURCHASES_KEY, purchaseId], queryFn: () => hospitalPharmacyApi.purchase(purchaseId) });
  const purchase = query.data;
  const isReturn = purchase?.kind === 'return';
  const items = purchase?.items ?? [];
  const title = isReturn ? `Debit note ${purchase?.purchase_no}` : `Purchase bill ${purchase?.bill_no ?? ''}`;

  if (purchase && step === 'labels') {
    return (
      <BatchLabelsModal
        onClose={() => setStep('view')}
        batches={items.flatMap(({ item, batch, quantity, free_quantity, mrp }) =>
          item && batch
            ? [{
                ...batch,
                name: item.name,
                unit: item.unit,
                units_per_strip: item.units_per_strip,
                mrp: toNumber(mrp),
                suggested: Math.ceil((toNumber(quantity) + toNumber(free_quantity)) / (item.units_per_strip || 1)),
              }]
            : [],
        )}
      />
    );
  }
  if (purchase && step === 'return') {
    return (
      <PurchaseReturnModal
        initialSupplierId={purchase.supplier_id}
        billNo={purchase.bill_no ?? undefined}
        batches={items.flatMap(({ item, batch, rate }) =>
          item && batch && toNumber(batch.quantity_on_hand) > 0 ? [{ ...batch, name: item.name, cost_price: toNumber(batch.cost_price ?? rate) }] : [],
        )}
        onClose={() => setStep('view')}
        onSaved={(saved) => {
          setStep('view');
          onOpen(saved);
        }}
      />
    );
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={purchase ? title : 'Purchase bill'}
      subtitle={purchase && `${purchase.supplier?.name ?? ''}, ${formatDate(purchase.bill_date)}`}
      icon={isReturn ? 'fa-solid fa-truck-arrow-right' : 'fa-solid fa-truck-ramp-box'}
      footer={
        purchase && (
          <div className="flex w-full flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" icon="fa-solid fa-print" onClick={() => window.print()}>Print</Button>
            <WhatsAppButton
              phone={purchase.supplier?.phone}
              message={() =>
                [
                  isReturn ? `Goods returned, debit note ${purchase.purchase_no} dated ${formatDate(purchase.bill_date)}:` : `About your bill ${purchase.bill_no} dated ${formatDate(purchase.bill_date)}:`,
                  ...items.map((row) => `- ${row.item?.name}, batch ${row.batch?.batch_number ?? '--'}: ${formatCount(row.quantity)} ${row.item?.unit ?? ''}`),
                  `Total ${formatMoney(purchase.grand_total)}`,
                ].join('\n')
              }
            />
            {!isReturn && <Button variant="secondary" size="sm" icon="fa-solid fa-barcode" onClick={() => setStep('labels')}>Print stickers</Button>}
            {!isReturn && canManage && <Button variant="secondary" size="sm" icon="fa-solid fa-truck-arrow-right" onClick={() => setStep('return')}>Return items</Button>}
          </div>
        )
      }
    >
      {query.isError && <Alert>{errorMessage(query.error)}</Alert>}
      {query.isPending && <Loader embedded />}
      {purchase && (
        <PrintableScreen document="hospital_report" title={`${title}, ${purchase.supplier?.name ?? ''}, ${formatDate(purchase.bill_date)}`}>
          <DataTable<HmsPurchaseItem> data={items} columns={COLUMNS} showHeader={false} showSearch={false} defaultItemsPerPage={500} />
          <dl className="ml-auto mt-3 grid w-fit grid-cols-2 gap-x-6 gap-y-1 text-right text-sm tabular-nums">
            <dt className="text-neutral-500">Taxable</dt><dd>{formatMoney(purchase.taxable_amount)}</dd>
            <dt className="text-neutral-500">{purchase.is_interstate ? 'IGST' : 'CGST + SGST'}</dt><dd>{formatMoney(purchase.tax_amount)}</dd>
            <dt className="text-neutral-500">Round off</dt><dd>{formatMoney(purchase.round_off)}</dd>
            <dt className="font-bold">Total</dt><dd className="font-bold">{formatMoney(purchase.grand_total)}</dd>
          </dl>
          {purchase.notes && <p className="mt-2 text-xs text-neutral-600">Note: {purchase.notes}</p>}
        </PrintableScreen>
      )}
    </Modal>
  );
}
