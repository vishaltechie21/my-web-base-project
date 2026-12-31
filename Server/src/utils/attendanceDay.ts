const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The calendar day a check-in belongs to.
 *
 * `checkInTime` is in UTC, so before 5:30 am in India its date is still
 * yesterday. The app sends the day it means as `date`; a day that does not fit
 * the time is ignored.
 */
export function attendanceDay(checkInTime: string, date?: string): { date: string; weekday: number } {
  const time = new Date(checkInTime);
  const sent = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  const fits = sent !== null && Math.abs(time.getTime() - (sent.getTime() + DAY_MS / 2)) <= DAY_MS * 1.5;
  const day = fits ? sent : time;
  return { date: day.toISOString().slice(0, 10), weekday: day.getUTCDay() };
}
