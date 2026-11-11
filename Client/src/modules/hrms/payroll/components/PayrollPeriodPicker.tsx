import { MONTH_NAMES } from '../hooks/usePayrollPeriod';

interface PayrollPeriodPickerProps {
  month: number;
  year: number;
  onChange: (month: number, year: number) => void;
  compact?: boolean;
}

export default function PayrollPeriodPicker({
  month,
  year,
  onChange,
  compact = false,
}: PayrollPeriodPickerProps) {
  const stepMonth = (delta: -1 | 1) => {
    let nextM = month + delta;
    let nextY = year;
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    } else if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    onChange(nextM, nextY);
  };

  return (
    <div className="inline-flex items-center gap-1.5 bg-white border border-neutral-200 rounded-xl p-1 shadow-2xs">
      <button
        type="button"
        onClick={() => stepMonth(-1)}
        title="Previous Month"
        className="w-7 h-7 rounded-lg hover:bg-[#F4FBF9] flex items-center justify-center text-neutral-600 hover:text-[#0D9488] cursor-pointer"
      >
        <i className="fas fa-chevron-left text-[11px]" />
      </button>
      <select
        value={month}
        onChange={(e) => onChange(Number(e.target.value), year)}
        aria-label="Select payroll month"
        className={`px-2 py-1 font-bold text-neutral-900 bg-transparent focus:outline-none cursor-pointer ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        {MONTH_NAMES.map((m, i) => (
          <option key={m} value={i + 1}>
            {compact ? m.slice(0, 3) : m}
          </option>
        ))}
      </select>
      <select
        value={year}
        onChange={(e) => onChange(month, Number(e.target.value))}
        aria-label="Select payroll year"
        className={`px-1.5 py-1 font-bold text-neutral-900 bg-transparent focus:outline-none cursor-pointer ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        {[year - 1, year, year + 1].map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => stepMonth(1)}
        title="Next Month"
        className="w-7 h-7 rounded-lg hover:bg-[#F4FBF9] flex items-center justify-center text-neutral-600 hover:text-[#0D9488] cursor-pointer"
      >
        <i className="fas fa-chevron-right text-[11px]" />
      </button>
    </div>
  );
}
