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
 * Includes structural reporting hierarchy and delegated visibility grants.
 */
export async function resolveTaskVisibleUserIds(
  userId: string,
  userRole: string,
  organizationId?: string | null
): Promise<string[] | null> {
  if (userRole === 'administrator' || userRole === 'organization') {
    return null;
  }

  const descendantIds = await HierarchyService.resolveDataScopeUserIds(organizationId, userId);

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

const TASK_PAGE_SIZE = 1000;

export async function fetchScopedTaskEvents(
  userId: string,
  userRole: string,
  organizationId?: string | null
): Promise<TaskTimelineEvent[]> {
  const allowedUserIds = await resolveTaskVisibleUserIds(userId, userRole, organizationId);
  const events: TaskTimelineEvent[] = [];

  // The database returns at most 1,000 rows a request, so read page by page.
  for (let from = 0; ; from += TASK_PAGE_SIZE) {
    let query = supabase
      .from('timeline_events')
      .select('id, created_at, lead_id, metadata, event_subtype')
      .eq('event_type', 'task')
      .in('event_subtype', ['task_created', 'task_updated']);

    if (userRole === 'organization') {
      query = query.eq('organization_id', organizationId || userId);
    } else if (allowedUserIds) {
      const ids = allowedUserIds.join(',');
      query = query.or(`agent_id.in.(${ids}),metadata->>assigned_to.in.(${ids})`);
    }

    const { data, error } = await query
      .order('created_at')
      .order('id')
      .range(from, from + TASK_PAGE_SIZE - 1);
    if (error) {
      console.error('Error fetching scoped task events:', error);
      return [];
    }

    events.push(...data);
    if (data.length < TASK_PAGE_SIZE) break;
  }

  return deduplicateTaskEvents(events);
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

export type TaskSortField =
  | 'created_at'
  | 'due_date'
  | 'meeting_date'
  | 'task_subject'
  | 'lead_name'
  | 'creator_name'
  | 'priority';

type TaskWithSearchFields = {
  metadata: unknown;
  created_at: string;
  description?: string | null;
  agent?: { name?: string | null } | null;
  lead?: { full_name?: string | null } | null;
};

const PRIORITY_ORDER: Record<string, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

export function getTaskTypeCounts<T extends { metadata: unknown }>(tasks: T[]) {
  return {
    all: tasks.length,
    calls: tasks.filter(
      (t) => (t.metadata as { task_type?: string } | null)?.task_type === 'call'
    ).length,
    emails: tasks.filter(
      (t) => (t.metadata as { task_type?: string } | null)?.task_type === 'email'
    ).length,
    meetings: tasks.filter(
      (t) => (t.metadata as { task_type?: string } | null)?.task_type === 'meeting'
    ).length,
  };
}

export function searchTasks<T extends TaskWithSearchFields>(tasks: T[], search?: string): T[] {
  if (!search?.trim()) return tasks;

  const searchLower = search.toLowerCase().trim();
  return tasks.filter((task) => {
    const metadata = task.metadata as {
      task_subject?: string;
    } | null;

    return (
      metadata?.task_subject?.toLowerCase().includes(searchLower) ||
      task.description?.toLowerCase().includes(searchLower) ||
      task.lead?.full_name?.toLowerCase().includes(searchLower) ||
      task.agent?.name?.toLowerCase().includes(searchLower)
    );
  });
}

export function sortTasks<T extends TaskWithSearchFields>(
  tasks: T[],
  sortBy: TaskSortField = 'created_at',
  sortOrder: 'asc' | 'desc' = 'desc'
): T[] {
  const sorted = [...tasks];
  const direction = sortOrder === 'asc' ? 1 : -1;

  sorted.sort((a, b) => {
    const metaA = a.metadata as {
      task_subject?: string;
      due_date?: string;
      meeting_date?: string;
      task_priority?: string;
    } | null;
    const metaB = b.metadata as {
      task_subject?: string;
      due_date?: string;
      meeting_date?: string;
      task_priority?: string;
    } | null;

    let comparison = 0;

    switch (sortBy) {
      case 'due_date': {
        const dateA = metaA?.due_date ? new Date(metaA.due_date).getTime() : 0;
        const dateB = metaB?.due_date ? new Date(metaB.due_date).getTime() : 0;
        comparison = dateA - dateB;
        break;
      }
      case 'meeting_date': {
        const dateA = metaA?.meeting_date ? new Date(metaA.meeting_date).getTime() : 0;
        const dateB = metaB?.meeting_date ? new Date(metaB.meeting_date).getTime() : 0;
        comparison = dateA - dateB;
        break;
      }
      case 'task_subject':
        comparison = (metaA?.task_subject || '').localeCompare(metaB?.task_subject || '');
        break;
      case 'lead_name':
        comparison = (a.lead?.full_name || '').localeCompare(b.lead?.full_name || '');
        break;
      case 'creator_name':
        comparison = (a.agent?.name || '').localeCompare(b.agent?.name || '');
        break;
      case 'priority': {
        const priorityA = PRIORITY_ORDER[metaA?.task_priority?.toLowerCase() || ''] ?? 0;
        const priorityB = PRIORITY_ORDER[metaB?.task_priority?.toLowerCase() || ''] ?? 0;
        comparison = priorityA - priorityB;
        break;
      }
      case 'created_at':
      default:
        comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        break;
    }

    return comparison * direction;
  });

  return sorted;
}

export function paginateTasks<T>(tasks: T[], page: number, limit: number) {
  const safeLimit = Math.max(1, Math.min(limit, 100));
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * safeLimit;

  return {
    data: tasks.slice(start, start + safeLimit),
    total: tasks.length,
    page: safePage,
    limit: safeLimit,
  };
}

const VALID_SORT_FIELDS = new Set<TaskSortField>([
  'created_at',
  'due_date',
  'meeting_date',
  'task_subject',
  'lead_name',
  'creator_name',
  'priority',
]);

export function parseTaskSortField(value: unknown): TaskSortField {
  if (typeof value === 'string' && VALID_SORT_FIELDS.has(value as TaskSortField)) {
    return value as TaskSortField;
  }
  return 'created_at';
}

export function parseTaskSortOrder(value: unknown): 'asc' | 'desc' {
  return value === 'asc' ? 'asc' : 'desc';
}
