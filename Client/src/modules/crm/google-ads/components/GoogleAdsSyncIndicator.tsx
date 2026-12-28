import { useState } from 'react';
import { Button } from '@shared/components/ui/Button';

interface GoogleAdsSyncIndicatorProps {
  lastSyncedAt: Date | null;
  onSync: () => Promise<void>;
  syncing?: boolean;
}

export default function GoogleAdsSyncIndicator({
  lastSyncedAt,
  onSync,
  syncing = false,
}: GoogleAdsSyncIndicatorProps) {
  const [localSyncing, setLocalSyncing] = useState(false);

  const getTimeSinceSync = () => {
    if (!lastSyncedAt) return 'Never synced';

    const now = new Date();
    const diffMs = now.getTime() - lastSyncedAt.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;

    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  };

  const getFreshnessColor = () => {
    if (!lastSyncedAt) return 'bg-error';

    const now = new Date();
    const diffMs = now.getTime() - lastSyncedAt.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    if (diffHours < 1) return 'bg-success';
    if (diffHours < 3) return 'bg-warning';
    return 'bg-error';
  };

  const handleSync = async () => {
    setLocalSyncing(true);
    try {
      await onSync();
    } finally {
      setLocalSyncing(false);
    }
  };

  const isSyncing = syncing || localSyncing;

  return (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${getFreshnessColor()}`}></div>
        <span className="text-sm text-neutral-600">
          Last synced: <span className="font-medium">{getTimeSinceSync()}</span>
        </span>
      </div>

      <Button
        variant="secondary"
        size="sm"
        iconOnly
        icon={`fas fa-sync-alt ${isSyncing ? 'animate-spin' : ''}`}
        aria-label="Refresh Data"
        onClick={handleSync}
        disabled={isSyncing}
      />
    </div>
  );
}
