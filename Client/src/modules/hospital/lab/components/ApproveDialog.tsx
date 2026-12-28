/** The pathologist's last look before a report is signed and locked. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import { Button } from '@shared/components/ui/Button';
import FormField from '@shared/components/ui/FormField';
import { Form } from '@shared/components/ui/FormLayout';
import { Input } from '@shared/components/ui/Input';
import { Modal, ModalActions } from '@shared/components/ui/Modal';
import type { HmsLabOrder, HmsLabSignatory } from '@hospital/types';
import { signaturePicture } from '../signaturePicture';
import { FlagChip } from './LabChips';
import { errorMessage } from './labFormat';

const SIGNATORY_KEY = ['hms-lab-signatory'];

interface ApproveDialogProps {
  order: HmsLabOrder;
  onApproved: (order: HmsLabOrder) => void;
  onClose: () => void;
}

export default function ApproveDialog({ order, onApproved, onClose }: ApproveDialogProps) {
  const client = useQueryClient();
  const { data, error } = useQuery({ queryKey: SIGNATORY_KEY, queryFn: hospitalLabApi.getSignatory });
  /** Null until the details are changed here. */
  const [edited, setEdited] = useState<HmsLabSignatory | null>(null);
  const [busy, setBusy] = useState(false);

  const signatory = edited ?? data?.saved ?? data?.suggested;
  const isEditing = Boolean(edited) || (data !== undefined && !data.saved);
  const patch = (changes: Partial<HmsLabSignatory>) => signatory && setEdited({ ...signatory, ...changes });
  const isFilled = Boolean(signatory?.name.trim() && signatory.qualification.trim() && signatory.registration_no.trim());

  const marked = (order.items ?? []).flatMap((item) =>
    item.results.filter((result) => result.flag).map((result) => ({ ...result, key: item.id + result.id })),
  );
  const remarks = (order.items ?? []).filter((item) => item.result_notes);

  const approve = async () => {
    if (!signatory) return;
    setBusy(true);
    try {
      if (isEditing) {
        const saved = await hospitalLabApi.saveSignatory(signatory);
        client.setQueryData(SIGNATORY_KEY, { saved, suggested: saved });
        setEdited(null);
      }
      onApproved(await hospitalLabApi.approve(order.id));
      toast.success('Report approved');
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  const pickSignature = async (file: File | undefined) => {
    if (!file) return;
    try {
      patch({ signature: await signaturePicture(file) });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Approve ${order.order_no}`}
      subtitle={`${order.patient_name ?? ''}. After this the report is locked and can be printed.`}
      icon="fa-solid fa-file-signature"
      disableDismiss={busy}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={busy}>Go back</Button>
          <Button type="submit" form="approve-form" size="sm" icon="fa-solid fa-lock" loading={busy} disabled={!isFilled}>
            Approve and lock
          </Button>
        </ModalActions>
      }
    >
      <Form unstyled id="approve-form" onSubmit={() => void approve()} className="space-y-4">
        <section>
          <h3 className="mb-1 text-xs font-bold text-neutral-800">
            {marked.length === 0 ? 'Every value is in the normal range' : 'Outside the normal range'}
          </h3>
          <ul className="divide-y divide-neutral-100">
            {marked.map((result) => (
              <li key={result.key} className="flex flex-wrap items-center gap-x-2 py-1.5 text-xs">
                <span className="min-w-0 flex-1 text-neutral-800">{result.name}</span>
                <span className="font-bold tabular-nums text-neutral-900">{result.value} {result.unit}</span>
                <FlagChip flag={result.flag} />
              </li>
            ))}
          </ul>
          {remarks.map((item) => (
            <p key={item.id} className="mt-1 text-[11px] text-neutral-600">{item.test_name}: {item.result_notes}</p>
          ))}
        </section>

        {error && <p className="text-xs text-error">{errorMessage(error)}</p>}
        {signatory && !isEditing && (
          <section className="flex items-center justify-between gap-3 rounded-lg bg-neutral-50 px-3 py-2">
            <div className="min-w-0 text-xs text-neutral-700">
              <p className="font-bold text-neutral-900">Signed by {signatory.name}</p>
              <p>{signatory.qualification}, Reg. No. {signatory.registration_no}</p>
            </div>
            {signatory.signature && <img src={signatory.signature} alt="Your signature" className="h-10 max-w-32 object-contain" />}
            <Button variant="ghost" size="sm" onClick={() => setEdited(signatory)}>Change</Button>
          </section>
        )}
        {signatory && isEditing && (
          <section className="grid gap-3 sm:grid-cols-2">
            <p className="text-[11px] text-neutral-600 sm:col-span-2">Your details as printed on the reports you approve. They are kept for next time.</p>
            <FormField label="Name" required>
              <Input value={signatory.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Dr ..." />
            </FormField>
            <FormField label="Qualification" required>
              <Input value={signatory.qualification} onChange={(e) => patch({ qualification: e.target.value })} placeholder="e.g. MD Pathology" />
            </FormField>
            <FormField label="Medical council registration no." required>
              <Input value={signatory.registration_no} onChange={(e) => patch({ registration_no: e.target.value })} />
            </FormField>
            <FormField label="Picture of your signature" htmlFor="signature-file" hint="A photo on white paper works">
              <input
                id="signature-file"
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => void pickSignature(e.target.files?.[0])}
                className="block w-full text-[11px] text-neutral-600 file:mr-2 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-700"
              />
              {signatory.signature && <img src={signatory.signature} alt="Your signature" className="mt-2 h-12 max-w-full object-contain" />}
            </FormField>
          </section>
        )}
      </Form>
    </Modal>
  );
}
