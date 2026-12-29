import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { usePermissions } from '@core/auth/permissions-context';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { useProfile } from '@shared/hooks/useProfile';
import { hasPermissionSync } from '@shared/utils/permissions';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatDate, formatMoney } from '@shared/utils/formatters';
import {
  Button,
  Checkbox,
  DataTable,
  EmptyState,
  FilterBar,
  Form,
  FormField,
  FormGrid,
  Input,
  Modal,
  PageHeader,
  Pagination,
  ScrollableTabs,
  Select,
  StatusBadge,
  Textarea,
  type DataTableColumn,
} from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { usePortalSettings, useUpdatePortalSetting } from '@hrms/portal/hooks/usePortalSettings';
import { ASSET_STATUS_META, hrmsAssetApi } from '../api/assetService';
import AssetFormModal from '../components/AssetFormModal';
import AssetLabelsModal from '../components/AssetLabelsModal';
import AssignReturnModal, { type EmployeeOption } from '../components/AssignReturnModal';
import type {
  HrmsAsset,
  HrmsAssetActivity,
  HrmsAssetAssignment,
  HrmsAssetConfig,
  HrmsAssetDashboard,
} from '../types';

type TabKey = 'dashboard' | 'list' | 'assignments' | 'requests' | 'maintenance' | 'audits' | 'reports' | 'setup';

const DEFAULT_CONFIG: HrmsAssetConfig = {
  categories: [
    { name: 'Laptop', prefix: 'LAP', kind: 'hardware', useful_life_months: 36, salvage_percent: 10, requires_acknowledgement: true },
    { name: 'Mobile Phone', prefix: 'MOB', kind: 'hardware', useful_life_months: 24, salvage_percent: 5, requires_acknowledgement: true },
    { name: 'Monitor & Accessories', prefix: 'ACC', kind: 'accessory', useful_life_months: 36, salvage_percent: 5, requires_acknowledgement: false },
    { name: 'ID / Access Card', prefix: 'ID', kind: 'access_card', useful_life_months: 24, salvage_percent: 0, requires_acknowledgement: true },
  ],
  locations: ['Head Office', 'Remote / WFH', 'Branch Office'],
  kits: [{ name: 'New Joiner Standard Kit', items: ['Laptop', 'Monitor & Accessories', 'ID / Access Card'] }],
  aup_text: 'I confirm receipt of the company asset(s) listed in good working order and agree to use them for official work.',
  block_offboarding_on_unreturned: true,
};

function tabFromPath(pathname: string): TabKey {
  if (pathname.endsWith('/list')) return 'list';
  if (pathname.endsWith('/assignments')) return 'assignments';
  if (pathname.endsWith('/requests')) return 'requests';
  if (pathname.endsWith('/maintenance')) return 'maintenance';
  if (pathname.endsWith('/audits')) return 'audits';
  if (pathname.endsWith('/reports')) return 'reports';
  if (pathname.endsWith('/setup')) return 'setup';
  return 'dashboard';
}

