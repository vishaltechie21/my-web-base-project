/** The Schedule H, H1 and X register: what was sold, to whom, on whose prescription. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Button, DataTable, PageHeader, Select, type DataTableColumn } from '@shared/components/ui';
import { DateRangeFilter, presetRange } from '@shared/components/ui/DateRangeFilter';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import { PrintableScreen } from '@shared/print';
import { exportWorkbook } from '@shared/utils/exportWorkbook';
import type { HmsDrugRegisterRow } from '@hospital/types';
import { errorMessage, formatCount, formatDate, formatDateTime, toNumber } from '../components/pharmacyFormat';

const prescriber = (row: HmsDrugRegisterRow) =>
  [row.prescriber_name, row.prescriber_registration && `Reg. ${row.prescriber_registration}`].filter(Boolean).join(', ');
const buyer = (row: HmsDrugRegisterRow) => [row.customer_address, row.customer_mobile].filter(Boolean).join(', ');

const COLUMNS: DataTableColumn<HmsDrugRegisterRow>[] = [
  { key: 'sold_at', header: 'Date', cell: (row) => formatDateTime(row.sold_at) },
  {
    key: 'item_name',
    header: 'Medicine',
    isTitle: true,
    cell: (row) => (
      <span className={row.cancelled ? 'line-through' : ''}>
        <strong>{row.item_name}</strong>
        <span className="block text-[11px] text-neutral-500">Batch {row.batch_number || '--'}, exp {formatDate(row.expiry_date, 'MM/yy', '--')}</span>
      </span>
    ),
  },
  { key: 'quantity', header: 'Quantity', align: 'right', cell: (row) => `${formatCount(row.quantity)} ${row.unit}` },
  { key: 'customer_name', header: 'Patient', cell: (row) => <>{row.customer_name || '--'}<span className="block text-[11px] text-neutral-500">{buyer(row)}</span></> },
  { key: 'prescriber_name', header: 'Prescribed by', cell: (row) => prescriber(row) || '--' },
  { key: 'invoice_no', header: 'Bill', cell: (row) => <>{row.invoice_no || '--'}{row.cancelled && <span className="block text-[11px] font-semibold text-rose-700">Cancelled</span>}</> },
];

export default function DrugRegisterPage() {
  const [range, setRange] = useState(() => presetRange('month'));
  const [schedule, setSchedule] = useState('H1');
  const query = useQuery({
    queryKey: ['hms-drug-register', schedule, range],
    queryFn: () => hospitalPharmacyApi.drugRegister({ ...range, schedule }),
    staleTime: 30_000,
  });
  const rows = query.data ?? [];

  const exportRows = () =>
    exportWorkbook(`Schedule ${schedule} register ${range.from} to ${range.to}`, [
      {
        name: `Schedule ${schedule}`,
        rows: rows.map((row) => ({
          Date: formatDateTime(row.sold_at), 'Bill no.': row.invoice_no ?? '', Medicine: row.item_name, Batch: row.batch_number ?? '',
          Expiry: row.expiry_date ?? '', Quantity: toNumber(row.quantity), Unit: row.unit, Patient: row.customer_name ?? '',
          'Address and mobile': buyer(row), 'Prescribed by': prescriber(row), Remarks: row.cancelled ? 'Bill cancelled' : '',
        })),
      },
    ]).catch((err: unknown) => toast.error(errorMessage(err)));

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader
        title="Drug Register"
        subtitle="Set the schedule of each medicine in Medicines & Stock; every sale is then listed here"
        icon="fa-solid fa-book-medical"
        actions={
          <>
            <Button variant="secondary" size="sm" icon="fa-solid fa-print" disabled={rows.length === 0} onClick={() => window.print()}>Print / PDF</Button>
            <Button size="sm" icon="fa-solid fa-file-excel" disabled={rows.length === 0} onClick={() => void exportRows()}>Excel</Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Schedule" className="w-36!" value={schedule} options={['H1', 'H', 'X'].map((value) => ({ value, label: `Schedule ${value}` }))} onChange={(event) => setSchedule(event.target.value)} />
        <DateRangeFilter value={range} onChange={setRange} />
      </div>
      {query.isError && <Alert action={<Button variant="secondary" size="xs" onClick={() => void query.refetch()}>Try again</Button>}>{errorMessage(query.error)}</Alert>}
      <PrintableScreen document="hospital_report" title={`Schedule ${schedule} register`}>
        <DataTable<HmsDrugRegisterRow>
          title={`Schedule ${schedule} medicines sold`}
          subtitle={`${formatDate(range.from)} to ${formatDate(range.to)}`}
          data={rows}
          columns={COLUMNS}
          loading={query.isPending}
          searchPlaceholder="Search medicine, patient or doctor"
          searchKeys={['item_name', 'customer_name', 'prescriber_name', 'invoice_no', 'batch_number']}
          defaultItemsPerPage={500}
          itemsPerPageOptions={[50, 100, 500, 5000]}
          emptyTitle={`No Schedule ${schedule} medicine was sold in this period`}
        />
      </PrintableScreen>
    </div>
  );
}
