import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  EmployeeCell,
  FilterBar,
  PageHeader,
  RowActions,
  StatusBadge,
} from '@shared/components/ui';
import { errorMessage, formatDate, formatMoney } from '@shared/utils/formatters';
import type { Form16RegisterRow } from '../api/form16Api';
import Form16EmployerModal from '../components/Form16EmployerModal';
import Form16FormModal from '../components/Form16FormModal';
import PayrollAccessGate from '../components/PayrollAccessGate';
import { certificateName, financialYearLabel, lastFinancialYear } from '../engine/form16';
import { form16DetailQuery, form16RegisterQuery, useForm16Mutations } from '../hooks/useForm16';
import { usePayrollAccess } from '../hooks/usePayrollAccess';

const STATUS = {
  not_prepared: { label: 'Not prepared', tone: 'neutral' },
  draft: { label: 'Draft', tone: 'amber' },
  issued: { label: 'Issued', tone: 'teal' },
} as const;

type Row = Form16RegisterRow & { id: string };

export default function PayrollForm16Page() {
  const { effectiveOrgId, loading, hasPayrollAccess, canProcessPayroll, isAdminApprover } = usePayrollAccess();
  const canPrepare = canProcessPayroll || isAdminApprover;
  const organizationId = effectiveOrgId ?? '';
  const queryClient = useQueryClient();

  const [year, setYear] = useState(lastFinancialYear);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState<Row | null>(null);
  const [withdrawing, setWithdrawing] = useState<Row | null>(null);
  const [editingEmployer, setEditingEmployer] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery(form16RegisterQuery(organizationId, year));
  const { withdraw } = useForm16Mutations(organizationId, year);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data ?? [])
      .filter(
        (row) =>
          (status === 'all' || row.status === status) &&
          [row.name, row.employee_code, row.department, row.pan_number].some((value) =>
            (value ?? '').toLowerCase().includes(term)
          )
      )
      .map((row): Row => ({ ...row, id: row.employee_id }));
  }, [data, search, status]);

  // The year now running, so drafts can start early, and the five before it.
  const newest = lastFinancialYear() + 1;
  const years = [0, 1, 2, 3, 4, 5].map((back) => ({
    value: String(newest - back),
    label: financialYearLabel(newest - back),
  }));

  const download = async (row: Row) => {
    setDownloading(row.id);
    try {
      const [{ certificate }, { downloadForm16 }] = await Promise.all([
        queryClient.fetchQuery(form16DetailQuery(organizationId, row.employee_id, year)),
        import('../utils/form16Pdf'),
      ]);
      if (certificate) await downloadForm16(certificate);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  const confirmWithdraw = () => {
    if (!withdrawing) return;
    withdraw.mutate(withdrawing.employee_id, {
      onSuccess: () => toast.success('Withdrawn. It is a draft again.'),
      onError: (err) => toast.error(errorMessage(err)),
      onSettled: () => setWithdrawing(null),
    });
  };

  return (
    <PayrollAccessGate loading={loading} hasPayrollAccess={hasPayrollAccess} effectiveOrgId={effectiveOrgId}>
      <PageHeader
        title={certificateName(year)}
        subtitle="Yearly salary and tax certificate. Employees see theirs in My Pay once you issue it."
        icon="fas fa-file-invoice"
        actions={
          canPrepare && (
            <Button variant="secondary" size="sm" icon="fa-solid fa-building" onClick={() => setEditingEmployer(true)}>
              Employer details
            </Button>
          )
        }
      />

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, code or PAN"
        extraFilters={
          <select
            aria-label="Financial year"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className="h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700"
          >
            {years.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        }
        statusValue={status}
        onStatusChange={setStatus}
        statusOptions={[
          { value: 'all', label: 'All statuses' },
          ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label })),
        ]}
      />

      {error ? (
        <Alert>{errorMessage(error)}</Alert>
      ) : (
        <DataTable
          title={`${certificateName(year)}, ${financialYearLabel(year)}`}
          data={rows}
          loading={isLoading}
          showSearch={false}
          emptyTitle={data?.length ? 'No one matches these filters' : 'No finalized payroll in this year'}
          emptyDescription={
            data?.length ? undefined : 'Employees show here once a monthly run of the year is approved.'
          }
          emptyIcon="fa-file-invoice"
          columns={[
            {
              key: 'name',
              header: 'Employee',
              render: (_, row) => (
                <EmployeeCell
                  name={row.name}
                  subtitle={[row.employee_code, row.department].filter(Boolean).join(' - ')}
                />
              ),
            },
            {
              key: 'pan_number',
              header: 'PAN',
              render: (_, row) => row.pan_number || <span className="text-warning-dark">Missing</span>,
            },
            { key: 'months', header: 'Months paid', align: 'center' },
            { key: 'gross', header: 'Gross pay', align: 'right', render: (_, row) => formatMoney(row.gross) },
            { key: 'tds', header: 'Tax deducted', align: 'right', phone: true, render: (_, row) => formatMoney(row.tds) },
            {
              key: 'status',
              header: 'Status',
              isBadge: true,
              render: (_, row) => <StatusBadge {...STATUS[row.status]} />,
            },
            { key: 'issued_at', header: 'Issued on', render: (_, row) => formatDate(row.issued_at) },
          ]}
          rowActions={(row) => (
            <RowActions label={row.name}>
              {row.status !== 'not_prepared' && (
                <Button
                  size="xs"
                  variant="secondary"
                  icon="fa-solid fa-download"
                  loading={downloading === row.id}
                  onClick={() => download(row)}
                >
                  PDF
                </Button>
              )}
              {canPrepare &&
                (row.status === 'issued' ? (
                  <Button size="xs" variant="secondary" icon="fa-solid fa-rotate-left" onClick={() => setWithdrawing(row)}>
                    Withdraw
                  </Button>
                ) : (
                  <Button size="xs" icon="fa-solid fa-pen" onClick={() => setEditing(row)}>
                    {row.status === 'draft' ? 'Edit' : 'Prepare'}
                  </Button>
                ))}
            </RowActions>
          )}
        />
      )}

      {editing && (
        <Form16FormModal
          organizationId={organizationId}
          employeeId={editing.employee_id}
          employeeName={editing.name}
          year={year}
          onClose={() => setEditing(null)}
        />
      )}
      {editingEmployer && (
        <Form16EmployerModal organizationId={organizationId} year={year} onClose={() => setEditingEmployer(false)} />
      )}
      <ConfirmDialog
        isOpen={Boolean(withdrawing)}
        title="Withdraw this certificate?"
        message={`${withdrawing?.name ?? ''} will no longer see it. You can correct it and issue it again.`}
        confirmLabel="Withdraw"
        variant="warning"
        loading={withdraw.isPending}
        onConfirm={confirmWithdraw}
        onCancel={() => setWithdrawing(null)}
      />
    </PayrollAccessGate>
  );
}
