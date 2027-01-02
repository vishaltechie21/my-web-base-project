import { stageBadgeClass, stageLabel, type DealStage } from '@shared/utils/dealStages'

export default function DealStageBadge({ stage, stages }: { stage: string | null | undefined; stages: DealStage[] }) {
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${stageBadgeClass(stage, stages)}`}>
      {stageLabel(stage, stages)}
    </span>
  )
}
