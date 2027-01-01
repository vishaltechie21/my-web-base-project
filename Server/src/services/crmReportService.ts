/** The rows behind the CRM reports. People see here exactly the leads and calls they see in the lists. */
import { supabase } from '../config/database.js';
import { indianDayEnd, indianDayStart, readPeriod } from '../utils/reportPeriod.js';
import { ServiceError, readAllRows } from '../utils/serviceHelpers.js';
import { CallLogScopeService } from './callLogScopeService.js';
import { LeadAccessService } from './LeadAccessService.js';
import { effectiveOrganizationId, type LeadAccessContext } from './leadAccess.js';
import { labelOf } from './dealStageRules.js';
import { DealStageService } from './dealStageService.js';

type Query = Record<string, unknown>;

const LEAD_COLUMNS =
  'id, full_name, first_name, last_name, phone, mobile, lead_source, status, project_interested, is_deal, deal_stage, deal_value, deal_start_date, created_at, person:users!leads_assigned_to_fkey(name)';
const SALE_COLUMNS =
  'full_name, first_name, last_name, phone, mobile, person:users!leads_assigned_to_fkey(name), sales!sales_lead_id_fkey!inner(id, sale_date, total_amount, sold_to, sold_by)';
const CALL_COLUMNS =
  'id, call_start_time, call_type, call_status, call_duration, caller_number, called_number, tata_agent_name, person:users!call_logs_agent_id_fkey(name), lead:leads!call_logs_lead_id_fkey(full_name)';

type Named = { name: string | null } | null;
type LeadName = { full_name: string | null; first_name: string | null; last_name: string | null; phone: string | null; mobile: string | null };

const nameOf = (lead: LeadName) => lead.full_name || [lead.first_name, lead.last_name].filter(Boolean).join(' ') || 'No name';
const phoneOf = (lead: LeadName) => lead.phone || lead.mobile || null;

/** The rule of the lead lists, to put on a query on `leads`. */
async function leadScope(ctx: LeadAccessContext) {
  const organizationId = effectiveOrganizationId(ctx);
  if (!organizationId) throw new ServiceError('Choose an organization first');
  const seesAll = ctx.userRole === 'administrator' || ctx.userRole === 'organization';
  const managerAssigneeIds = seesAll ? [] : await LeadAccessService.getManagerVisibleAssigneeIds(ctx.userId, organizationId);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (query: any) =>
    // The lists show an administrator every organization; a report is about one.
    ctx.userRole === 'administrator'
      ? query.eq('organization_id', organizationId)
      : LeadAccessService.applyLeadListVisibility(query, ctx, { managerAssigneeIds });
}

export class CrmReportService {
  private static async readLeads(ctx: LeadAccessContext, period: { from: string; to: string } | null) {
    const visible = await leadScope(ctx);
    const stages = await DealStageService.getStages(effectiveOrganizationId(ctx));
    type Row = LeadName & {
      id: string; lead_source: string | null; status: string | null; project_interested: string | null; is_deal: boolean | null;
      deal_stage: string | null; deal_value: number | null; deal_start_date: string | null; created_at: string; person: Named;
    };
    const rows = await readAllRows<Row>((first, last) => {
      let query = visible(supabase.from('leads').select(LEAD_COLUMNS));
      query = period
        ? query.gte('created_at', indianDayStart(period.from)).lte('created_at', indianDayEnd(period.to))
        : query.eq('is_deal', true);
      return query.order('created_at', { ascending: false }).order('id').range(first, last);
    });
    return rows.map((row) => ({
      id: row.id,
      name: nameOf(row),
      phone: phoneOf(row),
      source: row.lead_source,
      status: row.status,
      project: row.project_interested,
      person: row.person?.name ?? null,
      is_deal: Boolean(row.is_deal),
      stage: row.deal_stage,
      stage_label: row.deal_stage && labelOf(row.deal_stage, stages),
      value: Number(row.deal_value ?? 0),
      deal_date: row.deal_start_date,
      created_at: row.created_at,
    }));
  }

  /** Every lead that came in during the period. */
  static async leads(ctx: LeadAccessContext, query: Query) {
    return this.readLeads(ctx, readPeriod(query));
  }

  /** Every deal as it stands today. */
  static async deals(ctx: LeadAccessContext) {
    return this.readLeads(ctx, null);
  }

  static async sales(ctx: LeadAccessContext, query: Query) {
    const { from, to } = readPeriod(query);
    const visible = await leadScope(ctx);
    type Row = LeadName & {
      person: Named;
      sales: Array<{ id: string; sale_date: string; total_amount: number; sold_to: string | null; sold_by: string | null }>;
    };
    const rows = await readAllRows<Row>((first, last) =>
      visible(supabase.from('leads').select(SALE_COLUMNS)).gte('sales.sale_date', from).lte('sales.sale_date', to).order('id').range(first, last)
    );
    return rows
      .flatMap(({ sales, ...lead }) =>
        sales.map((sale) => ({
          id: sale.id,
          date: sale.sale_date,
          customer: sale.sold_to || nameOf(lead),
          phone: phoneOf(lead),
          person: sale.sold_by || (lead.person?.name ?? null),
          amount: Number(sale.total_amount),
        }))
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  static async calls(ctx: LeadAccessContext, query: Query) {
    const { from, to } = readPeriod(query);
    const organizationId = effectiveOrganizationId(ctx);
    if (!organizationId) throw new ServiceError('Choose an organization first');
    // A long list of people does not fit in one request.
    const people = CallLogScopeService.shouldApplyScope(ctx.userRole)
      ? CallLogScopeService.chunkUserIds(await CallLogScopeService.resolveScopedUserIds(organizationId, ctx.userId))
      : [null];
    type Row = {
      id: string; call_start_time: string; call_type: string; call_status: string; call_duration: number | null; caller_number: string | null;
      called_number: string | null; tata_agent_name: string | null; person: Named; lead: { full_name: string | null } | null;
    };
    const parts = await Promise.all(
      people.map((ids) =>
        readAllRows<Row>((first, last) => {
          const calls = supabase
            .from('call_logs')
            .select(CALL_COLUMNS)
            .eq('organization_id', organizationId)
            .gte('call_start_time', indianDayStart(from))
            .lte('call_start_time', indianDayEnd(to))
            .order('call_start_time', { ascending: false })
            .order('id');
          return (ids ? CallLogScopeService.applyAgentScopeToQuery(calls, ids) : calls).range(first, last);
        })
      )
    );
    return parts
      .flat()
      .map((row) => ({
        id: row.id,
        time: row.call_start_time,
        type: row.call_type,
        status: row.call_status,
        seconds: Number(row.call_duration ?? 0),
        number: row.call_type === 'inbound' ? row.caller_number : row.called_number,
        person: row.person?.name ?? row.tata_agent_name,
        lead: row.lead?.full_name ?? null,
      }))
      .sort((a, b) => b.time.localeCompare(a.time));
  }
}
