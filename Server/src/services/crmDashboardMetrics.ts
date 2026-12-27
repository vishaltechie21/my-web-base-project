import { supabase } from '../config/database.js';
import type { LeadAccessContext } from './leadAccess.js';
import { LeadsPageService } from './leadsPageService.js';
import type { TaskTimelineEvent } from './taskQueryService.js';

/** `null` means the number could not be read, which is not the same as zero. */
type Count = number | null;

export interface DashboardMetrics {
  /** Leads that are not deals, as on the Leads page. `change` is growth since last month ended, in %. */
  leads: { total: Count; change: number | null };
  newLeads: Count;
  deals: { total: Count };
  dealsWon: Count;
  dealsLost: Count;
  tasks: { open: number; overdue: number; closed: number };
  /** Administrator only. */
  wonRevenue?: Count;
  /** Administrator only. */
  missedCalls?: Count;
}

export interface DashboardTask {
  id: string;
  title: string;
  priority: string;
  createdAt: string;
  completedAt: string | null;
  status: 'pending' | 'completed';
}

type TaskMetadata = {
  task_status?: string;
  task_subject?: string;
  task_priority?: string;
  due_date?: string;
  meeting_date?: string;
  completed_at?: string;
};

const TIME_ZONE = 'Asia/Kolkata';
const PAGE_SIZE = 1000;
/** The statuses the missed-call list counts. */
const MISSED_STATUSES = ['missed', 'no_answer', 'busy'];

/** Today in India as YYYY-MM-DD, whatever the server's clock is set to. */
export function indiaToday(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

const taskMetadata = (task: TaskTimelineEvent) => (task.metadata ?? {}) as TaskMetadata;

export function summarizeTasks(tasks: TaskTimelineEvent[], today: string): DashboardMetrics['tasks'] {
  const summary = { open: 0, overdue: 0, closed: 0 };
  for (const task of tasks) {
    const { task_status: status, due_date: due, meeting_date: meeting } = taskMetadata(task);
    if (status === 'closed') summary.closed += 1;
    if (status !== 'open') continue;
    summary.open += 1;
    const deadline = (due || meeting || '').slice(0, 10);
    if (deadline && deadline < today) summary.overdue += 1;
  }
  return summary;
}

/** The newest tasks, for the activity feed. */
export function latestTasks(tasks: TaskTimelineEvent[], limit = 5): DashboardTask[] {
  return [...tasks]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, limit)
    .map((task) => {
      const metadata = taskMetadata(task);
      return {
        id: task.id,
        title: metadata.task_subject || 'Task',
        priority: metadata.task_priority || 'Normal',
        createdAt: task.created_at,
        completedAt: metadata.completed_at ?? null,
        status: metadata.task_status === 'closed' ? 'completed' : 'pending',
      };
    });
}

/** Growth from `before` to `total` in %, or null when there is nothing to compare with. */
export function growth(total: Count, before: Count): number | null {
  if (total === null || !before) return null;
  return Math.round(((total - before) / before) * 1000) / 10;
}

async function readCount(
  label: string,
  query: PromiseLike<{ count: number | null; error: unknown }>
): Promise<Count> {
  const { count, error } = await query;
  if (error) {
    console.error(`CRM dashboard: could not count ${label}:`, error);
    return null;
  }
  return count ?? 0;
}

async function sumWonRevenue(): Promise<Count> {
  let sum = 0;
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('leads')
      .select('deal_value')
      .eq('is_deal', true)
      .eq('deal_stage', 'Closed Won')
      .gt('deal_value', 0)
      .order('id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error('CRM dashboard: could not sum won deals:', error);
      return null;
    }
    for (const row of data) sum += Number(row.deal_value) || 0;
    if (data.length < PAGE_SIZE) return sum;
  }
}

/** Every number on the CRM dashboard, limited to the leads this user may see. */
export async function getDashboardMetrics(
  ctx: LeadAccessContext,
  tasks: Promise<TaskTimelineEvent[]>
): Promise<DashboardMetrics> {
  const scope = await LeadsPageService.resolveScopedCountScope(ctx);
  const leads = () => LeadsPageService.createScopedCountQuery(ctx, scope);
  const deals = () => LeadsPageService.createScopedCountQuery(ctx, scope, { dealsOnly: true });

  const today = indiaToday();
  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`).toISOString();
  const isAdministrator = ctx.userRole === 'administrator';

  const [total, before, newLeads, totalDeals, dealsWon, dealsLost, taskList, wonRevenue, missedCalls] =
    await Promise.all([
      readCount('leads', leads()),
      readCount('earlier leads', leads().lt('created_at', monthStart)),
      readCount('new leads', leads().eq('status', 'Not Contacted')),
      readCount('deals', deals()),
      readCount('won deals', deals().eq('deal_stage', 'Closed Won')),
      readCount('lost deals', deals().eq('deal_stage', 'Closed Lost')),
      tasks,
      isAdministrator ? sumWonRevenue() : undefined,
      isAdministrator
        ? readCount(
            'missed calls',
            supabase
              .from('call_logs')
              .select('id', { count: 'exact', head: true })
              .in('call_status', MISSED_STATUSES)
          )
        : undefined,
    ]);

  return {
    leads: { total, change: growth(total, before) },
    newLeads,
    deals: { total: totalDeals },
    dealsWon,
    dealsLost,
    tasks: summarizeTasks(taskList, today),
    ...(wonRevenue !== undefined && { wonRevenue }),
    ...(missedCalls !== undefined && { missedCalls }),
  };
}
