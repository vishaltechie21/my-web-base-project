import { UI_TERMINOLOGY } from '../../../constants/terminology'

type StatusSummary = {
  empty: number
  available: number
  hold: number
  strong_hold: number
  sold: number
  registry: number
  resell: number
}

type InventoryStatisticsProps = {
  statusSummary: StatusSummary
  onInitialize?: () => void | Promise<void>
  showInitialize?: boolean
}

/**
 * InventoryStatistics Component - Statistics cards showing unit counts by status
 */
export default function InventoryStatistics({ statusSummary, onInitialize, showInitialize }: InventoryStatisticsProps) {
  const totalUnits = (statusSummary.empty || 0) +
    (statusSummary.available || 0) +
    (statusSummary.hold || 0) +
    (statusSummary.strong_hold || 0) +
    (statusSummary.sold || 0) +
    (statusSummary.registry || 0) +
    (statusSummary.resell || 0)

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-4 mb-6">
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
            <i className="fas fa-cube text-xl text-primary"></i>
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-600">Total Units</p>
            <p className="text-2xl font-bold text-neutral-900">{totalUnits}</p>
          </div>
        </div>
      </div>
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-neutral-300/10 rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-square text-xl text-neutral-400"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Empty</p>
              <p className="text-2xl font-bold text-neutral-900">{statusSummary.empty || 0}</p>
            </div>
          </div>
          {showInitialize && statusSummary.empty > 0 && onInitialize && (
            <button
              type="button"
              onClick={() => void onInitialize()}
              className="ml-2 px-3 py-1.5 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer shadow-sm whitespace-nowrap"
              title="Initialize all empty units"
            >
              <i className="fas fa-magic mr-1"></i>
              Initialize
            </button>
          )}
        </div>
      </div>
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-success/10 rounded-xl flex items-center justify-center mr-4">
            <i className="fas fa-circle-check text-xl text-success"></i>
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-600">Available</p>
            <p className="text-2xl font-bold text-neutral-900">{statusSummary.available || 0}</p>
          </div>
        </div>
      </div>
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-warning/10 rounded-xl flex items-center justify-center mr-4">
            <i className="fas fa-clock text-xl text-warning"></i>
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-600">On Hold</p>
            <p className="text-2xl font-bold text-neutral-900">{statusSummary.hold || 0}</p>
          </div>
        </div>
      </div>
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
        <div className="flex items-center">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mr-4" style={{ backgroundColor: 'color-mix(in srgb, var(--color-chart-purple) 10%, transparent)' }}>
            <i className="fas fa-lock text-xl" style={{ color: 'var(--color-chart-purple)' }}></i>
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-600">Strong Hold</p>
            <p className="text-2xl font-bold text-neutral-900">{statusSummary.strong_hold || 0}</p>
          </div>
        </div>
      </div>
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-error/10 rounded-xl flex items-center justify-center mr-4">
            <i className="fas fa-check-circle text-xl text-error"></i>
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-600">Units {UI_TERMINOLOGY.SOLD}</p>
            <p className="text-2xl font-bold text-neutral-900">{statusSummary.sold || 0}</p>
          </div>
        </div>
      </div>
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-info/10 rounded-xl flex items-center justify-center mr-4">
            <i className="fas fa-file-contract text-xl text-info"></i>
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-600">Registry</p>
            <p className="text-2xl font-bold text-neutral-900">{statusSummary.registry || 0}</p>
          </div>
        </div>
      </div>
      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default uppercase">
        <div className="flex items-center">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mr-4" style={{ backgroundColor: 'var(--color-resell-light)' }}>
            <i className="fas fa-sync-alt text-xl" style={{ color: 'var(--color-resell)' }}></i>
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-600 lowercase first-letter:uppercase">Resell</p>
            <p className="text-2xl font-bold text-neutral-900">{statusSummary.resell || 0}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

