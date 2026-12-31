/** The start of the day: what is low, what is late, where the work is, what was done last. One request. */
import { useNavigate } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import { Alert, Button, DataTable, PageHeader, type DataTableColumn } from '@shared/components/ui';
import ModuleStatCard from '@shared/components/ui/ModuleStatCard';
import { StatusDotCell } from '@shared/components/workbench';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { FactoryBoard, FactoryDocumentRow, FactoryStockRow } from '../factoryTypes';
import { useBoard, useFactorySetup } from '../factoryQueries';
import { DOCUMENT_PATHS, documentLink, documentStatus } from '../components/documentLinks';

const LOW: DataTableColumn<FactoryStockRow>[] = [
  { key: 'name', header: 'Material', isTitle: true, cell: (row) => <strong>{row.name}</strong> },
  { key: 'qty', header: 'In stock', align: 'right', cell: (row) => `${formatCount(row.qty)} ${row.unit}` },
  { key: 'reorder_level', header: 'Reorder level', align: 'right', cell: (row) => formatCount(row.reorder_level) },
  { key: 'on_order', header: 'On order', align: 'right', cell: (row) => formatCount(row.on_order) },
];

const ORDERS: DataTableColumn<FactoryDocumentRow>[] = [
  { key: 'doc_no', header: 'Order', isTitle: true, cell: (row) => <><strong>{row.doc_no}</strong><span className="block text-[11px] text-neutral-500">{row.party}</span></> },
  { key: 'due_date', header: 'Expected by', cell: (row) => formatDate(row.due_date) },
  { key: 'progress', header: 'Received', align: 'right', cell: (row) => `${Math.floor(row.progress)}%` },
  { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...documentStatus(row)} /> },
];

const SALES: DataTableColumn<FactoryDocumentRow>[] = [
  { key: 'doc_no', header: 'Order', isTitle: true, cell: (row) => <><strong>{row.party}</strong><span className="block text-[11px] text-neutral-500">{row.doc_no}, {row.data.articles}</span></> },
  { key: 'due_date', header: 'Deliver by', cell: (row) => formatDate(row.due_date) },
  { key: 'progress', header: 'Sent', align: 'right', cell: (row) => `${Math.floor(row.progress)}%` },
  { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...documentStatus(row)} /> },
];

const JOBS: DataTableColumn<FactoryDocumentRow>[] = [
  { key: 'doc_no', header: 'Challan', isTitle: true, cell: (row) => <><strong>{row.data.job_worker}</strong><span className="block text-[11px] text-neutral-500">{row.doc_no}, {row.data.articles}</span></> },
  { key: 'due_date', header: 'Back by', cell: (row) => formatDate(row.due_date) },
  { key: 'progress', header: 'Back', align: 'right', cell: (row) => `${Math.floor(row.progress)}%` },
  { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...documentStatus(row)} /> },
];

type Work = FactoryBoard['open_work'][number];
type Recent = FactoryBoard['recent'][number];
const TABLE = { showSearch: false, showItemsPerPageSelector: false, defaultItemsPerPage: 8 };

