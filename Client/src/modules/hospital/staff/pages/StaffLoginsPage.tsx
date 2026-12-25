import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FilterBar,
  PageHeader,
  Pagination,
} from '@shared/components/ui';
import type { DataTableColumn } from '@shared/components/ui/DataTable';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { EntrySearch } from '@shared/components/workbench';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { hospitalStaffApi, type HospitalStaffMember } from '@shared/api/hospitalStaffApi';
import { errorMessage } from '@shared/utils/formatters';
import StaffLoginForm from '@hospital/staff/components/StaffLoginForm';
import ResetPasswordForm from '@hospital/staff/components/ResetPasswordForm';

const PAGE_SIZE = 25;
const STAFF_KEY = ['hms-staff'] as const;

const COLUMNS: DataTableColumn<HospitalStaffMember>[] = [
  {
    key: 'name',
    header: 'Name',
    icon: 'fa-user',
    isTitle: true,
    cell: (member) => <span className="font-semibold text-neutral-900">{member.name}</span>,
  },
  { key: 'role', header: 'Role', inDl: true, cell: (member) => member.role_label },
  { key: 'email', header: 'Email (sign-in)', inDl: true, cell: (member) => member.email },
  { key: 'phone', header: 'Mobile', inDl: true, cell: (member) => member.phone || '—' },
  {
    key: 'status',
    header: 'Status',
    align: 'center',
    isBadge: true,
    cell: (member) => <StatusBadge status={member.status} />,
  },
];

export default function StaffLoginsPage() {
  const queryClient = useQueryClient();
  const entry = useEntrySearch<HospitalStaffMember>();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [toggling, setToggling] = useState<HospitalStaffMember | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const query = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      search: debouncedSearch || undefined,
      role: role === 'all' ? undefined : role,
      status: status === 'all' ? undefined : status,
    }),
    [page, debouncedSearch, role, status]
  );

  const rolesQuery = useQuery({
    queryKey: [...STAFF_KEY, 'roles'],
    queryFn: hospitalStaffApi.roles,
    staleTime: Infinity,
  });
  const listQuery = useQuery({
    queryKey: [...STAFF_KEY, 'list', query],
    queryFn: () => hospitalStaffApi.list(query),
    placeholderData: keepPreviousData,
  });
  const reload = () => queryClient.invalidateQueries({ queryKey: [...STAFF_KEY, 'list'] });

  const setActive = useMutation({
    mutationFn: (member: HospitalStaffMember) =>
      hospitalStaffApi.update(member.id, {
        status: member.status === 'active' ? 'inactive' : 'active',
      }),
    onSuccess: (member) => {
      toast.success(`${member.name} is now ${member.status}`);
      setToggling(null);
      void reload();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const loadError = listQuery.error ?? rolesQuery.error;
  useEffect(() => {
    if (loadError) toast.error(errorMessage(loadError));
  }, [loadError]);

  const roles = rolesQuery.data ?? [];
  const hasActiveFilters = Boolean(search) || role !== 'all' || status !== 'all';
  const resetFilters = () => {
    setSearch('');
    setRole('all');
    setStatus('all');
    setPage(1);
  };

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Staff Logins"
        subtitle="Who can sign in to the hospital, and what they can open"
        icon="fa-solid fa-id-badge"
        breadcrumbs={[{ label: 'Hospital', href: '/hospital/dashboard' }, { label: 'Staff Logins' }]}
      />

      <EntrySearch
        state={entry}
        newLabel="New login"
        entry={
          entry.kind === 'password' && entry.record ? (
            <ResetPasswordForm member={entry.record} onClose={entry.close} />
          ) : (
            <StaffLoginForm
              member={entry.record}
              roles={roles}
              onClose={entry.close}
              onSaved={() => {
                entry.close();
                void reload();
              }}
            />
          )
        }
      >
        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by name or email"
          statusValue={status}
          onStatusChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statusOptions={[
            { value: 'all', label: 'All statuses' },
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
          selectFilters={[
            {
              id: 'role',
              label: 'Role',
              value: role,
              onChange: (value) => {
                setRole(value);
                setPage(1);
              },
              allLabel: 'All roles',
              options: roles.map(({ key, label }) => ({ value: key, label })),
            },
          ]}
          hasActiveFilters={hasActiveFilters}
          onReset={resetFilters}
        />

        <DataTable<HospitalStaffMember>
          title="Logins"
          data={listQuery.data?.data ?? []}
          columns={COLUMNS}
          loading={listQuery.isPending}
          showSearch={false}
          showItemsPerPageSelector={false}
          defaultItemsPerPage={PAGE_SIZE}
          defaultDensity="compact"
          mobileFallback
          rowActionsHeader="Actions"
          rowActions={(member) => (
            <div className="flex items-center justify-end gap-1.5">
              <Button size="sm" variant="secondary" icon="fa-solid fa-pen" onClick={() => entry.open(member)}>
                Edit
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon="fa-solid fa-key"
                onClick={() => entry.open(member, 'password')}
              >
                Password
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setToggling(member)}>
                {member.status === 'active' ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          )}
          emptyState={
            <EmptyState
              icon="fa-id-badge"
              title={
                loadError
                  ? 'Could not load staff logins'
                  : hasActiveFilters
                    ? 'No logins match these filters'
                    : 'No staff logins yet'
              }
              description={
                loadError
                  ? errorMessage(loadError)
                  : 'Create a login for each doctor, nurse, receptionist and technician.'
              }
              actionLabel={hasActiveFilters ? 'Clear filters' : 'New login'}
              onAction={hasActiveFilters ? resetFilters : entry.openNew}
            />
          }
        />

        <Pagination
          page={page}
          total={listQuery.data?.total ?? 0}
          limit={PAGE_SIZE}
          loading={listQuery.isPending}
          onPageChange={setPage}
        />
      </EntrySearch>

      <ConfirmDialog
        isOpen={toggling !== null}
        title={`${toggling?.status === 'active' ? 'Deactivate' : 'Activate'} ${toggling?.name ?? ''}?`}
        message={
          toggling?.status === 'active'
            ? 'They are signed out everywhere and cannot sign in until you activate them again. A doctor stays bookable until you also deactivate their doctor profile.'
            : 'They will be able to sign in again with their existing password.'
        }
        confirmLabel={toggling?.status === 'active' ? 'Deactivate' : 'Activate'}
        variant={toggling?.status === 'active' ? 'warning' : 'primary'}
        loading={setActive.isPending}
        onConfirm={() => {
          if (toggling) setActive.mutate(toggling);
        }}
        onCancel={() => setToggling(null)}
      />
    </div>
  );
}
