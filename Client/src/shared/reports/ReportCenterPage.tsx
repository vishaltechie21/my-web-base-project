import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { endOfMonth, format as formatDay, startOfMonth, subMonths } from 'date-fns'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import { usePermissions } from '@core/auth/permissions-context'
import Loader from '@shared/components/Loader'
import { Alert, Button, CustomSelect, EmptyState, Input, PageHeader, Select } from '@shared/components/ui'
import { DateRangeFilter, presetRange } from '@shared/components/ui/DateRangeFilter'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePrintFormat, type PrintDocumentKey } from '@shared/print'
import { errorMessage } from '@shared/utils/errorMessage'
import { exportWorkbook } from '@shared/utils/exportWorkbook'
import { formatDate, todayInputValue } from '@shared/utils/formatters'
import { REPORT_HOMES, REPORT_MENUS, type ReportMenuItem, type ReportModule } from '@shared/utils/reportMenus'
import ReportPreview from './ReportPreview'
import { reportSheets, searchReport } from './reportTables'
import type { ReportDefinition, ReportList, ReportParams, ReportPeriod } from './reportTypes'
import { useVisibleReports } from './useVisibleReports'

/** More rows than this make a browser slow, and nobody prints them. Excel gets them all. */
const MAX_PRINTED_ROWS = 3000
/** Beyond this a page is turned sideways, unless the organization chose otherwise. */
const MAX_UPRIGHT_COLUMNS = 7
const MONTHS = 24

const day = (date: Date) => formatDay(date, 'yyyy-MM-dd')
const keyOf = ({ to }: ReportMenuItem) => to.slice(to.lastIndexOf('/') + 1)

interface Dates {
  range: { from: string; to: string }
  /** `yyyy-MM` */
  month: string
  day: string
}

