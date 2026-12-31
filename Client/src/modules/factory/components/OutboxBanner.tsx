/** Work that waits for the internet. Shown on every factory screen, and sent from here. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '@core/auth/auth-context';
import { factoryApi } from '@shared/api/factoryApi';
import { Alert, Button, ConfirmDialog } from '@shared/components/ui';
import { useVisibleInterval } from '@shared/hooks/useVisibleInterval';
import { dropWaiting, readOutbox, sendWaiting, subscribeOutbox, tryWaitingAgain, type WaitingEntry } from '../factoryOutbox';
import { SAVE_TIMEOUT_MS, useRefreshFactory } from '../factoryQueries';

const TRY_EVERY_MS = 30_000;

export default function OutboxBanner() {
  const userId = useAuth().user?.id ?? '';
  const waiting = useSyncExternalStore(subscribeOutbox, () => readOutbox(userId));
  const refresh = useRefreshFactory();
  const [removing, setRemoving] = useState<WaitingEntry | null>(null);
  const refused = waiting.filter(({ problem }) => problem);
  const ready = waiting.length - refused.length;

  const send = useCallback(async () => {
    const saved = await sendWaiting(userId, (body) => factoryApi.createDocument('production', body, AbortSignal.timeout(SAVE_TIMEOUT_MS)));
    if (saved === 0) return;
    toast.success(saved === 1 ? 'The waiting entry is saved' : `${saved} waiting entries are saved`);
    void refresh();
  }, [userId, refresh]);

  // Once when a screen opens, when the internet comes back, and now and then in between.
  useEffect(() => {
    if (ready === 0) return;
    const onOnline = () => void send();
    if (navigator.onLine) onOnline();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [ready, send]);
  useVisibleInterval(() => void send(), TRY_EVERY_MS, ready > 0);

  if (waiting.length === 0) return null;
  return (
    <div className="print-hide mx-auto w-full max-w-7xl space-y-2 pt-2">
      {ready > 0 && (
        <Alert tone="warning" action={<Button variant="secondary" size="xs" onClick={() => void send()}>Send now</Button>}>
          {ready === 1 ? '1 entry waits' : `${ready} entries wait`} on this phone for the internet. Keep this page open. {ready === 1 ? 'It is' : 'They are'} sent by {ready === 1 ? 'itself' : 'themselves'}.
        </Alert>
      )}
      {refused.map((entry) => (
        <Alert
          key={entry.id}
          action={
            <span className="flex shrink-0 gap-1">
              <Button variant="secondary" size="xs" onClick={() => tryWaitingAgain(userId, entry.id)}>Try again</Button>
              <Button variant="ghost" size="xs" onClick={() => setRemoving(entry)}>Remove</Button>
            </span>
          }
        >
          <strong>{entry.label}</strong> was not saved: {entry.problem}
        </Alert>
      ))}
      <ConfirmDialog
        isOpen={removing !== null}
        title="Remove this entry?"
        message={`${removing?.label ?? ''} was never saved. After this it is gone.`}
        confirmLabel="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) dropWaiting(userId, removing.id);
          setRemoving(null);
        }}
      />
    </div>
  );
}
