import { Checkbox } from '@shared/components/ui'
import { cn } from '@shared/utils/cn'

interface CheckboxCard<Key extends string> {
  key: Key
  label: string
  description?: string
}

/** Ticked choices as even cards. */
export default function CheckboxCards<Key extends string>({
  items,
  selected,
  onToggle,
  className = 'sm:grid-cols-2 lg:grid-cols-3',
}: {
  items: CheckboxCard<Key>[]
  selected: Key[]
  onToggle: (key: Key, on: boolean) => void
  className?: string
}) {
  return (
    <div className={cn('grid auto-rows-fr gap-2', className)}>
      {items.map(({ key, label, description }) => (
        <Checkbox
          key={key}
          label={label}
          description={description}
          checked={selected.includes(key)}
          onChange={(event) => onToggle(key, event.target.checked)}
          className="rounded-lg border border-neutral-200 p-2.5 hover:border-primary/50 has-checked:border-primary/40 has-checked:bg-primary/5"
        />
      ))}
    </div>
  )
}
