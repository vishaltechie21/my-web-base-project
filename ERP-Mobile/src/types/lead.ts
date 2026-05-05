export type LeadStatus = 'new' | 'contacted' | 'interested' | 'not_interested' | 'converted' | 'Not Contacted' | 'Attempted to Contact' | 'Junk Lead' | 'Contacted' | 'Qualified' | null;
export type DealStage = 'Qualified' | 'Site Visit' | 'Quotation' | 'Negotiation' | 'Closed Won' | 'Closed Lost';
export type LeadPriority = 'High' | 'Normal' | 'Low' | null;

export interface Lead {
    id: string;
    salutation?: string | null;
    first_name: string;
    last_name: string;
    full_name?: string | null;
    name?: string; // Keeping for backward compatibility, likely concatenation of first/last
    title?: string | null;
    phone: string;
    alternate_phone?: string | null;
    whatsapp_number?: string | null;
    email?: string | null;

    // Address
    street?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
    location?: string | null; // Keeping generic location for backward compatibility

    // Details
    dob?: string | null; // Deprecated, use date_of_birth
    date_of_birth?: string | null;
    status: LeadStatus;
    priority: LeadPriority;
    source?: string | null; // Deprecated, use lead_source
    lead_source?: string | null;
    notes?: string | null;
    description?: string | null;

    // Meta
    created_at: string;
    assigned_to?: string | null;
    assigned_user?: {
        id: string;
        name: string;
    } | null;
    organization_id: string;
    channel_partner_id?: string | null;
    mobile?: string | null;
    updated_at?: string;
    is_deal?: boolean | null;
    deal_stage?: DealStage | null;
    deal_start_date?: string | null;
    deal_end_date?: string | null;
    deal_value?: number | null;
    deal_loss_reason?: string | null;

    date?: string | null;
    time?: string | null;
    project_interested?: string | null;
    plot_ids?: string[] | null;
    plot_id?: string | null;
    primary_plot_id?: string | null;
    number_of_visitor?: number | null;
}
