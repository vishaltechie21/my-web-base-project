import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function buildPayrollPath(
  path: string,
  month: number,
  year: number,
  extra?: Record<string, string | undefined>
): string {
  const params = new URLSearchParams();
  params.set('month', String(month));
  params.set('year', String(year));
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
  }
  return `${path}?${params.toString()}`;
}

export function usePayrollPeriod() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [fallback] = useState(() => {
    const now = new Date();
    return { month: now.getMonth() + 1, year: now.getFullYear() };
  });

  const qm = Number(searchParams.get('month'));
  const qy = Number(searchParams.get('year'));

  const [selectedPeriod, setSelectedPeriod] = useState<{ month: number; year: number }>(() => ({
    month: qm >= 1 && qm <= 12 ? qm : fallback.month,
    year: qy >= 2000 && qy <= 2100 ? qy : fallback.year,
  }));

  const month = qm >= 1 && qm <= 12 ? qm : selectedPeriod.month;
  const year = qy >= 2000 && qy <= 2100 ? qy : selectedPeriod.year;

  const handleMonthYearChange = useCallback(
    (nextMonth: number, nextYear: number) => {
      setSelectedPeriod({ month: nextMonth, year: nextYear });
      const next = new URLSearchParams(searchParams);
      next.set('month', String(nextMonth));
      next.set('year', String(nextYear));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const stepMonth = useCallback(
    (delta: -1 | 1) => {
      let nextM = month + delta;
      let nextY = year;
      if (nextM < 1) {
        nextM = 12;
        nextY -= 1;
      } else if (nextM > 12) {
        nextM = 1;
        nextY += 1;
      }
      handleMonthYearChange(nextM, nextY);
    },
    [month, year, handleMonthYearChange]
  );

  return {
    month,
    year,
    setMonthYear: handleMonthYearChange,
    stepMonth,
  };
}
