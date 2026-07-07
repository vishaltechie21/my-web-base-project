export type PageAgentOption = {
  id: string;
  name: string;
  manager_id?: string;
  manager_name?: string;
};

/** Deduplicate agent options by id and sort by name. */
export function uniquePageAgentOptions(
  entries: Array<PageAgentOption | null | undefined>
): PageAgentOption[] {
  const map = new Map<string, PageAgentOption>();
  for (const entry of entries) {
    if (entry?.id && entry.name) {
      map.set(entry.id, { id: entry.id, name: entry.name });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/** Leads / deals / activities rows with assigned_to + assigned_user. */
export function pageAgentsFromAssignedRows(
  rows: Array<{
    assigned_to?: string | null;
    assigned_user?: { name?: string | null } | null;
  }>
): PageAgentOption[] {
  return uniquePageAgentOptions(
    rows.map((row) =>
      row.assigned_to && row.assigned_user?.name
        ? { id: row.assigned_to, name: row.assigned_user.name }
        : null
    )
  );
}

/** Call log rows with agent_id and display name. */
export function pageAgentsFromCallLogRows(
  rows: Array<{
    agent_id?: string | null;
    tata_agent_name?: string | null;
    users?: { name?: string | null } | null;
  }>
): PageAgentOption[] {
  return uniquePageAgentOptions(
    rows.map((row) => {
      const id = row.agent_id;
      const name = row.tata_agent_name || row.users?.name;
      return id && name ? { id, name } : null;
    })
  );
}

/** Task / activity rows with agent_id + agent name. */
export function pageAgentsFromTaskRows(
  rows: Array<{ agent_id?: string | null; agent?: { name?: string | null } | null }>
): PageAgentOption[] {
  return uniquePageAgentOptions(
    rows.map((row) =>
      row.agent_id && row.agent?.name
        ? { id: row.agent_id, name: row.agent.name }
        : null
    )
  );
}

export function pageAgentsFromUserRows(
  rows: Array<{
    user_id?: string | null;
    id?: string | null;
    name?: string | null;
    user?: { id?: string | null; name?: string | null } | null;
    users?: { id?: string | null; name?: string | null } | null;
  }>
): PageAgentOption[] {
  return uniquePageAgentOptions(
    rows.map((row) => {
      const id = row.user_id ?? row.user?.id ?? row.users?.id ?? row.id;
      const name = row.user?.name ?? row.users?.name ?? row.name;
      return id && name ? { id, name } : null;
    })
  );
}
