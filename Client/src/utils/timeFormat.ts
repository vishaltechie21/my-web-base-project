const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Safely parses a timestamp and corrects for "double-shifting" 
 * (where local time was stored as UTC, resulting in a 5.5h future shift)
 */
const parseCorrectedDate = (timestamp: string | Date): Date => {
  if (!timestamp) return new Date();
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  
  // High-confidence heuristic for double-shifting in India:
  // If the timestamp is between 1 and 10 hours in the future relative to now,
  // it is almost certainly a local IST time that was stored as UTC (+00).
  const now = new Date();
  const diffHours = (date.getTime() - now.getTime()) / 3600000;
  
  if (diffHours > 0.5 && diffHours < 10) {
    // Correct it by shifting back 5.5 hours
    return new Date(date.getTime() - IST_OFFSET_MS);
  }
  
  return date;
};

export const formatDateTime = (timestamp: string): string => {
  if (!timestamp) return 'N/A';
  const { date, time } = formatCallTime(timestamp);
  return `${date} ${time}`;
};

/**
 * Formats a timestamp to 12-hour time only (IST)
 */
export const formatTime = (timestamp: string): string => {
  const date = parseCorrectedDate(timestamp);
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  });
};

/**
 * Formats a timestamp to date only (IST)
 */
export const formatDate = (timestamp: string): string => {
  const date = parseCorrectedDate(timestamp);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  }).replace(/\//g, '/');
};

/**
 * Formats call time with date, time, and relative time
 */
export const formatCallTime = (timestamp: string) => {
  if (!timestamp) return { date: 'N/A', time: 'N/A', relative: 'N/A' };
  const date = parseCorrectedDate(timestamp);
  return {
    date: formatDate(timestamp),
    time: formatTime(timestamp),
    relative: getRelativeTime(date)
  };
};

/**
 * Gets relative time string
 */
export const getRelativeTime = (date: Date): string => {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatDate(date.toISOString());
};
