import assert from 'node:assert/strict';
import { after, test } from 'node:test';

// Set before the import: dotenv keeps values that already exist, so the test
// can never reach a real database.
process.env.SUPABASE_URL = 'http://database.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

const realFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = realFetch;
});

const task = (id: string, created_at: string, metadata: Record<string, unknown>) => ({
  id, created_at, lead_id: id, event_subtype: 'task_created', metadata,
});
const TASKS = [
  task('late', '2026-12-01T10:00:00Z', { task_status: 'open', task_subject: 'Call back', due_date: '2026-12-26' }),
  task('today', '2026-12-03T10:00:00Z', { task_status: 'open', due_date: '2026-12-27' }),
  task('late-meeting', '2026-12-02T10:00:00Z', { task_status: 'open', meeting_date: '2026-12-20T09:00:00Z' }),
  task('done', '2026-12-04T10:00:00Z', { task_status: 'closed', due_date: '2026-01-01', completed_at: '2026-12-05T10:00:00Z' }),
];

/** Answers each count by what it filters on, and records the requests. */
function stubDatabase(answer: (query: URLSearchParams, table: string) => { rows?: unknown[]; count?: number; status?: number }) {
  const queries: URLSearchParams[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    queries.push(url.searchParams);
    const { rows = [], count = 0, status = 200 } = answer(url.searchParams, url.pathname.split('/').pop() ?? '');
    return new Response(status === 200 ? JSON.stringify(rows) : '{"message":"down"}', {
      status,
      headers: { 'Content-Type': 'application/json', 'Content-Range': `*/${count}` },
    });
  };
  return queries;
}

test('tasks are split into open, overdue and closed, newest first in the feed', async () => {
  const { latestTasks, summarizeTasks } = await import('./crmDashboardMetrics.js');
  assert.deepEqual(summarizeTasks(TASKS, '2026-12-27'), { open: 3, overdue: 2, closed: 1 });
  assert.deepEqual(latestTasks(TASKS, 2).map((t) => [t.id, t.status]), [['done', 'completed'], ['today', 'pending']]);
});

test('today and growth', async () => {
  const { growth, indiaToday } = await import('./crmDashboardMetrics.js');
  assert.equal(indiaToday(new Date('2026-12-26T20:00:00Z')), '2026-12-27');
  assert.equal(growth(110, 100), 10);
  assert.equal(growth(5, 0), null);
  assert.equal(growth(null, 5), null);
});

test('an organization sees its own counts, and an empty one sees zeros', async () => {
  const queries = stubDatabase((query) => {
    if (query.get('deal_stage') === 'eq.Closed Won') return { count: 3 };
    if (query.get('deal_stage') === 'eq.Closed Lost') return { count: 2 };
    if (query.get('is_deal') === 'eq.true') return { count: 9 };
    if (query.get('status')) return { count: 4 };
    return { count: query.get('created_at') ? 40 : 50 };
  });
  const { getDashboardMetrics } = await import('./crmDashboardMetrics.js');
  const ctx = { userId: 'org-1', userRole: 'organization' };
  assert.deepEqual(await getDashboardMetrics(ctx, Promise.resolve([])), {
    leads: { total: 50, change: 25 },
    newLeads: 4,
    deals: { total: 9 },
    dealsWon: 3,
    dealsLost: 2,
    tasks: { open: 0, overdue: 0, closed: 0 },
  });
  assert.ok(queries.length > 0 && queries.every((q) => q.get('organization_id') === 'eq.org-1'));

  stubDatabase(() => ({ count: 0 }));
  const empty = await getDashboardMetrics(ctx, Promise.resolve([]));
  assert.deepEqual([empty.leads.total, empty.newLeads, empty.deals.total, empty.dealsWon], [0, 0, 0, 0]);
});

test('an administrator gets won value from every page, and a failed count is null', async () => {
  stubDatabase((query, table) => {
    if (table === 'call_logs') return { status: 400 };
    if (query.get('select') === 'deal_value') {
      return { rows: Array.from({ length: query.get('offset') === '0' ? 1000 : 5 }, () => ({ deal_value: 100 })) };
    }
    return { count: 1 };
  });
  const { getDashboardMetrics } = await import('./crmDashboardMetrics.js');
  const metrics = await getDashboardMetrics({ userId: 'admin', userRole: 'administrator' }, Promise.resolve([]));
  assert.equal(metrics.wonRevenue, 100_500);
  assert.equal(metrics.missedCalls, null);
});

test('all tasks are read when there are more than one page of them', async () => {
  stubDatabase((query) => ({
    rows: Array.from({ length: query.get('offset') === '0' ? 1000 : 7 }, (_, i) =>
      task(`${query.get('offset')}-${i}`, '2026-12-01T10:00:00Z', { task_status: 'open' })),
  }));
  const { fetchScopedTaskEvents } = await import('./taskQueryService.js');
  assert.equal((await fetchScopedTaskEvents('org-1', 'organization', 'org-1')).length, 1007);
});
