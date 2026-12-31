/** Materials, stores, products, stages and workers: one page, told which by its route. */
import { useMemo, useState } from 'react';
import { Alert, Button, PageHeader } from '@shared/components/ui';
import { EntrySearch, SearchPane, StatusDotCell, type RecordColumn } from '@shared/components/workbench';
import { factoryApi } from '@shared/api/factoryApi';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount } from '@shared/utils/formatters';
import type { FactoryMaster, MasterKindKey } from '../factoryTypes';
import { allRows, useFactoryAccess, useFactorySetup, useKindFields, useListState, useMasters } from '../factoryQueries';
import ExcelButton from '../components/ExcelButton';
import FactoryMasterForm from '../components/FactoryMasterForm';
import MaterialImportDialog from '../components/MaterialImportDialog';
import ProductForm from '../components/ProductForm';

/** Names of the colours or stages of a product, as one line. */
const partNames = (row: FactoryMaster, key: 'colours' | 'route') =>
  ((row.data as unknown as Record<string, Array<{ name: string }> | undefined>)[key] ?? []).map(({ name }) => name).filter(Boolean).join(', ') || '—';

const CHIPS = [
  { key: 'yes', label: 'In use', dotClass: 'bg-emerald-500' },
  { key: 'no', label: 'Not in use', dotClass: 'bg-neutral-300' },
  { key: 'all', label: 'All' },
];

export default function FactoryMasterPage({ kind }: { kind: MasterKindKey }) {
  const { masters, employees } = useFactorySetup();
  const definition = masters[kind];
  const canSave = useFactoryAccess().may(definition.permission);
  const entry = useEntrySearch<FactoryMaster>();
  const [isImporting, setIsImporting] = useState(false);
  const list = useListState('yes');
  const query = { ...list.query, active: list.filter };
  const { data, isPending, error, refetch } = useMasters(kind, query, entry.mode === 'search');
  const fields = useKindFields(kind);

  const columns = useMemo(
    (): RecordColumn<FactoryMaster>[] => [
      { key: 'name', header: 'Name', cell: (row) => <strong>{row.name}</strong> },
      { key: 'code', header: 'Code' },
      ...(definition.hasStock
        ? [
            { key: 'unit', header: 'Unit' },
            { key: 'reorder_level', header: 'Reorder level', align: 'right' as const, cell: (row: FactoryMaster) => formatCount(row.reorder_level) },
          ]
        : []),
      ...(kind === 'style'
        ? [
            { key: 'colours', header: 'Colours', cell: (row: FactoryMaster) => partNames(row, 'colours') },
            { key: 'route', header: 'Stages', cell: (row: FactoryMaster) => partNames(row, 'route') },
          ]
        : []),
      ...fields.map(({ key, label, type }) => ({
        key: `data.${key}`,
        header: label,
        cell: (row: FactoryMaster) => (type === 'employee' ? employees.find(({ id }) => id === row.data[key])?.name : row.data[key]) ?? '—',
      })),
      { key: 'is_active', header: 'Status', cell: (row) => <StatusDotCell label={row.is_active ? 'In use' : 'Not in use'} tone={row.is_active ? 'success' : 'neutral'} /> },
    ],
    [definition, employees, fields, kind],
  );

  const exportRows = async () => {
    const rows = await allRows((paging) => factoryApi.masters(kind, { ...query, ...paging }));
    return rows.map((row) => ({
      Name: row.name,
      Code: row.code,
      ...(definition.hasStock && { Unit: row.unit ?? '', 'Reorder level': row.reorder_level }),
      ...(kind === 'style' && { Colours: partNames(row, 'colours'), Stages: partNames(row, 'route') }),
      ...Object.fromEntries(fields.filter(({ type }) => type !== 'employee').map(({ key, label }) => [label, String(row.data[key] ?? '')])),
    }));
  };

  const form = { record: entry.record, onClose: entry.close, onSaved: entry.close };
  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader
        title={definition.plural}
        icon={definition.icon}
        actions={kind === 'material' && canSave && <Button variant="secondary" size="sm" icon="fa-solid fa-file-arrow-up" onClick={() => setIsImporting(true)}>Load from Excel</Button>}
      />
      <EntrySearch
        state={entry}
        newLabel={`New ${definition.label.toLowerCase()}`}
        canCreate={canSave}
        entry={kind === 'style' ? <ProductForm {...form} /> : <FactoryMasterForm kind={kind} {...form} />}
      >
        {error && <Alert action={<Button variant="secondary" size="xs" onClick={() => void refetch()}>Try again</Button>}>{errorMessage(error)}</Alert>}
        <SearchPane<FactoryMaster>
          search={list.search}
          onSearchChange={list.setSearch}
          searchPlaceholder="Name or code"
          chips={CHIPS}
          chipValue={list.filter}
          onChipChange={list.setFilter}
          columns={columns}
          rows={data?.data ?? []}
          rowKey={(row) => row.id}
          onSelect={canSave ? (row) => entry.open(row) : undefined}
          emptyMessage={list.search ? 'Nothing matched your search.' : `No ${definition.plural.toLowerCase()} here yet.`}
          page={list.page}
          limit={list.limit}
          total={data?.total ?? 0}
          onPageChange={list.setPage}
          onLimitChange={list.setLimit}
          itemLabel={definition.plural.toLowerCase()}
          loading={isPending}
          toolbarExtra={<ExcelButton filename={definition.plural} rows={exportRows} disabled={!data?.total} />}
        />
      </EntrySearch>
      {isImporting && <MaterialImportDialog onClose={() => setIsImporting(false)} />}
    </div>
  );
}
