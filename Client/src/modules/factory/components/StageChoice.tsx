/** The stages of a work order as big buttons, each with how many pieces can be done there. */
import { cn } from '@shared/utils/cn';
import { formatCount } from '@shared/utils/formatters';
import type { FactoryDocument } from '../factoryTypes';
import { readyFor, recipeOf, totalOf } from '../workOrder';

export default function StageChoice({ order, value, onChange }: { order: FactoryDocument; value: string; onChange: (stageId: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Stage" className="mt-3 flex flex-wrap gap-2">
      {recipeOf(order).route.map(({ stage_id, name }) => (
        <button
          key={stage_id}
          type="button"
          role="radio"
          aria-checked={stage_id === value}
          onClick={() => onChange(stage_id)}
          className={cn(
            'min-h-11 cursor-pointer rounded-lg border px-3 py-1.5 text-left text-xs font-semibold',
            stage_id === value ? 'border-primary bg-primary text-white' : 'border-neutral-300 bg-white text-neutral-800',
          )}
        >
          {name}
          <span className="block text-[11px] font-normal">{formatCount(totalOf(readyFor(order, stage_id)))} to do</span>
        </button>
      ))}
    </div>
  );
}