function datesOf(period: ReportPeriod, dates: Dates): { from: string; to: string; label: string } {
  if (period === 'range') {
    const { from, to } = dates.range
    return { from, to, label: from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}` }
  }
  if (period === 'month') {
    const first = new Date(`${dates.month}-01T00:00:00`)
    return { from: day(first), to: day(endOfMonth(first)), label: formatDay(first, 'MMMM yyyy') }
  }
  if (period === 'day') return { from: dates.day, to: dates.day, label: `As on ${formatDate(dates.day)}` }
  return { from: '', to: '', label: `As on ${formatDate(todayInputValue())}` }
}

function PeriodPicker({ period, dates, onChange }: { period: ReportPeriod; dates: Dates; onChange: (dates: Dates) => void }) {
  if (period === 'range') return <DateRangeFilter value={dates.range} onChange={(range) => onChange({ ...dates, range })} />
  if (period === 'month') {
    const months = Array.from({ length: MONTHS }, (_, index) => startOfMonth(subMonths(new Date(), index)))
    return (
      <Select
        aria-label="Month"
        className="w-44!"
        value={dates.month}
        options={months.map((month) => ({ value: formatDay(month, 'yyyy-MM'), label: formatDay(month, 'MMMM yyyy') }))}
        onChange={(event) => onChange({ ...dates, month: event.target.value })}
      />
    )
  }
  if (period === 'day') {
    return <Input type="date" aria-label="As on" className="w-40!" value={dates.day} max={todayInputValue()} onChange={(event) => event.target.value && onChange({ ...dates, day: event.target.value })} />
  }
  return null
}

function ReportScreen({ module, page, pages, definition, document, organizationId, dates, onDatesChange }: {
  module: ReportModule
  page: ReportMenuItem
  pages: ReportMenuItem[]
  definition: ReportDefinition
  document: PrintDocumentKey
  organizationId: string | null
  dates: Dates
  onDatesChange: (dates: Dates) => void
}) {
  const navigate = useNavigate()
  const saved = usePrintFormat(document)
  const { source, choice: extra } = definition
  const [picked, setPicked] = useState('')
  const [search, setSearch] = useState('')
  const [turned, setTurned] = useState<'portrait' | 'landscape' | null>(null)
  const [isFit, setIsFit] = useState(true)
  const [isExporting, setIsExporting] = useState(false)

  const choices = useQuery({
    queryKey: ['reports', module, source.name, 'choices', organizationId],
    queryFn: () => extra!.load!({ organizationId }),
    enabled: extra?.load !== undefined,
  })
  const options = extra?.options ?? choices.data ?? []
  const choice = picked || (extra?.options?.[0].value ?? '')
  const isWaiting = extra !== undefined && choice === ''

  const { label: periodLabel, from, to } = datesOf(source.period, dates)
  const params = useMemo<ReportParams>(() => ({ from, to, choice, organizationId }), [from, to, choice, organizationId])
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: ['reports', module, source.name, params],
    queryFn: () => source.load(params),
    enabled: !isWaiting,
    // Two reports from one list follow each other without a new request, and a later visit is always new.
    staleTime: 60_000,
    gcTime: 60_000,
  })

  const whole = useMemo(() => (data === undefined ? null : definition.build(data, params)), [data, definition, params])
  const content = useMemo(() => whole && searchReport(whole, search), [whole, search])
  const rowCount = content?.tables.reduce((sum, { rows }) => sum + rows.length, 0) ?? 0
  const isTooLong = rowCount > MAX_PRINTED_ROWS

  const isWide = content?.tables.some(({ columns }) => columns.length > MAX_UPRIGHT_COLUMNS) ?? false
  const orientation = turned ?? saved.custom.orientation ?? (isWide ? 'landscape' : 'portrait')
  // The reports of a module share one format, so its title would be the same on all of them.
  const format = useMemo(() => ({ ...saved, orientation, title: '' }), [saved, orientation])

  const chosen = extra && options.find(({ value }) => value === choice)?.label
  const reference = [chosen, periodLabel, search.trim() && `Only "${search.trim()}"`].filter(Boolean).join(' · ')
  const filename = [page.label, chosen, periodLabel].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]/g, ' ')

  const print = () => {
    // A browser names the PDF after the page.
    const before = window.document.title
    window.document.title = filename
    window.print()
    window.document.title = before
  }
  const excel = async () => {
    if (!content) return
    setIsExporting(true)
    try {
      await exportWorkbook(filename, reportSheets(page.label, content))
    } catch (problem) {
      toast.error(errorMessage(problem))
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader
        title={page.label}
        icon={page.icon}
        actions={
          <>
            <Button variant="secondary" size="sm" icon="fa-solid fa-file-excel" loading={isExporting} disabled={!content || rowCount === 0} onClick={() => void excel()}>Excel</Button>
            <Button size="sm" icon="fa-solid fa-print" disabled={!content || isTooLong || isFetching} onClick={print}>Print or PDF</Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Report" className="w-52!" value={page.to} options={pages.map(({ to: address, label }) => ({ value: address, label }))} onChange={(event) => navigate(event.target.value)} />
        <PeriodPicker period={source.period} dates={dates} onChange={onDatesChange} />
        {extra?.options && <Select aria-label={extra.label} className="w-44!" value={choice} options={options} onChange={(event) => setPicked(event.target.value)} />}
        {extra?.load && <div className="w-64"><CustomSelect value={choice} options={options} onChange={(value) => setPicked(String(value))} placeholder={choices.isPending ? 'Loading...' : extra.label} searchable fullWidth triggerClassName="h-8 overflow-hidden whitespace-nowrap rounded-lg! px-2.5! text-xs! font-normal!" /></div>}
        <Input type="search" aria-label="Search in this report" placeholder="Search in this report" className="w-48!" value={search} onChange={(event) => setSearch(event.target.value)} />
        <div className="ml-auto flex gap-1">
          <Button variant="ghost" size="sm" icon="fa-solid fa-rotate" loading={isFetching} disabled={isWaiting} onClick={() => void refetch()} aria-label="Load again" title="Load again" />
          <Button variant="ghost" size="sm" icon="fa-solid fa-magnifying-glass-plus" onClick={() => setIsFit(!isFit)} aria-pressed={!isFit} aria-label="Full size" title={isFit ? 'Full size' : 'Fit to the screen'} />
          <Button variant="ghost" size="sm" icon="fa-solid fa-file-image" className={orientation === 'portrait' ? 'rotate-90' : ''} onClick={() => setTurned(orientation === 'portrait' ? 'landscape' : 'portrait')} aria-label="Turn the page" title={orientation === 'portrait' ? 'Turn the page sideways' : 'Turn the page upright'} />
        </div>
      </div>
      {(error ?? choices.error) && (
        <Alert action={<Button variant="secondary" size="xs" onClick={() => void (error ? refetch() : choices.refetch())}>Try again</Button>}>{errorMessage(error ?? choices.error)}</Alert>
      )}
      {isTooLong && <Alert tone="warning">This report has {rowCount.toLocaleString('en-IN')} rows, which is too long to print. Choose fewer days, or use Excel.</Alert>}
      {isWaiting && !choices.error && <EmptyState icon={page.icon.replace('fa-solid ', '')} title={extra.label} description="The report is made as soon as you choose." />}
      {!isWaiting && isPending && !error && <Loader embedded />}
      {content && !isTooLong && !error && <ReportPreview title={page.label} reference={reference} format={format} content={content} isFit={isFit} />}
    </div>
  )
}

/**
 * The Reports page of every module. The module gives its list of reports; the
 * dates, search, preview, print and Excel are the same everywhere.
 */
export default function ReportCenterPage({ module, reports, document, organizationId = null }: {
  module: ReportModule
  reports: ReportList
  document: PrintDocumentKey
  /** Needed by modules whose lists ask for it. */
  organizationId?: string | null
}) {
  const { reportId = '' } = useParams<{ reportId: string }>()
  const { isLoading, user } = usePermissions()
  const { isLoading: featuresLoading } = useFeatures()
  const pages = useVisibleReports(module)
  const [dates, setDates] = useState<Dates>(() => ({ range: presetRange('month'), month: formatDay(new Date(), 'yyyy-MM'), day: todayInputValue() }))

  const page = pages.find((item) => keyOf(item) === reportId)
  if (page) {
    return (
      <ReportScreen
        key={page.to}
        module={module}
        page={page}
        pages={pages}
        definition={reports[reportId]}
        document={document}
        organizationId={organizationId}
        dates={dates}
        onDatesChange={setDates}
      />
    )
  }
  if (isLoading || featuresLoading || !user) return <Loader label="Checking access..." embedded />
  if (pages.length > 0) return <Navigate to={pages[0].to} replace />
  const isKnown = REPORT_MENUS[module].some(({ to }) => to === `${REPORT_HOMES[module]}/${reportId}`)
  return <EmptyState icon="fa-lock" title={isKnown || !reportId ? 'You may not open these reports' : 'There is no such report'} description="Ask your administrator for access." />
}
