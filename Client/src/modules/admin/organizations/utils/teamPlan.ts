import { EMPTY_PERSON, personError, type PersonValues } from './person'

export interface PlannedAgent extends PersonValues {
  id: string
}

export interface PlannedManager extends PersonValues {
  id: string
  agents: PlannedAgent[]
}

export const newAgent = (): PlannedAgent => ({ ...EMPTY_PERSON, id: crypto.randomUUID() })
export const newManager = (): PlannedManager => ({ ...EMPTY_PERSON, id: crypto.randomUUID(), agents: [newAgent()] })

export const agentCount = (managers: PlannedManager[]) =>
  managers.reduce((total, manager) => total + manager.agents.length, 0)

/** The first problem in the planned team, naming whose it is. */
export function teamError(managers: PlannedManager[], ownerEmail: string): string | null {
  if (managers.length === 0) return 'Add at least one manager.'
  const emails = new Set([ownerEmail.trim().toLowerCase()])

  for (const [index, manager] of managers.entries()) {
    const people: Array<[string, PersonValues]> = [
      [manager.name.trim() || `Manager ${index + 1}`, manager],
      ...manager.agents.map((agent, agentIndex): [string, PersonValues] => [
        agent.name.trim() || `Manager ${index + 1}, agent ${agentIndex + 1}`,
        agent,
      ]),
    ]
    for (const [label, person] of people) {
      const problem = personError(person)
      if (problem) return `${label}: ${problem}`
      const email = person.email.trim().toLowerCase()
      if (emails.has(email)) return `${label}: ${email} is used twice on this form.`
      emails.add(email)
    }
  }
  return null
}
