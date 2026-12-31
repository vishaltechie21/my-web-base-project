/** One material or product: where it lies, and every movement with the paper behind it. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import { Alert, DataTable, Modal, Pagination, type DataTableColumn } from '@shared/components/ui';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { FactoryLedger } from '../factoryTypes';
import { useFactorySetup, useStockLedger } from '../factoryQueries';
import { documentLink } from './documentLinks';

type Balance = FactoryLedger['balances'][number] & { id: number };
type Movement = FactoryLedger['movements'][number];
const LIMIT = 25;

const SIZE = { key: 'size', header: 'Size', cell: ({ size }: { size: string }) => size || '—' };
const PLACE = { key: 'place', header: 'Place', isTitle: true, cell: (row: Balance) => row.place };
const BALANCES: DataTableColumn<Balance>[] = [
  { key: 'lot', header: 'Lot', cell: (row) => row.lot || '—' },
  { key: 'first_in', header: 'Since', cell: (row) => formatDate(row.first_in) },
  { key: 'qty', header: 'Quantity', align: 'right', cell: (row) => formatCount(row.qty) },
];
const BALANCE_VALUE: DataTableColumn<Balance> = { key: 'value', header: 'Value', align: 'right', cell: (row) => formatMoney(row.value) };

export default function StockLedgerDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { documents } = useFactorySetup();
  const [page, setPage] = useState(1);
  const { data: ledger, isPending, error } = useStockLedger(id, page, LIMIT);

  const movements: DataTableColumn<Movement>[] = [
    { key: 'moved_on', header: 'Date', cell: (row) => formatDate(row.moved_on) },
    {
      key: 'doc_no',
      header: 'Paper',
      isTitle: true,
      cell: (row) => (
        <>
          <Link className="font-semibold text-primary" to={documentLink(row.kind, row.document_id)}>{row.doc_no}</Link>
          <span className="block text-[11px] text-neutral-500">{documents[row.kind]?.label}{row.is_reversal && ', cancelled'}{row.party && `, ${row.party}`}</span>
        </>
      ),
    },
    { key: 'place', header: 'Place', cell: (row) => row.place },
    { key: 'lot', header: 'Lot', cell: (row) => row.lot || '—' },
    {
      key: 'qty',
      header: 'In / out',
      align: 'right',
      cell: (row) => <strong className={`tabular-nums ${row.qty < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{row.qty > 0 ? '+' : ''}{formatCount(row.qty)}</strong>,
    },
  ];

  // Only products have sizes, and they also lie at stages.
  const size = ledger && [...ledger.balances, ...ledger.movements].some((row) => row.size) ? [SIZE] : [];
  const showValue = ledger?.balances.some(({ value }) => value !== undefined);
  return (
    <Modal isOpen onClose={onClose} size="xl" title={ledger?.name ?? 'Stock'} subtitle={ledger && `${ledger.code}, in ${ledger.unit}`} icon="fa-solid fa-boxes-stacked">
      {error && <Alert>{errorMessage(error)}</Alert>}
      {isPending && <Loader embedded />}
      {ledger && (
        <div className="space-y-4">
          <DataTable<Balance> title="In stock" data={ledger.balances.map((row, index) => ({ ...row, id: index }))} columns={[PLACE, ...size, ...BALANCES, ...(showValue ? [BALANCE_VALUE] : [])]} showSearch={false} defaultItemsPerPage={100} showItemsPerPageSelector={false} emptyTitle="Nothing in stock" />
          <DataTable<Movement> title="Movements" data={ledger.movements} columns={[...movements.slice(0, 3), ...size, ...movements.slice(3)]} showSearch={false} defaultItemsPerPage={LIMIT} showItemsPerPageSelector={false} emptyTitle="Nothing has moved yet" />
          {ledger.total > LIMIT && <Pagination page={page} limit={LIMIT} total={ledger.total} itemLabel="movements" onPageChange={setPage} />}
        </div>
      )}
    </Modal>
  );
}
