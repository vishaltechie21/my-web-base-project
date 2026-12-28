import { Button, DataTable, RowActions, StatusBadge, type DataTableColumn } from '@shared/components/ui'
import type { OffboardingChecklist, OnboardingChecklist } from '@hrms/types'

type Checklist = OnboardingChecklist | OffboardingChecklist

const COLUMNS: DataTableColumn<Checklist>[] = [
  {
    key: 'name',
    header: 'Checklist',
    isTitle: true,
    cell: (checklist) => (
      <span className="flex flex-wrap items-center gap-1.5 font-semibold text-neutral-900">
        {checklist.name}
        {checklist.is_default && <StatusBadge tone="success" label="Default" />}
      </span>
    ),
  },
  {
    key: 'items',
    header: 'Items',
    phone: true,
    cell: ({ items }) => (
      <span title={items.map((item) => item.title).join('\n')}>
        <strong className="tabular-nums">{items.length}</strong>
        {items.length > 0 && (
          <span className="ml-2 text-neutral-500">
            {items
              .slice(0, 3)
              .map((item) => item.title)
              .join(', ')}
            {items.length > 3 ? '…' : ''}
          </span>
        )}
      </span>
    ),
  },
]

interface ChecklistTemplatesTableProps<T extends Checklist> {
  checklists: T[]
  loading: boolean
  onSetDefault: (id: string) => void
  onEdit: (checklist: T) => void
  onDelete: (id: string) => void
}

/** Saved checklists, shared by the onboarding and offboarding pages. */
export function ChecklistTemplatesTable<T extends Checklist>({
  checklists,
  loading,
  onSetDefault,
  onEdit,
  onDelete,
}: ChecklistTemplatesTableProps<T>) {
  return (
    <DataTable<T>
      title="Existing Checklists"
      data={checklists}
      columns={COLUMNS as DataTableColumn<T>[]}
      loading={loading}
      searchPlaceholder="Search checklists..."
      searchKeys={['name', 'items']}
      emptyTitle="No checklists yet"
      emptyIcon="fa-list-check"
      rowActions={(checklist) => (
        <RowActions
          label={checklist.name}
          onEdit={() => onEdit(checklist)}
          onDelete={() => onDelete(checklist.id)}
        >
          {!checklist.is_default && (
            <Button variant="ghost" size="xs" onClick={() => onSetDefault(checklist.id)}>
              Set as default
            </Button>
          )}
        </RowActions>
      )}
    />
  )
}

export default ChecklistTemplatesTable
