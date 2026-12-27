import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePermissions } from '@core/auth/permissions-context';
import { toast } from 'react-toastify';
import PageHeader from '@shared/components/ui/PageHeader';
import { PrintableScreen } from '@shared/print';
import {
  RecordWorkbench,
  type ExportFormat,
  type RecordSort,
  type ToolbarAction,
  type WorkbenchMode,
} from '@shared/components/workbench';
import { hospitalPatientApi } from '@shared/api/hospitalApi';
import { patientQueries } from '@hospital/shared/hooks/hospitalQueries';
import { useDebounce } from '@shared/hooks/useDebounce';
import { errorMessage } from '@shared/utils/errorMessage';
import type { HmsPatient } from '@hospital/types';
import { PatientEntry } from './entry/PatientEntry';
import { usePatientForm } from './entry/usePatientForm';
import { SearchPane } from '@shared/components/workbench';
import { chipFilter, PATIENT_CHIPS, PATIENT_COLUMNS } from './search/patientColumns';

/**
 * The patient register as a single workbench: search the list, pick a record,
 * edit it, save, come back — without leaving the page or losing the search.
 *
 * This is the pilot for the record-workbench pattern. The pieces it uses
 * (`RecordWorkbench`, `SearchPane`, the entry components) are all shared, so
 * the next entity is columns, chips and a form — not another page like this.
 */
const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;
const EXPORT_LIMIT = 1000;
/** UTF-8 byte-order mark, as an escape so it is visible in the source. */
const BOM = '﻿';

