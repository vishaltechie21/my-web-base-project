import { Button, EmptyState } from '@shared/components/ui'
import PersonFields from './PersonFields'
import { newAgent, newManager, type PlannedAgent, type PlannedManager } from '../utils/teamPlan'

interface TeamPlannerProps {
  managers: PlannedManager[]
  onChange: (managers: PlannedManager[]) => void
}

/** Managers and the agents under each, entered before the organization exists. */
export default function TeamPlanner({ managers, onChange }: TeamPlannerProps) {
  const add = () => onChange([...managers, newManager()])
  const update = (id: string, patch: Partial<PlannedManager>) =>
    onChange(managers.map((manager) => (manager.id === id ? { ...manager, ...patch } : manager)))
  const updateAgent = (manager: PlannedManager, id: string, patch: Partial<PlannedAgent>) =>
    update(manager.id, { agents: manager.agents.map((agent) => (agent.id === id ? { ...agent, ...patch } : agent)) })

  if (managers.length === 0) {
    return (
      <EmptyState
        compact
        icon="fa-users"
        title="No managers yet"
        description="Add a manager, then the agents who report to them."
        actionLabel="Add manager"
        onAction={add}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {managers.map((manager, index) => (
        <section key={manager.id} className="rounded-lg border border-neutral-200">
          <Heading
            title={manager.name || `Manager ${index + 1}`}
            icon="fas fa-user-tie"
            removeLabel={`Remove manager ${index + 1}`}
            onRemove={() => onChange(managers.filter((entry) => entry.id !== manager.id))}
          />
          <div className="p-3">
            <PersonFields value={manager} onChange={(patch) => update(manager.id, patch)} />
          </div>
          {manager.agents.map((agent, agentIndex) => (
            <div key={agent.id} className="border-t border-neutral-200">
              <Heading
                title={agent.name || `Agent ${agentIndex + 1}`}
                icon="fas fa-user"
                removeLabel={`Remove agent ${agentIndex + 1}`}
                // A manager needs at least one agent.
                onRemove={
                  manager.agents.length > 1
                    ? () => update(manager.id, { agents: manager.agents.filter((entry) => entry.id !== agent.id) })
                    : undefined
                }
              />
              <div className="p-3">
                <PersonFields value={agent} onChange={(patch) => updateAgent(manager, agent.id, patch)} />
              </div>
            </div>
          ))}
          <div className="border-t border-neutral-200 p-3">
            <Button
              size="sm"
              variant="outline"
              icon="fas fa-plus"
              onClick={() => update(manager.id, { agents: [...manager.agents, newAgent()] })}
            >
              Add agent
            </Button>
          </div>
        </section>
      ))}
      <div>
        <Button size="sm" variant="secondary" icon="fas fa-plus" onClick={add}>
          Add another manager
        </Button>
      </div>
    </div>
  )
}

function Heading({ title, icon, removeLabel, onRemove }: { title: string; icon: string; removeLabel: string; onRemove?: () => void }) {
  return (
    <div className="flex h-10 items-center justify-between gap-2 bg-neutral-50 px-3">
      <h3 className="min-w-0 truncate text-xs font-semibold text-neutral-800">
        <i className={`${icon} mr-2 text-primary`} aria-hidden />
        {title}
      </h3>
      {onRemove && (
        <Button size="xs" variant="danger-soft" iconOnly icon="fas fa-trash" aria-label={removeLabel} title={removeLabel} onClick={onRemove} />
      )}
    </div>
  )
}
