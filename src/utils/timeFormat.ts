export const formatDateTime = (timestamp: string): string => {
  const cleanTimestamp = timestamp.replace(/(Z|\+00:?00(\.0+)?)$/, '');
  return new Date(cleanTimestamp).toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};

/**
 * Formats a timestamp to 12-hour time only
 * @param timestamp - ISO timestamp string
 * @returns Formatted time string (e.g., "4:33 PM")
 */
export const formatTime = (timestamp: string): string => {
  const cleanTimestamp = timestamp.replace(/(Z|\+00:?00(\.0+)?)$/, '');
  return new Date(cleanTimestamp).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};

/**
 * Formats a timestamp to date only
 * @param timestamp - ISO timestamp string
 * @returns Formatted date string (e.g., "24/10/2025")
 */
export const formatDate = (timestamp: string): string => {
  const cleanTimestamp = timestamp.replace(/(Z|\+00:?00(\.0+)?)$/, '');
  const date = new Date(cleanTimestamp);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

/**
 * Formats call time with date, time, and relative time
 * @param timestamp - ISO timestamp string
 * @returns Object with formatted date, time, and relative time
 */
export const formatCallTime = (timestamp: string) => {
  const cleanTimestamp = timestamp.replace(/(Z|\+00:?00(\.0+)?)$/, '');
  const date = new Date(cleanTimestamp);
  return {
    date: formatDate(timestamp),
    time: formatTime(timestamp),
    relative: getRelativeTime(date)
  };
};

/**
 * Gets relative time string (e.g., "2m ago", "Just now")
 * @param date - Date object
 * @returns Relative time string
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