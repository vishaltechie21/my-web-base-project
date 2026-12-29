import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatDate } from '@shared/utils/formatters';
import { Button, EmptyState, Form, FormField, Input, Modal, PageHeader, Select, StatusBadge, Textarea } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { hrmsAssetApi } from '@hrms/assets/api/assetService';
import type { HrmsAssetActivity, HrmsAssetAssignment } from '@hrms/assets/types';

export default function MyAssets() {
  const [assignments, setAssignments] = useState<HrmsAssetAssignment[]>([]);
  const [requests, setRequests] = useState<HrmsAssetActivity[]>([]);
  const [aupText, setAupText] = useState('');
  const [loading, setLoading] = useState(true);
  const [reqOpen, setReqOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqType, setReqType] = useState('new');
  const [reqNotes, setReqNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [myRes, reqRes] = await Promise.all([hrmsAssetApi.getMyAssets(), hrmsAssetApi.getMyRequests()]);
      setAssignments(myRes.assignments ?? []);
      setAupText(myRes.aup_text ?? '');
      setRequests(reqRes ?? []);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const acknowledge = async (id: string, disputed = false) => {
    try {
      await hrmsAssetApi.acknowledge(id, { disputed });
      toast.success(disputed ? 'Issue reported to asset team' : 'Asset acknowledged');
      void load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const submitRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!reqTitle.trim()) return;
    setSaving(true);
    try {
      await hrmsAssetApi.createMyRequest({ title: reqTitle.trim(), request_type: reqType, notes: reqNotes.trim() });
      toast.success('Asset request submitted');
      setReqOpen(false); setReqTitle(''); setReqNotes('');
      void load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Assets"
        subtitle="View assigned devices, acknowledge receipt, or request an asset or repair"
        icon="fa-solid fa-laptop"
        actions={<Button size="sm" icon="fa-solid fa-plus" onClick={() => setReqOpen(true)}>Request Asset</Button>}
      />

      {aupText && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
          <p className="font-bold">Asset Policy</p>
          <p className="mt-0.5">{aupText}</p>
        </div>
      )}

      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-bold text-neutral-900">Assigned to Me ({assignments.length})</h3>
        {loading ? (
          <p className="text-xs text-neutral-500">Loading...</p>
        ) : assignments.length === 0 ? (
          <EmptyState compact icon="fa-laptop" title="No assets assigned" description="Devices issued to you will appear here." />
        ) : (
          <ul className="divide-y divide-neutral-100 text-xs">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-bold text-neutral-900">
                    {a.asset?.asset_tag} · {a.asset?.name}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {[a.asset?.category, a.asset?.serial_number && `S/N ${a.asset.serial_number}`, `Issued ${formatDate(a.assigned_at)}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={a.ack_status === 'acknowledged' ? 'teal' : a.ack_status === 'disputed' ? 'rose' : 'amber'} label={a.ack_status} />
                  {a.status === 'active' && a.ack_status === 'pending' && (
                    <>
                      <Button size="xs" onClick={() => void acknowledge(a.id, false)}>Acknowledge</Button>
                      <Button size="xs" variant="secondary" onClick={() => void acknowledge(a.id, true)}>Report Issue</Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-bold text-neutral-900">My Requests ({requests.length})</h3>
        {requests.length === 0 ? (
          <p className="text-xs text-neutral-500">No requests submitted yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 text-xs">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-neutral-900">{r.title}</p>
                  <p className="text-[11px] text-neutral-500">{formatDate(r.created_at)}{r.notes ? ` · ${r.notes}` : ''}</p>
                </div>
                <StatusBadge tone={r.status === 'fulfilled' ? 'teal' : r.status === 'rejected' ? 'rose' : 'amber'} label={r.status.replace(/_/g, ' ')} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {reqOpen && (
        <Modal isOpen onClose={() => setReqOpen(false)} title="Request Asset / Repair" footer={
          <FormActions formId="my-asset-req-form" submitLabel="Submit Request" onCancel={() => setReqOpen(false)} saving={saving} />
        }>
          <Form id="my-asset-req-form" onSubmit={submitRequest}>
            <div className="space-y-3">
              <FormField label="Request Type">
                <Select value={reqType} onChange={(e) => setReqType(e.target.value)} options={[
                  { value: 'new', label: 'New Asset' },
                  { value: 'replacement', label: 'Replacement' },
                  { value: 'repair', label: 'Repair / Service' },
                  { value: 'upgrade', label: 'Upgrade' },
                ]} />
              </FormField>
              <FormField label="Title / Item Needed" required>
                <Input value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} placeholder="e.g. Laptop charger replacement" />
              </FormField>
              <FormField label="Reason / Details">
                <Textarea rows={3} value={reqNotes} onChange={(e) => setReqNotes(e.target.value)} />
              </FormField>
            </div>
          </Form>
        </Modal>
      )}
    </div>
  );
}