export default function PatientWorkbenchPage() {
  const navigate = useNavigate();
  const canManage = usePermissions().hasPermission('manage_hospital_patients');

  const [mode, setMode] = useState<WorkbenchMode>('search');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // --- search state -------------------------------------------------------
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput.trim(), SEARCH_DEBOUNCE_MS);
  const [chip, setChip] = useState<string>('active');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [sort, setSort] = useState<RecordSort | null>({ key: 'created_at', direction: 'desc' });

  const [counts, setCounts] = useState<Record<string, number | undefined>>({});

  // A new search or filter always restarts at page 1. Adjusting during render
  // keeps the fetch below from firing once for the stale page.
  const [applied, setApplied] = useState(`${debouncedSearch}|${chip}`);
  const signature = `${debouncedSearch}|${chip}`;
  if (applied !== signature) {
    setApplied(signature);
    setPage(1);
  }

  const query = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      sortBy: sort?.key,
      sortOrder: sort?.direction,
      ...chipFilter(chip),
    }),
    [page, limit, debouncedSearch, sort, chip]
  );

  const listQuery = patientQueries.useList(query);

  const rows = useMemo(() => listQuery.data?.data ?? [], [listQuery.data]);
  const total = listQuery.data?.total ?? 0;
  const listLoading = listQuery.isPending;

  // Kept so a failed load does not masquerade as an empty result set. The
  // toast fires once and fades; the table would otherwise sit there saying
  // nothing matched, which is a different thing from not being able to ask.
  const listError = listQuery.error ? errorMessage(listQuery.error) : null;

  useEffect(() => {
    if (listQuery.error) toast.error(errorMessage(listQuery.error));
  }, [listQuery.error]);

  /**
   * Chip counts come from three one-row probes rather than the list call,
   * because the list only ever knows the total for the filter it just ran —
   * and the point of the counts is to say what the *other* chips would give.
   */
  useEffect(() => {
    let cancelled = false;
    const search = debouncedSearch || undefined;

    Promise.all(
      PATIENT_CHIPS.map((item) =>
        hospitalPatientApi
          .list({ page: 1, limit: 1, search, ...chipFilter(item.key) })
          .then((result) => result.total ?? 0)
          .catch(() => undefined)
      )
    ).then((totals) => {
      if (cancelled) return;
      const next: Record<string, number | undefined> = {};
      PATIENT_CHIPS.forEach((item, index) => {
        next[item.key] = totals[index];
      });
      setCounts(next);
    });

    return () => {
      cancelled = true;
    };
  }, [debouncedSearch]);

  // --- entry state --------------------------------------------------------
  const form = usePatientForm(selectedId);

  const openRecord = useCallback(
    (patient: HmsPatient) => {
      if (!canManage) {
        navigate(`/hospital/patients/${patient.id}`);
        return;
      }
      setSelectedId(patient.id);
      setMode('entry');
    },
    [canManage, navigate]
  );

  const startNew = useCallback(() => {
    setSelectedId(null);
    setMode('entry');
  }, []);

  const handleSave = useCallback(async () => {
    try {
      const result = await form.save();
      if (!result) {
        toast.error('Please fix the highlighted fields');
        return;
      }
      if (result.contactError) {
        toast.error(`Patient saved, but contacts failed: ${result.contactError}`);
      } else {
        toast.success(
          form.isEdit ? 'Patient updated' : `Patient registered as ${result.patient.uhid}`
        );
      }
      setSelectedId(result.patient.id);
      void listQuery.refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }, [form, listQuery]);

  const handleDelete = useCallback(async () => {
    if (!selectedId) return;
    const name = form.record?.full_name ?? 'this patient';
    if (!window.confirm(`Deactivate ${name}? They stay in the register and can be restored.`)) {
      return;
    }
    try {
      await hospitalPatientApi.remove(selectedId);
      toast.success('Patient deactivated');
      setSelectedId(null);
      setMode('search');
      void listQuery.refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }, [selectedId, form.record, listQuery]);

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      if (format === 'print') {
        window.print();
        return;
      }
      try {
        // Export what the filter matches, not the page on screen.
        const result = await hospitalPatientApi.list({ ...query, page: 1, limit: EXPORT_LIMIT });
        const data = result.data ?? [];
        const headers = ['UHID', 'Name', 'Mobile', 'Gender', 'City', 'State', 'Active'];
        const lines = data.map((p) =>
          [p.uhid, p.full_name, p.mobile, p.gender, p.city, p.state, p.is_active ? 'Yes' : 'No']
            .map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`)
            .join(',')
        );
        const csv = [headers.join(','), ...lines].join('\r\n');
        // The leading BOM is what makes Excel read the file as UTF-8; without
        // it, any non-ASCII name in the register opens as mojibake. Written as
        // an escape rather than a literal so it is visible in the source.
        const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `patients-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        if (result.total > EXPORT_LIMIT) {
          toast.info(`Exported the first ${EXPORT_LIMIT} of ${result.total} patients.`);
        }
      } catch (err) {
        toast.error(errorMessage(err));
      }
    },
    [query]
  );

  const actions: ToolbarAction[] = useMemo(() => {
    if (!canManage) return [];
    if (mode !== 'entry') {
      return [
        {
          key: 'new',
          label: 'New patient',
          icon: 'fa-solid fa-plus',
          variant: 'primary',
          onClick: startNew,
        },
      ];
    }
    return [
      { key: 'new', label: 'New', icon: 'fa-solid fa-plus', onClick: startNew },
      {
        key: 'save',
        label: form.isEdit ? 'Save' : 'Register',
        icon: 'fa-solid fa-floppy-disk',
        variant: 'primary',
        loading: form.saving,
        disabled: form.loading,
        onClick: () => void handleSave(),
      },
      {
        key: 'history',
        label: 'Open full record',
        icon: 'fa-solid fa-arrow-up-right-from-square',
        overflow: true,
        disabled: !selectedId,
        onClick: () => selectedId && navigate(`/hospital/patients/${selectedId}`),
      },
      {
        key: 'delete',
        label: 'Deactivate',
        icon: 'fa-solid fa-trash',
        overflow: true,
        destructive: true,
        disabled: !selectedId,
        onClick: () => void handleDelete(),
      },
    ];
  }, [canManage, mode, form.isEdit, form.saving, form.loading, selectedId, startNew, handleSave, handleDelete, navigate]);

  const chips = useMemo(
    () => PATIENT_CHIPS.map((item) => ({ ...item, count: counts[item.key] })),
    [counts]
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="Patients"
        subtitle="Register, search and update the patient record"
        icon="fa-solid fa-hospital-user"
      />

      <RecordWorkbench
        mode={mode}
        onModeChange={setMode}
        modes={canManage ? ['entry', 'search'] : ['search']}
        recordState={form.loading ? 'readonly' : form.dirty ? 'modified' : form.isEdit ? 'saved' : 'new'}
        recordDetail={form.record?.uhid}
        actions={actions}
        entry={
          form.loadError ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
              {form.loadError}
            </p>
          ) : (
            <PatientEntry form={form} />
          )
        }
        search={
          <PrintableScreen document="hospital_list" title="Patients" className="flex min-h-0 flex-1 flex-col">
          <SearchPane
            search={searchInput}
            onSearchChange={setSearchInput}
            searchPlaceholder="Search by name, UHID or mobile"
            chips={chips}
            chipValue={chip}
            onChipChange={setChip}
            columns={PATIENT_COLUMNS}
            rows={rows}
            rowKey={(patient) => patient.id}
            selectedKey={selectedId}
            onSelect={(patient) => setSelectedId(patient.id)}
            onOpen={openRecord}
            sort={sort}
            onSortChange={setSort}
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={setLimit}
            itemLabel="patients"
            loading={listLoading}
            onExport={(format) => void handleExport(format)}
            emptyMessage={
              listError
                ? `Could not load patients — ${listError}`
                : 'No patient matched that search.'
            }
          />
          </PrintableScreen>
        }
      />
    </div>
  );
}
