import { supabase } from "../config/database.js";
import { LeadValidator } from "../utils/leadUtils.js";

type LeadRecord = Record<string, unknown> & {
  id: string;
  phone?: string | null;
  mobile?: string | null;
  organization_id?: string | null;
  lead_source?: string | null;
  enquiry_count?: number | null;
  created_at?: string;
};

export type LeadSourceTrackingRow = {
  source_name: string;
  source_count: number;
  created_at: string;
  updated_at: string;
};

type DuplicateLookupParams = {
  organizationId?: string | null;
  phone?: string | null;
  mobile?: string | null;
};

export class LeadSourceTrackingService {
  static normalizeSourceName(
    sourceName: unknown,
    fallback = "Unknown",
  ): string {
    if (typeof sourceName !== "string") return fallback;
    const value = sourceName.trim();
    return value || fallback;
  }

  static async findExistingLeadByPhone(
    params: DuplicateLookupParams,
  ): Promise<LeadRecord | null> {
    const cleanPhone = LeadValidator.cleanPhone(params.phone);
    const cleanMobile = LeadValidator.cleanPhone(params.mobile);
    const normalizedNumbers = Array.from(
      new Set([cleanPhone, cleanMobile].filter(Boolean)),
    ) as string[];

    if (normalizedNumbers.length === 0) {
      return null;
    }

    const filters = normalizedNumbers.flatMap((value) => [
      `phone.ilike.%${value}`,
      `mobile.ilike.%${value}`,
    ]);

    let query = supabase
      .from("leads")
      .select("*")
      .or(filters.join(","))
      .order("created_at", { ascending: true })
      .limit(100);

    if (params.organizationId) {
      query = query.eq("organization_id", params.organizationId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const matches = (data || []).filter((lead) => {
      const leadPhone = LeadValidator.cleanPhone((lead as LeadRecord).phone);
      const leadMobile = LeadValidator.cleanPhone((lead as LeadRecord).mobile);
      return normalizedNumbers.some(
        (value) => value === leadPhone || value === leadMobile,
      );
    }) as LeadRecord[];

    return matches[0] || null;
  }

  static async incrementLeadEnquiryCount(
    leadId: string,
    currentCount?: number | null,
  ): Promise<number> {
    const nextCount = Math.max(currentCount ?? 1, 1) + 1;
    const { error } = await supabase
      .from("leads")
      .update({
        enquiry_count: nextCount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", leadId);

    if (error) throw error;
    return nextCount;
  }

  static async createInitialTracking(
    leadId: string,
    sourceName: string,
    createdAt?: string | null,
  ): Promise<void> {
    const timestamp = createdAt || new Date().toISOString();
    const { error } = await supabase.from("lead_source_tracking").insert({
      lead_id: leadId,
      source_name: this.normalizeSourceName(sourceName),
      source_count: 1,
      created_at: timestamp,
      updated_at: timestamp,
    });

    if (error) throw error;
  }

  static async incrementSourceTracking(
    leadId: string,
    sourceName: string,
  ): Promise<void> {
    const normalizedSource = this.normalizeSourceName(sourceName);
    const now = new Date().toISOString();
    const { data: existing, error: fetchError } = await supabase
      .from("lead_source_tracking")
      .select("id, source_count")
      .eq("lead_id", leadId)
      .eq("source_name", normalizedSource)
      .maybeSingle();

    if (fetchError) throw fetchError;

    if (existing) {
      const { error: updateError } = await supabase
        .from("lead_source_tracking")
        .update({
          source_count: (existing.source_count || 0) + 1,
          updated_at: now,
        })
        .eq("id", existing.id);
      if (updateError) throw updateError;
      return;
    }

    const { error: insertError } = await supabase
      .from("lead_source_tracking")
      .insert({
        lead_id: leadId,
        source_name: normalizedSource,
        source_count: 1,
        created_at: now,
        updated_at: now,
      });

    if (insertError) throw insertError;
  }

  static async attachTrackingToLead<T extends LeadRecord>(
    lead: T | null,
  ): Promise<
    | (T & {
        lead_source_tracking: LeadSourceTrackingRow[];
        total_enquiries: number;
      })
    | null
  > {
    if (!lead) return null;
    const trackingMap = await this.fetchTrackingMap([lead.id]);
    const tracking = trackingMap.get(lead.id) || [];

    return {
      ...lead,
      lead_source_tracking: tracking,
      total_enquiries: Math.max(Number(lead.enquiry_count ?? 1), 1),
    };
  }

  static async attachTrackingToLeads<T extends LeadRecord>(
    leads: T[],
  ): Promise<
    Array<
      T & {
        lead_source_tracking: LeadSourceTrackingRow[];
        total_enquiries: number;
      }
    >
  > {
    if (!leads.length) return [];
    const trackingMap = await this.fetchTrackingMap(
      leads.map((lead) => lead.id),
    );

    return leads.map((lead) => ({
      ...lead,
      lead_source_tracking: trackingMap.get(lead.id) || [],
      total_enquiries: Math.max(Number(lead.enquiry_count ?? 1), 1),
    }));
  }

  private static async fetchTrackingMap(
    leadIds: string[],
  ): Promise<Map<string, LeadSourceTrackingRow[]>> {
    const uniqueLeadIds = Array.from(new Set(leadIds.filter(Boolean)));
    const result = new Map<string, LeadSourceTrackingRow[]>();

    if (!uniqueLeadIds.length) return result;

    const { data, error } = await supabase
      .from("lead_source_tracking")
      .select("lead_id, source_name, source_count, created_at, updated_at")
      .in("lead_id", uniqueLeadIds)
      .order("source_name", { ascending: true });

    if (error) throw error;

    for (const row of data || []) {
      const trackingRow: LeadSourceTrackingRow = {
        source_name: row.source_name,
        source_count: row.source_count,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
      const existing = result.get(row.lead_id) || [];
      existing.push(trackingRow);
      result.set(row.lead_id, existing);
    }

    return result;
  }
}
