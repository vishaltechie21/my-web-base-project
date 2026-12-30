/** The start of the day: what is low, what is late, what was done last. One request. */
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

type Recent = FactoryBoard['recent'][number];
const TABLE = { showSearch: false, showItemsPerPageSelector: false, defaultItemsPerPage: 8 };

export default function FactoryBoardPage() {
  const navigate = useNavigate();
  const { documents } = useFactorySetup();
  const { data: board, isPending, error, refetch } = useBoard();
  const recent: DataTableColumn<Recent>[] = [
    { key: 'doc_no', header: 'Paper', isTitle: true, cell: (row) => <><strong>{row.doc_no}</strong><span className="block text-[11px] text-neutral-500">{documents[row.kind]?.label}</span></> },
    { key: 'doc_date', header: 'Date', cell: (row) => formatDate(row.doc_date) },
    { key: 'party', header: 'Supplier', cell: (row) => row.party ?? '—' },
    { key: 'line_count', header: 'Materials', align: 'right', cell: (row) => formatCount(row.line_count) },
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
            <ModuleStatCard label="Open orders" value={formatCount(board.orders.open)} icon="fa-solid fa-cart-shopping" tone="blue" onClick={() => navigate(DOCUMENT_PATHS.purchase_order)} />
            <ModuleStatCard label="Late orders" value={formatCount(board.orders.late)} icon="fa-solid fa-clock" tone="rose" onClick={() => navigate(DOCUMENT_PATHS.purchase_order)} />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <DataTable<FactoryStockRow> title="Order soon" data={board.low_stock} columns={LOW} onRowClick={() => navigate('/factory/stock?filter=low')} emptyTitle="Nothing is low" {...TABLE} />
            <DataTable<FactoryDocumentRow> title="Waiting to arrive" data={board.open_orders} columns={ORDERS} onRowClick={(row) => navigate(documentLink('purchase_order', row.id))} emptyTitle="No open orders" {...TABLE} />
          </div>
          <DataTable<Recent> title="Latest papers" data={board.recent} columns={recent} onRowClick={(row) => navigate(documentLink(row.kind, row.id))} emptyTitle="Nothing entered yet" {...TABLE} />
        </>
      )}
    </div>
  );
}
