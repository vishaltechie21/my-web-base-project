import { useState } from 'react';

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
    if (!lastSyncedAt) return 'text-error';

    const now = new Date();
    const diffMs = now.getTime() - lastSyncedAt.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    if (diffHours < 1) return 'text-success';
    if (diffHours < 3) return 'text-warning';
    return 'text-error';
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

      <button
        onClick={handleSync}
        disabled={isSyncing}
        className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-primary bg-primary/10 border border-primary/20 rounded-md hover:bg-primary/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        <i
          className={`fas fa-sync-alt mr-2 ${isSyncing ? 'animate-spin' : ''}`}
        ></i>
        {isSyncing ? 'Syncing...' : 'Refresh Data'}
      </button>
    </div>
  );
}
