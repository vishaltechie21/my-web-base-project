import { UI_TERMINOLOGY } from '../../../constants/terminology'
import { StatCard } from '../../StatCards'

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
  onCardClick?: (status: keyof StatusSummary) => void
  activeStatus?: keyof StatusSummary | null
}

/**
 * InventoryStatistics Component - Statistics cards showing unit counts by status
 */
export default function InventoryStatistics({ statusSummary, onCardClick, activeStatus }: InventoryStatisticsProps) {
  const totalUnits = (statusSummary.empty || 0) +
    (statusSummary.available || 0) +
    (statusSummary.hold || 0) +
    (statusSummary.strong_hold || 0) +
    (statusSummary.sold || 0) +
    (statusSummary.registry || 0) +
    (statusSummary.resell || 0)

  const isCardDisabled = (status: keyof StatusSummary) => Boolean(activeStatus && activeStatus !== status)


  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 gap-4 mb-6">
      <StatCard
        title="Total Units"
        value={totalUnits}
        icon="fas fa-cube"
        variant="info"
      />
      <StatCard
        title="Empty"
        value={statusSummary.empty || 0}
        icon="fas fa-square"
        variant="primary"
        isActive={activeStatus === 'empty'}
        onClick={isCardDisabled('empty') ? undefined : () => onCardClick?.('empty')}
      />
      <StatCard
        title="Available"
        value={statusSummary.available || 0}
        icon="fas fa-circle-check"
        variant="success"
        isActive={activeStatus === 'available'}
        onClick={isCardDisabled('available') ? undefined : () => onCardClick?.('available')}
      />
      <StatCard
        title="On Hold"
        value={statusSummary.hold || 0}
        icon="fas fa-clock"
        variant="warning"
        isActive={activeStatus === 'hold'}
        onClick={isCardDisabled('hold') ? undefined : () => onCardClick?.('hold')}
      />
      <StatCard
        title="Strong Hold"
        value={statusSummary.strong_hold || 0}
        icon="fas fa-lock"
        variant="warning"
        isActive={activeStatus === 'strong_hold'}
        onClick={isCardDisabled('strong_hold') ? undefined : () => onCardClick?.('strong_hold')}
      />
      <StatCard
        title={`Units ${UI_TERMINOLOGY.SOLD}`}
        value={statusSummary.sold || 0}
        icon="fas fa-check-circle"
        variant="error"
        isActive={activeStatus === 'sold'}
        onClick={isCardDisabled('sold') ? undefined : () => onCardClick?.('sold')}
      />
      <StatCard
        title="Registry"
        value={statusSummary.registry || 0}
        icon="fas fa-file-contract"
        variant="info"
        isActive={activeStatus === 'registry'}
        onClick={isCardDisabled('registry') ? undefined : () => onCardClick?.('registry')}
      />
      <StatCard
        title="Resell"
        value={statusSummary.resell || 0}
        icon="fas fa-sync-alt"
        variant="primary"
        isActive={activeStatus === 'resell'}
        onClick={isCardDisabled('resell') ? undefined : () => onCardClick?.('resell')}
      />
    </div>
  )
}

