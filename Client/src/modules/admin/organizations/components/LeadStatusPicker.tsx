import { Checkbox, FormSection } from '@shared/components/ui'
import { OrganizationLeadStatusService } from '@shared/api/organizationLeadStatusService'

const DEFAULTS = OrganizationLeadStatusService.getDefaultStatuses()
const EXTRA = OrganizationLeadStatusService.getAvailableStatusOptions().map((option) => option.status)

/** Extra lead statuses for a CRM organization. The default ones are always on. */
export default function LeadStatusPicker({ selected, onChange }: { selected: string[]; onChange: (statuses: string[]) => void }) {
  return (
    <FormSection
      title="Extra lead statuses"
      icon="fas fa-tags"
      description={`Always included: ${DEFAULTS.join(', ')}`}
      actions={
        <Checkbox
          label="Select all statuses"
          checked={EXTRA.every((status) => selected.includes(status))}
          onChange={(event) => onChange(event.target.checked ? EXTRA : [])}
        />
      }
    >
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
        {EXTRA.map((status) => (
          <Checkbox
            key={status}
            label={status}
            checked={selected.includes(status)}
            onChange={(event) =>
              onChange(event.target.checked ? [...selected, status] : selected.filter((item) => item !== status))
            }
          />
        ))}
      </div>
    </FormSection>
  )
}
