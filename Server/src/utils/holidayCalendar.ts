/** Paid in every company in India, also when nobody typed them in. The client's HolidayService has the same list. */
const NATIONAL_HOLIDAYS = [
  { name: 'Republic Day', day: '01-26' },
  { name: 'Independence Day', day: '08-15' },
  { name: 'Gandhi Jayanti', day: '10-02' },
];

interface StoredHoliday {
  id?: string;
  name: string;
  date: string;
  is_recurring?: boolean | null;
}

export interface HolidayOnDate {
  id: string;
  name: string;
  date: string;
}

/**
 * The holidays from `start` to `end` (YYYY-MM-DD, both included) in date order, one per
 * day: the company's own, its yearly ones in every year, and the national ones.
 */
export function holidaysBetween(companyHolidays: StoredHoliday[], start: string, end: string): HolidayOnDate[] {
  const byDate = new Map<string, HolidayOnDate>();
  const add = (date: string, name: string, id = `national-${date}`) => {
    if (date >= start && date <= end) byDate.set(date, { id, name, date });
  };
  // The later one wins, so a day the company named itself keeps the company's name.
  for (let year = Number(start.slice(0, 4)); year <= Number(end.slice(0, 4)); year++) {
    for (const { name, day } of NATIONAL_HOLIDAYS) add(`${year}-${day}`, name);
    for (const h of companyHolidays) if (h.is_recurring) add(`${year}-${h.date.slice(5, 10)}`, h.name, h.id);
  }
  for (const h of companyHolidays) if (!h.is_recurring) add(h.date.slice(0, 10), h.name, h.id);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export interface WorkPeriod {
  start: string;
  end: string;
  /** Weekdays of the person's plan, 0 = Sunday. Without a plan: Monday to Saturday. */
  workingDays?: number[] | null;
  joined?: string | null;
}

/** How many days somebody had to work: their own weekly offs, the holidays and the days before joining are out. */
export function countWorkingDays(companyHolidays: StoredHoliday[], { start, end, workingDays, joined }: WorkPeriod): number {
  const plan = workingDays?.length ? workingDays : [1, 2, 3, 4, 5, 6];
  const first = joined && joined.slice(0, 10) > start ? joined.slice(0, 10) : start;
  if (first > end) return 0;
  const holidays = new Set(holidaysBetween(companyHolidays, first, end).map((h) => h.date));
  let count = 0;
  for (const day = new Date(`${first}T00:00:00Z`); day.toISOString().slice(0, 10) <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    if (plan.includes(day.getUTCDay()) && !holidays.has(day.toISOString().slice(0, 10))) count++;
  }
  return count;
}