function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) {
    toast.info('No rows to export');
    return;
  }
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AssetsHubPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { organizationId } = useHRMSOrganization();
  const { permissions } = usePermissions();
  const { data: portalSettings } = usePortalSettings();
  const updateSetting = useUpdatePortalSetting<'asset_config'>();

  const tab = tabFromPath(location.pathname);
  const isAdminOrOrg = profile?.role === 'administrator' || profile?.role === 'organization';
  const canManage = isAdminOrOrg || hasPermissionSync(profile, 'manage_hrms_assets', permissions);
  const canAssign = isAdminOrOrg || hasPermissionSync(profile, 'assign_hrms_assets', permissions);
  const canApproveReq = isAdminOrOrg || hasPermissionSync(profile, 'approve_hrms_asset_requests', permissions) || canManage;
  const canMaint = isAdminOrOrg || hasPermissionSync(profile, 'manage_hrms_asset_maintenance', permissions) || canManage;
  const canAudit = isAdminOrOrg || hasPermissionSync(profile, 'manage_hrms_asset_audits', permissions) || canManage;
  const canRecovery = isAdminOrOrg || hasPermissionSync(profile, 'manage_hrms_asset_recovery', permissions) || canManage;
  const canSetup = isAdminOrOrg || hasPermissionSync(profile, 'configure_hrms_assets', permissions);

  const config = useMemo<HrmsAssetConfig>(() => ({ ...DEFAULT_CONFIG, ...(portalSettings?.asset_config ?? {}) }), [portalSettings?.asset_config]);

  const [dashboard, setDashboard] = useState<HrmsAssetDashboard | null>(null);
  const [assets, setAssets] = useState<HrmsAsset[]>([]);
  const [assetsTotal, setAssetsTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [assignments, setAssignments] = useState<HrmsAssetAssignment[]>([]);
  const [requests, setRequests] = useState<HrmsAssetActivity[]>([]);
  const [maintenance, setMaintenance] = useState<HrmsAssetActivity[]>([]);
  const [audits, setAudits] = useState<HrmsAssetActivity[]>([]);
  const [reportType, setReportType] = useState('all');
  const [reportRows, setReportRows] = useState<Array<Record<string, unknown>>>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(false);

  const [editAsset, setEditAsset] = useState<HrmsAsset | null | 'new'>(null);
  const [actionModal, setActionModal] = useState<{ mode: 'assign' | 'return'; asset: HrmsAsset } | null>(null);
  const [labelAssets, setLabelAssets] = useState<HrmsAsset[] | null>(null);
  const [fulfillReq, setFulfillReq] = useState<HrmsAssetActivity | null>(null);
  const [fulfillAssetId, setFulfillAssetId] = useState('');
  const [maintAssetId, setMaintAssetId] = useState<string | null>(null);
  const [maintTitle, setMaintTitle] = useState('');
  const [maintVendor, setMaintVendor] = useState('');
  const [maintCost, setMaintCost] = useState('');
  const [auditTitle, setAuditTitle] = useState('');
  const [auditOpen, setAuditOpen] = useState(false);
  const [configDraft, setConfigDraft] = useState<HrmsAssetConfig>(config);

  useEffect(() => { setConfigDraft(config); }, [config]);

  useEffect(() => {
    const loadEmployees = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/users?limit=200`, { headers: getAuthHeaders() });
        const json = (await res.json()) as { data?: Array<{ id: string; name?: string; department?: string | null }> };
        if (Array.isArray(json.data)) {
          setEmployees(json.data.map((u) => ({ id: u.id, name: u.name || u.id, department: u.department })));
        }
      } catch {
        // Non-blocking fallback
      }
    };
    void loadEmployees();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'dashboard') {
        setDashboard(await hrmsAssetApi.dashboard(organizationId));
      } else if (tab === 'list') {
        const res = await hrmsAssetApi.listAssets({
          organizationId,
          page,
          limit: 20,
          search: search.trim() || undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
        });
        setAssets(res.data ?? []);
        setAssetsTotal(res.total ?? 0);
      } else if (tab === 'assignments') {
        const res = await hrmsAssetApi.listAssignments({ organizationId, limit: 100 });
        setAssignments(res.data ?? []);
      } else if (tab === 'requests') {
        const [reqRes, availRes] = await Promise.all([
          hrmsAssetApi.listRequests({ organizationId, limit: 100 }),
          hrmsAssetApi.listAssets({ organizationId, status: 'available', limit: 100 }),
        ]);
        setRequests(reqRes.data ?? []);
        setAssets(availRes.data ?? []);
      } else if (tab === 'maintenance') {
        const [mRes, aRes] = await Promise.all([
          hrmsAssetApi.listMaintenance({ organizationId, limit: 100 }),
          hrmsAssetApi.listAssets({ organizationId, limit: 100 }),
        ]);
        setMaintenance(mRes.data ?? []);
        setAssets(aRes.data ?? []);
      } else if (tab === 'audits') {
        const res = await hrmsAssetApi.listAudits({ organizationId, limit: 50 });
        setAudits(res.data ?? []);
      } else if (tab === 'reports') {
        setReportRows(await hrmsAssetApi.report(reportType, organizationId));
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab, organizationId, page, search, statusFilter, categoryFilter, reportType]);

  useEffect(() => { void loadData(); }, [loadData]);

  const setTabRoute = (next: TabKey) => {
    navigate(next === 'dashboard' ? '/hrms/assets' : `/hrms/assets/${next}`);
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'list', label: 'All Assets' },
    { key: 'assignments', label: 'Assignments' },
    { key: 'requests', label: 'Requests' },
    { key: 'maintenance', label: 'Maintenance' },
    { key: 'audits', label: 'Audits' },
    { key: 'reports', label: 'Reports' },
    { key: 'setup', label: 'Setup' },
  ];

  const assetColumns: DataTableColumn<HrmsAsset>[] = [
    {
      key: 'asset_tag',
      header: 'Tag',
      cell: (a) => <span className="font-mono text-xs font-bold text-primary">{a.asset_tag}</span>,
    },
    {
      key: 'name',
      header: 'Asset',
      cell: (a) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-neutral-900">{a.name}</p>
          <p className="truncate text-[11px] text-neutral-500">{[a.brand, a.model, a.serial_number].filter(Boolean).join(' · ') || a.category}</p>
        </div>
      ),
    },
    { key: 'category', header: 'Category', cell: (a) => a.category },
    {
      key: 'status',
      header: 'Status',
      cell: (a) => {
        const m = ASSET_STATUS_META[a.status] ?? { label: a.status, tone: 'neutral' as const };
        return <StatusBadge tone={m.tone} label={m.label} />;
      },
    },
    {
      key: 'assignee',
      header: 'Holder',
      cell: (a) => a.assignee?.name || <span className="text-neutral-400">In stock</span>,
    },
    {
      key: 'book_value',
      header: 'Book Value',
      align: 'right',
      cell: (a) => <span className="font-semibold tabular-nums">{formatMoney(a.book_value ?? a.purchase_cost)}</span>,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Assets Management"
        subtitle="Track company devices, custody, acknowledgements, repairs, audits & depreciation"
        icon="fa-solid fa-laptop"
        actions={
          <div className="flex flex-wrap gap-2">
            {tab === 'list' && assets.length > 0 && canManage && (
              <Button variant="secondary" size="sm" icon="fa-solid fa-barcode" onClick={() => setLabelAssets(assets)}>
                Print Page Stickers
              </Button>
            )}
            {canManage && (
              <Button size="sm" icon="fa-solid fa-plus" onClick={() => setEditAsset('new')}>
                Add Asset
              </Button>
            )}
          </div>
        }
      />

      <ScrollableTabs tabs={tabs} activeTab={tab} onChange={setTabRoute} sticky={false} />

      {tab === 'dashboard' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Total Assets', value: dashboard?.total_assets ?? 0, tone: 'bg-primary/10 text-primary', icon: 'fa-laptop' },
              { label: 'Available', value: dashboard?.available ?? 0, tone: 'bg-emerald-50 text-emerald-700', icon: 'fa-circle-check' },
              { label: 'Assigned', value: dashboard?.assigned ?? 0, tone: 'bg-sky-50 text-sky-700', icon: 'fa-user-check' },
              { label: 'Pending Ack', value: dashboard?.pending_acknowledgement ?? 0, tone: 'bg-amber-50 text-amber-700', icon: 'fa-signature' },
              { label: 'In Repair', value: dashboard?.in_maintenance ?? 0, tone: 'bg-purple-50 text-purple-700', icon: 'fa-screwdriver-wrench' },
              { label: 'Warranty ≤30d', value: dashboard?.warranty_expiring_30d ?? 0, tone: 'bg-rose-50 text-rose-700', icon: 'fa-shield-halved' },
              { label: 'Open Requests', value: dashboard?.open_requests ?? 0, tone: 'bg-amber-50 text-amber-700', icon: 'fa-inbox' },
              { label: 'Lost / Retired', value: dashboard?.lost_or_retired ?? 0, tone: 'bg-neutral-100 text-neutral-700', icon: 'fa-box-archive' },
              { label: 'Purchase Value', value: formatMoney(dashboard?.total_purchase_cost ?? 0), tone: 'bg-sky-50 text-sky-700', icon: 'fa-indian-rupee-sign' },
              { label: 'Book Value', value: formatMoney(dashboard?.total_book_value ?? 0), tone: 'bg-emerald-50 text-emerald-700', icon: 'fa-chart-line' },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-neutral-200 bg-white p-3.5 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-neutral-500">{card.label}</span>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${card.tone}`}>
                    <i className={`fa-solid ${card.icon} text-xs`} aria-hidden />
                  </span>
                </div>
                <p className="mt-2 text-lg font-bold text-neutral-900 tabular-nums">{card.value}</p>
              </div>
            ))}
          </div>
          {dashboard && Object.keys(dashboard.by_category).length > 0 && (
            <div className="rounded-xl border border-neutral-200 bg-white p-4">
              <h3 className="mb-3 text-sm font-bold text-neutral-900">By Category</h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(dashboard.by_category).map(([cat, cnt]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => { setCategoryFilter(cat); setTabRoute('list'); }}
                    className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-primary/10 cursor-pointer"
                  >
                    {cat}: <span className="text-primary">{cnt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'list' && (
        <div className="space-y-3">
          <FilterBar
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1); }}
            searchPlaceholder="Search tag, name, serial, brand..."
            statusValue={statusFilter}
            onStatusChange={(v) => { setStatusFilter(v); setPage(1); }}
            statusOptions={[
              { value: 'all', label: 'All Statuses' },
              ...Object.entries(ASSET_STATUS_META).map(([value, m]) => ({ value, label: m.label })),
            ]}
            selectFilters={[
              {
                id: 'category',
                label: 'Category',
                value: categoryFilter,
                onChange: (v) => { setCategoryFilter(v); setPage(1); },
                allLabel: 'All Categories',
                options: config.categories.map((c) => ({ value: c.name, label: c.name })),
              },
            ]}
            hasActiveFilters={Boolean(search || statusFilter !== 'all' || categoryFilter !== 'all')}
            onReset={() => { setSearch(''); setStatusFilter('all'); setCategoryFilter('all'); setPage(1); }}
          />
          <DataTable<HrmsAsset>
            title={`Assets (${assetsTotal})`}
            data={assets}
            columns={assetColumns}
            loading={loading}
            showSearch={false}
            showItemsPerPageSelector={false}
            onRowClick={(a) => navigate(`/hrms/assets/${a.id}`)}
            rowActions={(a) => (
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {canAssign && (a.status === 'available' || a.status === 'reserved') && (
                  <Button size="xs" onClick={() => setActionModal({ mode: 'assign', asset: a })}>Assign</Button>
                )}
                {canAssign && (a.status === 'assigned' || a.status === 'pending_acknowledgement') && (
                  <Button size="xs" variant="secondary" onClick={() => setActionModal({ mode: 'return', asset: a })}>Return</Button>
                )}
                {canManage && (
                  <Button size="xs" variant="ghost" iconOnly icon="fa-solid fa-pen" aria-label="Edit" onClick={() => setEditAsset(a)} />
                )}
                {canManage && (
                  <Button size="xs" variant="ghost" iconOnly icon="fa-solid fa-barcode" aria-label="Sticker" onClick={() => setLabelAssets([a])} />
                )}
              </div>
            )}
            emptyState={<EmptyState icon="fa-laptop" title="No assets found" description="Add your first asset or clear filters." />}
          />
          <Pagination page={page} total={assetsTotal} limit={20} loading={loading} onPageChange={setPage} />
        </div>
      )}

      {tab === 'assignments' && (
        <DataTable<HrmsAssetAssignment>
          title="Assignments & Returns"
          data={assignments}
          loading={loading}
          showSearch={false}
          columns={[
            { key: 'asset', header: 'Asset', cell: (r) => <span className="font-semibold">{r.asset?.asset_tag} · {r.asset?.name}</span> },
            { key: 'employee', header: 'Employee', cell: (r) => r.employee?.name || '--' },
            { key: 'assigned_at', header: 'Issued', cell: (r) => formatDate(r.assigned_at) },
            { key: 'ack_status', header: 'Ack', cell: (r) => <StatusBadge tone={r.ack_status === 'acknowledged' ? 'teal' : r.ack_status === 'disputed' ? 'rose' : 'amber'} label={r.ack_status} /> },
            { key: 'returned_at', header: 'Returned', cell: (r) => (r.returned_at ? formatDate(r.returned_at) : '--') },
            { key: 'damage_amount', header: 'Recovery', align: 'right', cell: (r) => (r.damage_amount > 0 ? `${formatMoney(r.damage_amount)} (${r.recovery_status})` : '--') },
            { key: 'status', header: 'Status', cell: (r) => <StatusBadge tone={r.status === 'active' ? 'blue' : r.status === 'lost' ? 'rose' : 'neutral'} label={r.status} /> },
          ]}
          rowActions={(r) =>
            canRecovery && r.damage_amount > 0 && r.recovery_status === 'pending' ? (
              <Button
                size="xs"
                variant="secondary"
                onClick={async () => {
                  try {
                    await hrmsAssetApi.updateRecovery(r.id, { recovery_status: 'recovered_payroll' }, organizationId);
                    toast.success('Marked recovered via payroll');
                    void loadData();
                  } catch (err) { toast.error(errorMessage(err)); }
                }}
              >
                Mark Recovered
              </Button>
            ) : null
          }
          emptyState={<EmptyState icon="fa-right-left" title="No assignment history yet" description="Assign an asset to start tracking custody." />}
        />
      )}

      {tab === 'requests' && (
        <DataTable<HrmsAssetActivity>
          title="Employee Asset Requests"
          data={requests}
          loading={loading}
          showSearch={false}
          columns={[
            { key: 'employee', header: 'Employee', cell: (r) => r.employee?.name || '--' },
            { key: 'title', header: 'Request', cell: (r) => <span className="font-semibold">{r.title}</span> },
            { key: 'priority', header: 'Priority', cell: (r) => r.priority || 'medium' },
            { key: 'status', header: 'Status', cell: (r) => <StatusBadge tone={r.status === 'fulfilled' ? 'teal' : r.status === 'rejected' ? 'rose' : 'amber'} label={r.status.replace(/_/g, ' ')} /> },
            { key: 'created_at', header: 'Requested', cell: (r) => formatDate(r.created_at) },
          ]}
          rowActions={(r) => (
            <div className="flex gap-1">
              {canApproveReq && r.status === 'pending_asset_team' && (
                <>
                  <Button size="xs" onClick={async () => { await hrmsAssetApi.approveRequest(r.id, undefined, organizationId); toast.success('Approved'); void loadData(); }}>Approve</Button>
                  <Button size="xs" variant="secondary" onClick={async () => { await hrmsAssetApi.rejectRequest(r.id, 'Rejected by admin', organizationId); toast.info('Rejected'); void loadData(); }}>Reject</Button>
                </>
              )}
              {canAssign && r.status === 'approved' && (
                <Button size="xs" onClick={() => { setFulfillReq(r); setFulfillAssetId(assets[0]?.id ?? ''); }}>Fulfill</Button>
              )}
            </div>
          )}
          emptyState={<EmptyState icon="fa-inbox" title="No asset requests" description="Requests submitted from My Assets appear here." />}
        />
      )}

      {tab === 'maintenance' && (
        <div className="space-y-3">
          {canMaint && (
            <div className="flex justify-end">
              <Button size="sm" icon="fa-solid fa-plus" onClick={() => setMaintAssetId(assets[0]?.id ?? '')}>Log Repair / Maintenance</Button>
            </div>
          )}
          <DataTable<HrmsAssetActivity>
            title="Maintenance & Repairs"
            data={maintenance}
            loading={loading}
            showSearch={false}
            columns={[
              { key: 'asset', header: 'Asset', cell: (r) => `${r.asset?.asset_tag ?? ''} ${r.asset?.name ?? ''}` },
              { key: 'title', header: 'Issue', cell: (r) => <span className="font-semibold">{r.title}</span> },
              { key: 'amount', header: 'Cost', align: 'right', cell: (r) => formatMoney(r.amount) },
              { key: 'status', header: 'Status', cell: (r) => <StatusBadge tone={r.status === 'completed' ? 'teal' : 'purple'} label={r.status} /> },
              { key: 'occurred_on', header: 'Date', cell: (r) => formatDate(r.occurred_on) },
            ]}
            rowActions={(r) =>
              canMaint && (r.status === 'open' || r.status === 'in_progress') ? (
                <Button size="xs" onClick={async () => { await hrmsAssetApi.updateMaintenance(r.id, { status: 'completed' }, organizationId); toast.success('Marked completed'); void loadData(); }}>
                  Complete
                </Button>
              ) : null
            }
            emptyState={<EmptyState icon="fa-screwdriver-wrench" title="No maintenance logs" description="Log repairs or preventive servicing here." />}
          />
        </div>
      )}

      {tab === 'audits' && (
        <div className="space-y-3">
          {canAudit && (
            <div className="flex justify-end">
              <Button size="sm" icon="fa-solid fa-clipboard-check" onClick={() => setAuditOpen(true)}>Start New Audit</Button>
            </div>
          )}
          <DataTable<HrmsAssetActivity>
            title="Physical Audits"
            data={audits}
            loading={loading}
            showSearch={false}
            columns={[
              { key: 'title', header: 'Audit Name', cell: (r) => <span className="font-semibold">{r.title}</span> },
              { key: 'items', header: 'Assets', cell: (r) => (Array.isArray(r.details?.['items']) ? r.details['items'].length : 0) },
              { key: 'status', header: 'Status', cell: (r) => <StatusBadge tone={r.status === 'completed' ? 'teal' : 'amber'} label={r.status} /> },
              { key: 'created_at', header: 'Started', cell: (r) => formatDate(r.created_at) },
            ]}
            rowActions={(r) =>
              canAudit && r.status === 'open' ? (
                <Button size="xs" onClick={async () => { await hrmsAssetApi.updateAudit(r.id, { status: 'completed' }, organizationId); toast.success('Audit closed'); void loadData(); }}>
                  Close Audit
                </Button>
              ) : null
            }
            emptyState={<EmptyState icon="fa-clipboard-check" title="No audits yet" description="Start a physical verification cycle to reconcile inventory." />}
          />
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white p-3">
            <Select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              options={[
                { value: 'all', label: 'All Assets & Book Value' },
                { value: 'by-category', label: 'Summary by Category' },
                { value: 'warranty-expiring', label: 'Warranty Expiring (60 days)' },
                { value: 'recovery', label: 'Damage & Recovery Charges' },
              ]}
              className="w-64"
            />
            <Button size="sm" variant="secondary" icon="fa-solid fa-download" onClick={() => downloadCsv(`hrms-assets-${reportType}.csv`, reportRows)}>
              Export CSV
            </Button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-[11px] uppercase text-neutral-500">
                <tr>
                  {(reportRows[0] ? Object.keys(reportRows[0]).filter((k) => !['organization_id', 'custom_fields'].includes(k)).slice(0, 8) : ['Info']).map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">{h.replace(/_/g, ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {reportRows.length === 0 ? (
                  <tr><td className="px-3 py-6 text-center text-neutral-400">No records found for this report.</td></tr>
                ) : reportRows.map((row, idx) => (
                  <tr key={idx}>
                    {Object.keys(reportRows[0]).filter((k) => !['organization_id', 'custom_fields'].includes(k)).slice(0, 8).map((k) => (
                      <td key={k} className="px-3 py-2 text-neutral-700">
                        {typeof row[k] === 'object' && row[k] !== null ? String((row[k] as { name?: string }).name ?? '--') : String(row[k] ?? '--')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'setup' && (
        <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">Categories, Locations & Policy</h3>
              <p className="text-xs text-neutral-500">Stored in reusable portal_settings (zero extra DB tables).</p>
            </div>
            {canSetup && (
              <Button size="sm" loading={updateSetting.isPending} onClick={() => updateSetting.mutate({ key: 'asset_config', value: configDraft })}>
                Save Settings
              </Button>
            )}
          </div>
          <FormGrid columns={1}>
            <FormField label="Locations (comma separated)">
              <Input
                value={configDraft.locations.join(', ')}
                disabled={!canSetup}
                onChange={(e) => setConfigDraft((p) => ({ ...p, locations: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }))}
              />
            </FormField>
            <FormField label="Asset Categories (one per line: Name|Prefix|UsefulMonths|Salvage%)">
              <Textarea
                rows={5}
                disabled={!canSetup}
                value={configDraft.categories.map((c) => `${c.name}|${c.prefix}|${c.useful_life_months}|${c.salvage_percent}`).join('\n')}
                onChange={(e) => {
                  const parsed = e.target.value.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
                    const [name, prefix, life, salvage] = line.split('|');
                    return {
                      name: (name || 'Other').trim(),
                      prefix: (prefix || 'GEN').trim().toUpperCase(),
                      kind: 'hardware' as const,
                      useful_life_months: Number(life) || 36,
                      salvage_percent: Number(salvage) || 0,
                      requires_acknowledgement: true,
                    };
                  });
                  setConfigDraft((p) => ({ ...p, categories: parsed }));
                }}
              />
            </FormField>
            <FormField label="Employee Acknowledgement Policy (AUP)">
              <Textarea
                rows={3}
                disabled={!canSetup}
                value={configDraft.aup_text}
                onChange={(e) => setConfigDraft((p) => ({ ...p, aup_text: e.target.value }))}
              />
            </FormField>
            <Checkbox
              checked={configDraft.block_offboarding_on_unreturned}
              disabled={!canSetup}
              onChange={(e) => setConfigDraft((p) => ({ ...p, block_offboarding_on_unreturned: e.target.checked }))}
              label="Block offboarding completion when assigned assets are unreturned"
            />
          </FormGrid>
        </div>
      )}

      {editAsset && (
        <AssetFormModal
          asset={editAsset === 'new' ? null : editAsset}
          categories={config.categories}
          locations={config.locations}
          organizationId={organizationId}
          onSaved={() => void loadData()}
          onClose={() => setEditAsset(null)}
        />
      )}
      {actionModal && (
        <AssignReturnModal
          mode={actionModal.mode}
          asset={actionModal.asset}
          employees={employees}
          organizationId={organizationId}
          onDone={() => void loadData()}
          onClose={() => setActionModal(null)}
        />
      )}
      {labelAssets && <AssetLabelsModal assets={labelAssets} onClose={() => setLabelAssets(null)} />}

      {fulfillReq && (
        <Modal isOpen onClose={() => setFulfillReq(null)} title="Fulfill Asset Request" footer={
          <FormActions
            formId="fulfill-req-form"
            submitLabel="Assign & Fulfill"
            onCancel={() => setFulfillReq(null)}
            disabled={!fulfillAssetId}
          />
        }>
          <Form id="fulfill-req-form" onSubmit={async (e) => {
            e.preventDefault();
            try {
              await hrmsAssetApi.fulfillRequest(fulfillReq.id, fulfillAssetId, undefined, organizationId);
              toast.success('Request fulfilled');
              setFulfillReq(null);
              void loadData();
            } catch (err) { toast.error(errorMessage(err)); }
          }}>
            <FormField label="Select available asset">
              <Select
                value={fulfillAssetId}
                onChange={(e) => setFulfillAssetId(e.target.value)}
                options={assets.map((a) => ({ value: a.id, label: `${a.asset_tag} · ${a.name}` }))}
              />
            </FormField>
          </Form>
        </Modal>
      )}

      {maintAssetId !== null && (
        <Modal isOpen onClose={() => setMaintAssetId(null)} title="Log Repair / Maintenance" footer={
          <FormActions formId="maint-form" submitLabel="Save Log" onCancel={() => setMaintAssetId(null)} />
        }>
          <Form id="maint-form" onSubmit={async (e) => {
            e.preventDefault();
            try {
              await hrmsAssetApi.createMaintenance(maintAssetId, { title: maintTitle, vendor_name: maintVendor, amount: Number(maintCost) || 0 }, organizationId);
              toast.success('Maintenance logged');
              setMaintAssetId(null); setMaintTitle(''); setMaintVendor(''); setMaintCost('');
              void loadData();
            } catch (err) { toast.error(errorMessage(err)); }
          }}>
            <FormGrid columns={1}>
              <FormField label="Asset" required>
                <Select value={maintAssetId} onChange={(e) => setMaintAssetId(e.target.value)} options={assets.map((a) => ({ value: a.id, label: `${a.asset_tag} · ${a.name}` }))} />
              </FormField>
              <FormField label="Issue Summary" required><Input value={maintTitle} onChange={(e) => setMaintTitle(e.target.value)} /></FormField>
              <FormField label="Vendor"><Input value={maintVendor} onChange={(e) => setMaintVendor(e.target.value)} /></FormField>
              <FormField label="Estimated Cost (₹)"><Input type="number" min={0} value={maintCost} onChange={(e) => setMaintCost(e.target.value)} /></FormField>
            </FormGrid>
          </Form>
        </Modal>
      )}

      {auditOpen && (
        <Modal isOpen onClose={() => setAuditOpen(false)} title="Start Physical Audit" footer={
          <FormActions formId="audit-form" submitLabel="Create Audit" onCancel={() => setAuditOpen(false)} />
        }>
          <Form id="audit-form" onSubmit={async (e) => {
            e.preventDefault();
            try {
              await hrmsAssetApi.createAudit({ title: auditTitle || `Audit ${new Date().toISOString().slice(0, 10)}` }, organizationId);
              toast.success('Audit started');
              setAuditOpen(false); setAuditTitle('');
              void loadData();
            } catch (err) { toast.error(errorMessage(err)); }
          }}>
            <FormField label="Audit Title" required>
              <Input value={auditTitle} onChange={(e) => setAuditTitle(e.target.value)} placeholder="e.g. Q4 Laptop Verification" />
            </FormField>
          </Form>
        </Modal>
      )}
    </div>
  );
}
