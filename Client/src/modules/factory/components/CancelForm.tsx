/** Asks why a paper or bill is cancelled. The reason is kept with it. */
import { useState } from 'react';
import { Button, FormField, Input } from '@shared/components/ui';

export default function CancelForm({ name, hint, isBusy, onClose, onCancel }: { name: string; hint?: string; isBusy: boolean; onClose: () => void; onCancel: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <form
      className="mb-3 space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        onCancel(reason);
      }}
    >
      <FormField label="Why is it cancelled?" required hint={hint}>
        <Input autoFocus required maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} />
      </FormField>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" disabled={isBusy} onClick={onClose}>Keep it</Button>
        <Button variant="danger" size="sm" type="submit" loading={isBusy}>Cancel {name}</Button>
      </div>
    </form>
  );
}