export default function FactoryBoardPage() {
  const navigate = useNavigate();
  const { documents, stages } = useFactorySetup();
  const { data: board, isPending, error, refetch } = useBoard();
  const recent: DataTableColumn<Recent>[] = [
    { key: 'doc_no', header: 'Paper', isTitle: true, cell: (row) => <><strong>{row.doc_no}</strong><span className="block text-[11px] text-neutral-500">{documents[row.kind]?.label}</span></> },
    { key: 'doc_date', header: 'Date', cell: (row) => formatDate(row.doc_date) },
    { key: 'party', header: 'Party', cell: (row) => row.party ?? '—' },
    { key: 'line_count', header: 'Lines', align: 'right', cell: (row) => formatCount(row.line_count) },
    { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...documentStatus(row)} /> },
  ];

  // One column for each stage that has pieces lying at it.
  const work: DataTableColumn<Work>[] = [
    { key: 'doc_no', header: 'Work order', isTitle: true, cell: (row) => <><strong>{row.doc_no}</strong><span className="block text-[11px] text-neutral-500">{row.article}{row.party && `, ${row.party}`}</span></> },
    { key: 'due_date', header: 'Finish by', cell: (row) => formatDate(row.due_date) },
    { key: 'total_qty', header: 'To make', align: 'right', cell: (row) => formatCount(row.total_qty) },
    ...stages
      .filter(({ id }) => board?.open_work.some(({ waiting }) => waiting[id]))
      .map(({ id, name }): DataTableColumn<Work> => ({ key: id, header: `${name} done`, align: 'right', phone: true, cell: ({ waiting }) => formatCount(waiting[id] ?? 0) })),
    ...(board?.open_work.some(({ away }) => away > 0) ? [{ key: 'away', header: 'With job workers', align: 'right' as const, phone: true, cell: ({ away }: Work) => formatCount(away) }] : []),
    { key: 'finished', header: 'Finished', align: 'right', phone: true, cell: (row) => <strong>{formatCount(row.finished)}</strong> },
    { key: 'status', header: 'Status', cell: (row) => <StatusDotCell {...documentStatus(row)} /> },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader title="Factory Dashboard" icon="fa-solid fa-gauge-high" />
      {error && <Alert action={<Button variant="secondary" size="xs" onClick={() => void refetch()}>Try again</Button>}>{errorMessage(error)}</Alert>}
      {isPending && <Loader embedded />}
      {board && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {board.stock_value !== undefined && <ModuleStatCard label="Stock value" value={formatMoney(board.stock_value)} icon="fa-solid fa-indian-rupee-sign" tone="teal" onClick={() => navigate('/factory/stock')} />}
            <ModuleStatCard label="Low materials" value={formatCount(board.materials.low)} icon="fa-solid fa-triangle-exclamation" tone="amber" onClick={() => navigate('/factory/stock?filter=low')} />
            <ModuleStatCard label="Open purchase orders" value={formatCount(board.orders.open)} icon="fa-solid fa-cart-shopping" tone="blue" onClick={() => navigate(DOCUMENT_PATHS.purchase_order)} />
            <ModuleStatCard label="Late purchase orders" value={formatCount(board.orders.late)} icon="fa-solid fa-clock" tone="rose" onClick={() => navigate(DOCUMENT_PATHS.purchase_order)} />
            <ModuleStatCard label="Open work orders" value={formatCount(board.work.open)} icon="fa-solid fa-clipboard-list" tone="blue" onClick={() => navigate(DOCUMENT_PATHS.work_order)} />
            <ModuleStatCard label="Late customer orders" value={formatCount(board.sales.late)} icon="fa-solid fa-truck" tone="rose" onClick={() => navigate(`${DOCUMENT_PATHS.sales_order}?filter=late`)} />
            <ModuleStatCard label="Bills to make" value={formatCount(board.to_bill)} icon="fa-solid fa-file-invoice" tone="amber" onClick={() => navigate(`${DOCUMENT_PATHS.dispatch}?filter=unbilled`)} />
            <ModuleStatCard label="Late work orders" value={formatCount(board.work.late)} icon="fa-solid fa-hourglass-end" tone="rose" onClick={() => navigate(DOCUMENT_PATHS.work_order)} />
          </div>
          <DataTable<Work> title="Work in progress" data={board.open_work} columns={work} onRowClick={(row) => navigate(documentLink('work_order', row.id))} emptyTitle="No open work orders" {...TABLE} />
          <div className="grid gap-4 xl:grid-cols-2">
            <DataTable<FactoryDocumentRow> title="To send to customers" data={board.open_sales} columns={SALES} onRowClick={(row) => navigate(documentLink('sales_order', row.id))} emptyTitle="No open customer orders" {...TABLE} />
            {/* Only for a factory that sends work out. */}
            {board.jobs.all > 0 && <DataTable<FactoryDocumentRow> title="With job workers" data={board.open_jobs} columns={JOBS} onRowClick={(row) => navigate(documentLink('jobwork_out', row.id))} emptyTitle="Everything is back" {...TABLE} />}
            <DataTable<FactoryStockRow> title="Order soon" data={board.low_stock} columns={LOW} onRowClick={() => navigate('/factory/stock?filter=low')} emptyTitle="Nothing is low" {...TABLE} />
            <DataTable<FactoryDocumentRow> title="Waiting to arrive" data={board.open_orders} columns={ORDERS} onRowClick={(row) => navigate(documentLink('purchase_order', row.id))} emptyTitle="No open orders" {...TABLE} />
          </div>
          <DataTable<Recent> title="Latest papers" data={board.recent} columns={recent} onRowClick={(row) => navigate(documentLink(row.kind, row.id))} emptyTitle="Nothing entered yet" {...TABLE} />
        </>
      )}
    </div>
  );
}
