import { supabase } from '../config/database.js';
import { HierarchyService } from '../authorization/HierarchyService.js';

export type TaskTimelineEvent = {
  id: string;
  created_at: string;
  lead_id: string | null;
  metadata: unknown;
  event_subtype: string;
};

/**
 * User IDs whose tasks a supervisor/manager/agent may see.
 * Uses structural reporting hierarchy only (self + descendants), not view-team grants.
 */
export async function resolveTaskVisibleUserIds(
  userId: string,
  userRole: string,
  organizationId?: string | null
): Promise<string[] | null> {
  if (userRole === 'administrator' || userRole === 'organization') {
    return null;
  }

  const orgId = organizationId ?? null;
  let descendantIds: string[] = [];

  if (orgId) {
    descendantIds = await HierarchyService.getDescendantUserIds(orgId, userId);
  } else {
    const { data: legacyDescendants } = await supabase
      .from('users')
      .select('id')
      .eq('parent_id', userId);
    descendantIds = (legacyDescendants || []).map((u) => String(u.id));
  }

  return Array.from(new Set([userId, ...descendantIds]));
}

/** Keep one row per logical task (latest update wins). */
export function deduplicateTaskEvents<T extends TaskTimelineEvent>(events: T[]): T[] {
  const uniqueTasks = new Map<string, T>();

  for (const event of events) {
    const metadata = event.metadata as { task_subject?: string } | null | undefined;
    const taskKey = `${event.lead_id}-${metadata?.task_subject || event.id}`;
    const existing = uniqueTasks.get(taskKey);
    if (!existing || event.event_subtype === 'task_updated') {
      uniqueTasks.set(taskKey, event);
    }
  }

  return Array.from(uniqueTasks.values());
}

export function filterTasksByStatus<T extends { metadata: unknown }>(
  tasks: T[],
  status?: string
): T[] {
  if (!status) return tasks;
  return tasks.filter(
    (t) => (t.metadata as { task_status?: string } | null)?.task_status === status
  );
}

export function filterTasksByType<T extends { metadata: unknown }>(
  tasks: T[],
  taskType?: string
): T[] {
  if (!taskType) return tasks;
  return tasks.filter(
    (t) => (t.metadata as { task_type?: string } | null)?.task_type === taskType
  );
}

export async function fetchScopedTaskEvents(
  userId: string,
  userRole: string,
  organizationId?: string | null
): Promise<TaskTimelineEvent[]> {
  let query = supabase
    .from('timeline_events')
    .select('id, created_at, lead_id, metadata, event_subtype')
    .eq('event_type', 'task')
    .in('event_subtype', ['task_created', 'task_updated']);

  if (userRole === 'organization') {
    query = query.eq('organization_id', organizationId || userId);
  } else if (userRole !== 'administrator') {
    const allowedUserIds = await resolveTaskVisibleUserIds(userId, userRole, organizationId);
    if (allowedUserIds && allowedUserIds.length > 0) {
      query = query.or(
        `agent_id.in.(${allowedUserIds.join(',')}),metadata->>assigned_to.in.(${allowedUserIds.join(',')})`
      );
    } else {
      query = query.or(`agent_id.eq.${userId},metadata->>assigned_to.eq.${userId}`);
    }
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching scoped task events:', error);
    return [];
  }

  return deduplicateTaskEvents(data || []);
}

/** Count unique open tasks using the same scope + dedup rules as the Open Tasks page. */
export async function countOpenTasksForScope(
  userId: string,
  userRole: string,
  organizationId?: string | null
): Promise<number> {
  const tasks = await fetchScopedTaskEvents(userId, userRole, organizationId);
  return tasks.filter(
    (event) => (event.metadata as { task_status?: string } | null)?.task_status === 'open'
  ).length;
}
