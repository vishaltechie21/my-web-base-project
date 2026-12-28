import {
  endOfMonth,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns'
import { Input, Select } from './Input'

export interface DateRange {
  /** `yyyy-MM-dd` */
  from: string
  to: string
}

const day = (date: Date) => format(date, 'yyyy-MM-dd')

const PRESETS: Record<string, { label: string; range: () => DateRange }> = {
  today: { label: 'Today', range: () => ({ from: day(new Date()), to: day(new Date()) }) },
  yesterday: { label: 'Yesterday', range: () => ({ from: day(subDays(new Date(), 1)), to: day(subDays(new Date(), 1)) }) },
  week: { label: 'This week', range: () => ({ from: day(startOfWeek(new Date(), { weekStartsOn: 1 })), to: day(new Date()) }) },
  month: { label: 'This month', range: () => ({ from: day(startOfMonth(new Date())), to: day(new Date()) }) },
  last_month: {
    label: 'Last month',
    range: () => ({ from: day(startOfMonth(subMonths(new Date(), 1))), to: day(endOfMonth(subMonths(new Date(), 1))) }),
  },
  quarter: { label: 'Last 90 days', range: () => ({ from: day(subDays(new Date(), 89)), to: day(new Date()) }) },
  year: { label: 'Last 12 months', range: () => ({ from: day(subDays(new Date(), 364)), to: day(new Date()) }) },
}

// eslint-disable-next-line react-refresh/only-export-components
export const presetRange = (preset: keyof typeof PRESETS): DateRange => PRESETS[preset].range()

/** A period: the usual ones by name, or any two dates. */
export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const preset = Object.keys(PRESETS).find((key) => {
    const range = PRESETS[key].range()
    return range.from === value.from && range.to === value.to
  })
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label="Period"
        className="w-40!"
        value={preset ?? ''}
        onChange={(event) => event.target.value && onChange(PRESETS[event.target.value].range())}
      >
        {!preset && <option value="">Chosen dates</option>}
        {Object.entries(PRESETS).map(([key, { label }]) => (
          <option key={key} value={key}>{label}</option>
        ))}
      </Select>
      <Input
        type="date"
        aria-label="From"
        className="w-36!"
        value={value.from}
        max={value.to}
        onChange={(event) => event.target.value && onChange({ from: event.target.value, to: event.target.value > value.to ? event.target.value : value.to })}
      />
      <span className="text-xs text-neutral-500">to</span>
      <Input
        type="date"
        aria-label="To"
        className="w-36!"
        value={value.to}
        min={value.from}
        onChange={(event) => event.target.value && onChange({ from: event.target.value < value.from ? event.target.value : value.from, to: event.target.value })}
      />
    </div>
  )
}

export default DateRangeFilter
