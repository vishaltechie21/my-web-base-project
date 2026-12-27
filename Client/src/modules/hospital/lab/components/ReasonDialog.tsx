/** Asks why before something is cancelled or an approved report is changed. */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'react-toastify';
import { Button } from '@shared/components/ui/Button';
import FormField from '@shared/components/ui/FormField';
import { Form } from '@shared/components/ui/FormLayout';
import { Textarea } from '@shared/components/ui/Input';
import { Modal, ModalActions } from '@shared/components/ui/Modal';
import { errorMessage } from './labFormat';

export interface ReasonDialogProps {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  placeholder?: string;
  danger?: boolean;
  /** The dialog closes once this resolves, and stays open with a message if it fails. */
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

export default function ReasonDialog({ title, message, confirmLabel, placeholder, danger = false, onConfirm, onClose }: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={title}
      size="sm"
      disableDismiss={busy}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={busy}>Go back</Button>
          <Button type="submit" form="reason-form" variant={danger ? 'danger' : 'primary'} size="sm" loading={busy} disabled={!reason.trim()}>
            {confirmLabel}
          </Button>
        </ModalActions>
      }
    >
      <Form unstyled id="reason-form" onSubmit={() => void confirm()} className="space-y-3">
        <p className="text-xs leading-relaxed text-neutral-600">{message}</p>
        <FormField label="Reason" required>
          <Textarea rows={2} value={reason} maxLength={300} autoFocus onChange={(event) => setReason(event.target.value)} placeholder={placeholder} />
        </FormField>
      </Form>
    </Modal>
  );
}
