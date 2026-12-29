import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { usePermissions } from '@core/auth/permissions-context';
import { useProfile } from '@shared/hooks/useProfile';
import { hasPermissionSync } from '@shared/utils/permissions';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatDate, formatMoney } from '@shared/utils/formatters';
import Loader from '@shared/components/Loader';
import { Button, EmptyState, PageHeader, StatusBadge } from '@shared/components/ui';
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings';
import { ASSET_STATUS_META, hrmsAssetApi } from '../api/assetService';
import AssetFormModal from '../components/AssetFormModal';
import AssetLabelsModal from '../components/AssetLabelsModal';
import type { HrmsAsset } from '../types';

export default function AssetDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { organizationId } = useHRMSOrganization();
  const { data: profile } = useProfile();
  const { permissions } = usePermissions();
  const { data: portalSettings } = usePortalSettings();

  const isAdminOrOrg = profile?.role === 'administrator' || profile?.role === 'organization';
  const canManage = isAdminOrOrg || hasPermissionSync(profile, 'manage_hrms_assets', permissions);
  const canDelete = isAdminOrOrg || hasPermissionSync(profile, 'delete_hrms_assets', permissions);

  const [asset, setAsset] = useState<HrmsAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      setAsset(await hrmsAssetApi.getAsset(id, organizationId));
    } catch (err) {
      toast.error(errorMessage(err));
      setAsset(null);
    } finally {
      setLoading(false);
    }
  }, [id, organizationId]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <Loader embedded label="Loading asset..." />;
  if (!asset) {
    return (
      <EmptyState
        icon="fa-laptop"
        title="Asset not found"
        description="The record may have been removed or belongs to another organization."
        actionLabel="Back to Assets"
        onAction={() => navigate('/hrms/assets/list')}
      />
    );
  }

  const meta = ASSET_STATUS_META[asset.status] ?? { label: asset.status, tone: 'neutral' as const };
  const categories = portalSettings?.asset_config?.categories ?? [];
  const locations = portalSettings?.asset_config?.locations ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title={`${asset.asset_tag} · ${asset.name}`}
        subtitle={`${asset.category}${asset.location ? ` · ${asset.location}` : ''}`}
        icon="fa-solid fa-laptop"
        onBack={() => navigate('/hrms/assets/list')}
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <Button variant="secondary" size="sm" icon="fa-solid fa-barcode" onClick={() => setLabelsOpen(true)}>
                Barcode Sticker
              </Button>
            )}
            {canManage && (
              <Button size="sm" icon="fa-solid fa-pen" onClick={() => setEditOpen(true)}>
                Edit
              </Button>
            )}
            {canDelete && !asset.assigned_to_user_id && (
              <Button
                variant="secondary"
                size="sm"
                icon="fa-solid fa-box-archive"
                onClick={async () => {
                  try {
                    await hrmsAssetApi.retireAsset(asset.id, 'Retired from detail view', organizationId);
                    toast.success('Asset retired');
                    navigate('/hrms/assets/list');
                  } catch (err) { toast.error(errorMessage(err)); }
                }}
              >
                Retire
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-neutral-200 bg-white p-4 text-xs sm:grid-cols-4">
        <div><p className="text-neutral-500">Status</p><div className="mt-1"><StatusBadge tone={meta.tone} label={meta.label} /></div></div>
        <div><p className="text-neutral-500">Condition</p><p className="mt-1 font-semibold capitalize">{asset.condition}</p></div>
        <div><p className="text-neutral-500">Holder</p><p className="mt-1 font-semibold">{asset.assignee?.name || 'In stock'}</p></div>
        <div><p className="text-neutral-500">Serial / IMEI</p><p className="mt-1 font-mono font-semibold">{asset.serial_number || asset.imei || '--'}</p></div>
        <div><p className="text-neutral-500">Purchase Cost</p><p className="mt-1 font-semibold">{formatMoney(asset.purchase_cost)}</p></div>
        <div><p className="text-neutral-500">Current Book Value</p><p className="mt-1 font-semibold text-emerald-700">{formatMoney(asset.book_value ?? asset.purchase_cost)}</p></div>
        <div><p className="text-neutral-500">Purchase Date</p><p className="mt-1 font-semibold">{asset.purchase_date ? formatDate(asset.purchase_date) : '--'}</p></div>
        <div><p className="text-neutral-500">Warranty Expiry</p><p className="mt-1 font-semibold">{asset.warranty_expiry_date ? formatDate(asset.warranty_expiry_date) : '--'}</p></div>
      </div>

      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-bold text-neutral-900">Custody History ({asset.assignments?.length ?? 0})</h3>
        {!asset.assignments?.length ? (
          <p className="text-xs text-neutral-500">No assignments yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 text-xs">
            {asset.assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-semibold">{a.employee?.name || a.employee_id}</span>
                  <span className="text-neutral-500"> · Issued {formatDate(a.assigned_at)}{a.returned_at ? ` · Returned ${formatDate(a.returned_at)}` : ''}</span>
                  {a.damage_amount > 0 && <span className="ml-2 text-rose-700 font-semibold">Recovery {formatMoney(a.damage_amount)}</span>}
                </div>
                <StatusBadge tone={a.ack_status === 'acknowledged' ? 'teal' : a.ack_status === 'disputed' ? 'rose' : 'amber'} label={`Ack: ${a.ack_status}`} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-bold text-neutral-900">Activity Timeline ({asset.activities?.length ?? 0})</h3>
        {!asset.activities?.length ? (
          <p className="text-xs text-neutral-500">No activity recorded yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 text-xs">
            {asset.activities.map((act) => (
              <li key={act.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-semibold">{act.title}</span>
                  <span className="ml-1.5 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] uppercase text-neutral-600">{act.record_type}</span>
                  {act.notes && <p className="text-[11px] text-neutral-500">{act.notes}</p>}
                </div>
                <span className="text-[11px] text-neutral-500">{formatDate(act.created_at)}{act.creator?.name ? ` · ${act.creator.name}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editOpen && <AssetFormModal asset={asset} categories={categories} locations={locations} organizationId={organizationId} onSaved={() => void load()} onClose={() => setEditOpen(false)} />}
      {labelsOpen && <AssetLabelsModal assets={[asset]} onClose={() => setLabelsOpen(false)} />}
    </div>
  );
}
