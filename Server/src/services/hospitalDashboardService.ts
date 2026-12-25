import { supabase } from '../config/database.js';
import type { HmsDashboardStats } from '../types/hospital.js';

/**
 * Hospital dashboard aggregates.
 *
 * This is the hottest screen in the module, so every count below is issued as
 * a HEAD request with `count: 'exact'` — Postgres returns the count and zero
 * rows cross the wire. All of them are fired together with Promise.all rather
 * than awaited in sequence, so the page costs one round trip, not eleven.
 *
 * Each query is shaped to hit an index defined in migration 097:
 *   - appointments today / pending -> idx_hms_appointments_org_live
 *   - outstanding invoices         -> idx_hms_invoices_outstanding
 *   - pending lab orders           -> idx_hms_lab_orders_pending
 *   - expiring batches             -> idx_hms_inventory_batches_expiry
 */
export class HospitalDashboardService {
  /** Start and end of "today" as ISO strings, in the server's timezone. */
  private static todayBounds(): { start: string; end: string } {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start: start.toISOString(), end: end.toISOString() };
  }

  private static monthStart(): string {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
  }

  static async getStats(organizationId: string): Promise<HmsDashboardStats> {
    const { start: todayStart, end: todayEnd } = this.todayBounds();
    const monthStart = this.monthStart();
    const todayDate = todayStart.slice(0, 10);

    const countOnly = { count: 'exact' as const, head: true };

    const [
      patientsTotal,
      patientsNewToday,
      appointmentsToday,
      appointmentsPending,
      appointmentsCompletedToday,
      revenueToday,
      revenueMonth,
      outstanding,
      labPending,
      stockRows,
      expiringSoon,
    ] = await Promise.all([
      // Total active patients
      supabase
        .from('hms_patients')
        .select('id', countOnly)
        .eq('organization_id', organizationId)
        .eq('is_active', true),

      // Patients registered today
      supabase
        .from('hms_patients')
        .select('id', countOnly)
        .eq('organization_id', organizationId)
        .gte('created_at', todayStart)
        .lt('created_at', todayEnd),

      // All appointments scheduled today
      supabase
        .from('hms_appointments')
        .select('id', countOnly)
        .eq('organization_id', organizationId)
        .gte('scheduled_at', todayStart)
        .lt('scheduled_at', todayEnd),

      // Still-open appointments today
      supabase
        .from('hms_appointments')
        .select('id', countOnly)
        .eq('organization_id', organizationId)
        .gte('scheduled_at', todayStart)
        .lt('scheduled_at', todayEnd)
        .in('status', ['scheduled', 'confirmed', 'checked_in', 'in_consultation']),

      // Completed today
      supabase
        .from('hms_appointments')
        .select('id', countOnly)
        .eq('organization_id', organizationId)
        .gte('scheduled_at', todayStart)
        .lt('scheduled_at', todayEnd)
        .eq('status', 'completed'),

      // Payments collected today (sum in app -- Supabase has no SUM in the REST API)
      supabase
        .from('hms_payments')
        .select('amount, is_refund')
        .eq('organization_id', organizationId)
        .gte('paid_at', todayStart)
        .lt('paid_at', todayEnd),

      // Payments collected this month
      supabase
        .from('hms_payments')
        .select('amount, is_refund')
        .eq('organization_id', organizationId)
        .gte('paid_at', monthStart),

      // Outstanding receivables
      supabase
        .from('hms_invoices')
        .select('amount_due')
        .eq('organization_id', organizationId)
        .in('payment_status', ['unpaid', 'partial']),

      // Lab worklist depth
      supabase
        .from('hms_lab_orders')
        .select('id', countOnly)
        .eq('organization_id', organizationId)
        .in('status', ['ordered', 'sample_collected', 'in_progress']),

      // Stock levels: one pass over batches with stock, grouped in app.
      // Cheaper than a per-item query and avoids an N+1 across the item master.
      supabase
        .from('hms_inventory_batches')
        .select('item_id, quantity_on_hand, item:hms_inventory_items!inner(id, reorder_level, is_active)')
        .eq('organization_id', organizationId)
        .gt('quantity_on_hand', 0),

      // Batches expiring in the next 90 days
      supabase
        .from('hms_inventory_batches')
        .select('id', countOnly)
        .eq('organization_id', organizationId)
        .gt('quantity_on_hand', 0)
        .not('expiry_date', 'is', null)
        .gte('expiry_date', todayDate)
        .lte('expiry_date', this.addDays(todayDate, 90)),
    ]);

    const sumPayments = (
      rows: Array<{ amount: number | string; is_refund: boolean }> | null
    ): number => {
      if (!rows) return 0;
      const total = rows.reduce(
        (acc, row) => acc + (row.is_refund ? -Number(row.amount) : Number(row.amount)),
        0
      );
      return Math.round(total * 100) / 100;
    };

    const outstandingTotal = Math.round(
      ((outstanding.data as Array<{ amount_due: number | string }> | null) ?? []).reduce(
        (acc, row) => acc + Number(row.amount_due),
        0
      ) * 100
    ) / 100;

    // Roll batch quantities up per item, then compare against reorder_level.
    const perItem = new Map<string, { total: number; reorder: number }>();
    type BatchRow = {
      item_id: string;
      quantity_on_hand: number | string;
      item: { id: string; reorder_level: number | string; is_active: boolean } | null;
    };
    for (const row of ((stockRows.data as unknown as BatchRow[] | null) ?? [])) {
      if (!row.item?.is_active) continue;
      const entry = perItem.get(row.item_id) ?? {
        total: 0,
        reorder: Number(row.item.reorder_level ?? 0),
      };
      entry.total += Number(row.quantity_on_hand);
      perItem.set(row.item_id, entry);
    }
    let lowStockItems = 0;
    for (const { total, reorder } of perItem.values()) {
      if (reorder > 0 && total <= reorder) lowStockItems += 1;
    }

    return {
      patients_total: patientsTotal.count ?? 0,
      patients_new_today: patientsNewToday.count ?? 0,
      appointments_today: appointmentsToday.count ?? 0,
      appointments_pending: appointmentsPending.count ?? 0,
      appointments_completed_today: appointmentsCompletedToday.count ?? 0,
      revenue_today: sumPayments(
        revenueToday.data as Array<{ amount: number | string; is_refund: boolean }> | null
      ),
      revenue_month: sumPayments(
        revenueMonth.data as Array<{ amount: number | string; is_refund: boolean }> | null
      ),
      outstanding_amount: outstandingTotal,
      lab_orders_pending: labPending.count ?? 0,
      low_stock_items: lowStockItems,
      expiring_soon_items: expiringSoon.count ?? 0,
    };
  }

  private static addDays(isoDate: string, days: number): string {
    const d = new Date(`${isoDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
}
