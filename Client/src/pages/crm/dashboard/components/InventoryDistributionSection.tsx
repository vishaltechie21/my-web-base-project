import type { CrmUserProfile } from '../../../../types/user'

interface Props {
  projects: Array<{ id: string; name: string; number_of_plots?: number }>
  navigate: (path: string) => void
  profile: CrmUserProfile | null
}

export default function InventoryDistributionSection({ projects, navigate, profile }: Props) {
  const total = projects.reduce((s, p) => s + (p.number_of_plots ?? 0), 0)

  return (
    <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-neutral-50">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            <i className="fas fa-boxes text-primary text-xs" />
          </span>
          <span className="text-sm font-semibold text-neutral-800">Inventory Distribution</span>
        </div>
        <span className="text-[11px] font-bold text-primary bg-primary/5 px-2.5 py-1 rounded-full">
          {total.toLocaleString()} total units
        </span>
      </div>

      {/* List */}
      <div className="px-5 py-3 space-y-2 max-h-60 overflow-y-auto">
        {projects.length === 0 ? (
          <p className="py-6 text-center text-xs text-neutral-400 italic">No projects assigned</p>
        ) : projects.map(p => {
          const pct = total > 0 ? Math.round(((p.number_of_plots ?? 0) / total) * 100) : 0
          return (
            <div
              key={p.id}
              onClick={() => {
                const orgId = new URLSearchParams(window.location.search).get('organization')
                navigate(profile?.role === 'administrator' && orgId ? `/projects/${p.id}?organization=${orgId}` : `/projects/${p.id}`)
              }}
              className="group flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-neutral-50 cursor-pointer transition-colors"
            >
              <span className="w-7 h-7 rounded-lg bg-neutral-100 group-hover:bg-primary/10 flex items-center justify-center shrink-0 transition-colors">
                <i className="fas fa-warehouse text-neutral-400 group-hover:text-primary text-xs transition-colors" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-neutral-700 group-hover:text-primary truncate transition-colors">{p.name}</p>
                <div className="mt-1 h-1 bg-neutral-100 rounded-full overflow-hidden">
                  <div className="h-full bg-primary/60 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
              <span className="text-[11px] font-bold text-primary shrink-0">{(p.number_of_plots ?? 0).toLocaleString()}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
