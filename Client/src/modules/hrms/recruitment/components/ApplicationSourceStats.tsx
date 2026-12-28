import type { JobApplication } from '@hrms/recruitment/api/recruitmentService'

const SOURCES: { label: string; icon: string; matches: (source: string) => boolean }[] = [
  {
    label: 'Career Page',
    icon: 'fas fa-globe',
    matches: (source) => source.includes('career') || source.includes('carrer') || source === 'website',
  },
  {
    label: 'Resume Upload',
    icon: 'fas fa-file-alt',
    matches: (source) => source.includes('resume') || source.includes('cv'),
  },
  { label: 'Manual Entry', icon: 'fas fa-keyboard', matches: (source) => source.includes('manual') },
  {
    label: 'Naukri.com',
    icon: 'fas fa-briefcase',
    matches: (source) => source.includes('naukri') || source.includes('naukari'),
  },
  {
    label: 'Meta',
    icon: 'fab fa-meta',
    matches: (source) => ['meta', 'facebook', 'instagram'].some((name) => source.includes(name)),
  },
]

/** Where applications came from: a count and share for each source, in one row. */
export default function ApplicationSourceStats({ applications }: { applications: JobApplication[] }) {
  const counts = SOURCES.map(() => 0)
  for (const application of applications) {
    const source = (application.source || '').toLowerCase().trim()
    const index = SOURCES.findIndex(({ matches }) => matches(source))
    if (index >= 0) counts[index] += 1
  }

  return (
    <section
      aria-label="Applications by source"
      className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs sm:grid-cols-3 lg:grid-cols-5"
    >
      {SOURCES.map(({ label, icon }, index) => {
        const share = applications.length > 0 ? Math.round((counts[index] / applications.length) * 100) : 0
        return (
          <div key={label} className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-neutral-600">
              <i className={`${icon} text-[11px] text-primary`} aria-hidden />
              <span className="truncate">{label}</span>
              <strong className="ml-auto tabular-nums text-neutral-900">{counts[index]}</strong>
              <span className="w-9 text-right tabular-nums text-neutral-500">{share}%</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-neutral-100">
              <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
            </div>
          </div>
        )
      })}
    </section>
  )
}
