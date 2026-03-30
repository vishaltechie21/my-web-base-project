import crypto from 'crypto';
import axios from 'axios';
import { supabase } from '../config/database.js';
import type { Server as SocketIOServer } from 'socket.io';
import { notifyNewLeadToOrganization } from './notificationService.js';
/**
 * Housing.com Lead Sync Service
 * 
 * This service manually fetches leads from Housing.com API,
 * filters out duplicates, and upserts them to the Supabase leads table.
 * Real-time updates are sent via Socket.IO to connected clients.
 * Leads are assigned according to assignment rules configured in the database.
 */

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

interface HousingLead {
    lead_id?: string;
    lead_name?: string;
    lead_email?: string;
    lead_phone?: string;
    lead_mobile?: string;
    lead_date?: number;  // Unix timestamp
    project_name?: string;
    project_id?: number;
    locality?: string;
    locality_name?: string;  // Actual field from API
    city?: string;
    city_name?: string;  // Actual field from API
    apartment_names?: string;
    country_code?: string;
    service_type?: string;
    category_type?: string;
    min_price?: number;
    max_price?: number;
    property_field?: string[];
    message?: string;
    budget?: string;
    requirement?: string;
    created_at?: string;
    source?: string;
    [key: string]: unknown; // Allow additional fields
}

interface FilteredLeadStats {
    total: number;
    filtered: number;
    genuine: number;
    reasons: {
        ownerInName: number;
        junkEmail: number;
        repeatingDigits: number;
        emptyNameAndEmail: number;
    };
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const HOUSING_CONFIG_DEFAULTS = {
    // Default API URL - only used as fallback if platform_url is not set in database
    API_URL: 'https://pahal.housing.com/api/v0/get-builder-leads',
    LOOKBACK_HOURS: 48, // Fetch leads from last 48 hours (API limit: max 2 days)
    PER_PAGE: 1000,
    HASH_VALIDITY_SECONDS: 14 * 60, // Hash is valid for ~14 minutes (regenerate if older)
};

interface HousingCredentials {
    encryptionKey: string;
    profileId: string;
    platformUrl?: string;
    organizationId?: string;
    ruleId?: string | null;
}

// ============================================================================
// HOUSING.COM SYNC SERVICE CLASS
// ============================================================================

export class HousingSyncService {
    private io: SocketIOServer | null = null;
    private isRunning: boolean = false;
    private lastSyncTime: Date | null = null;
    private configSource: 'env' | 'db' = 'env';
    private credentials: HousingCredentials = {
        encryptionKey: process.env.HOUSING_SECRET_KEY || '',
        profileId: process.env.HOUSING_PROFILE_ID || '',
        platformUrl: HOUSING_CONFIG_DEFAULTS.API_URL,
    };
    private stats = {
        totalSyncs: 0,
        totalLeadsFetched: 0,
        totalLeadsInserted: 0,
        totalLeadsFiltered: 0,
        lastSyncDuration: 0,
    };

    /**
     * Set Socket.IO instance for real-time updates
     */
    setSocketIO(io: SocketIOServer): void {
        this.io = io;
        console.log('✅ Housing Sync: Socket.IO instance configured');
    }

    /**
     * Emit real-time update to all connected clients
     */
    private emitUpdate(event: string, data: Record<string, unknown>): void {
        if (this.io) {
            this.io.emit(event, data);
            console.log(`📡 Housing Sync: Emitted event '${event}'`);
        }
    }

    /**
     * Load all active Housing.com configurations from database
     */
    private async loadAllActiveConfigs(): Promise<Array<{
        encryptionKey: string;
        profileId: string;
        platformUrl: string;
        organizationId: string;
        ruleId: string | null;
    }>> {
        try {
            // Use raw SQL query to bypass PostgREST schema cache
            const { data, error } = await supabase.rpc('exec_sql', {
                query: `
                    SELECT 
                        encryption_key, 
                        profile_id, 
                        platform_url, 
                        organization_id, 
                        rule_id, 
                        is_active, 
                        updated_at
                    FROM public.housing_configs
                    WHERE platform_name = 'Housing.com'
                    AND is_active = true
                    ORDER BY updated_at DESC
                `
            });

            if (error) {
                // If RPC method doesn't exist, fall back to direct query
                console.log('ℹ️ RPC method not available, using direct query...');
                const { data: directData, error: directError } = await supabase
                    .from('housing_configs')
                    .select('encryption_key, profile_id, platform_url, organization_id, rule_id, is_active, updated_at')
                    .eq('platform_name', 'Housing.com')
                    .eq('is_active', true)
                    .order('updated_at', { ascending: false });

                if (directError) {
                    console.error('❌ Error loading housing configs from DB:', directError.message);
                    return [];
                }

                console.log('🔍 Sync Service: Querying housing_configs...');
                if (directData && directData.length > 0) {
                    console.log('🔍 Sync Service: Found raw configs:', JSON.stringify(directData, null, 2));
                    const configs = directData.map(record => {
                        const platformUrl = record.platform_url || HOUSING_CONFIG_DEFAULTS.API_URL;
                        if (!record.platform_url) {
                            console.warn(`⚠️ Organization ${record.organization_id}: platform_url not set in database, using default API URL`);
                        }
                        const config = {
                            encryptionKey: record.encryption_key || '',
                            profileId: record.profile_id || '',
                            platformUrl: platformUrl,
                            organizationId: record.organization_id,
                            ruleId: record.rule_id || null,
                        };
                        console.log(`📋 Config for org ${record.organization_id}:`, {
                            hasEncryptionKey: !!config.encryptionKey,
                            hasProfileId: !!config.profileId,
                            hasPlatformUrl: !!config.platformUrl,
                            encryptionKeyLength: config.encryptionKey?.length || 0,
                            profileIdLength: config.profileId?.length || 0,
                        });
                        return config;
                    }).filter(config => {
                        const isValid = config.platformUrl && config.encryptionKey && config.profileId;
                        if (!isValid) {
                            console.warn(`⚠️ Filtering out invalid config for org ${config.organizationId}:`, {
                                hasPlatformUrl: !!config.platformUrl,
                                hasEncryptionKey: !!config.encryptionKey,
                                hasProfileId: !!config.profileId,
                            });
                        }
                        return isValid;
                    });

                    console.log(`✅ Loaded ${configs.length} valid Housing.com configuration(s) from database (${directData.length} total found)`);
                    return configs;
                }

                console.log('ℹ️ No housing configs found in database');
                return [];
            }

            console.log('🔍 Sync Service: Querying housing_configs...');
            if (data && data.length > 0) {
                console.log('🔍 Sync Service: Found raw configs:', JSON.stringify(data, null, 2));
                const configs = data.map((record: { organization_id: string; encryption_key?: string; profile_id?: string; platform_url?: string; [key: string]: unknown }) => {
                    const platformUrl = record.platform_url || HOUSING_CONFIG_DEFAULTS.API_URL;
                    if (!record.platform_url) {
                        console.warn(`⚠️ Organization ${record.organization_id}: platform_url not set in database, using default API URL`);
                    }
                    const config = {
                        encryptionKey: record.encryption_key || '',
                        profileId: record.profile_id || '',
                        platformUrl: platformUrl,
                        organizationId: record.organization_id,
                        ruleId: record.rule_id || null,
                    };
                    console.log(`📋 Config for org ${record.organization_id}:`, {
                        hasEncryptionKey: !!config.encryptionKey,
                        hasProfileId: !!config.profileId,
                        hasPlatformUrl: !!config.platformUrl,
                        encryptionKeyLength: config.encryptionKey?.length || 0,
                        profileIdLength: config.profileId?.length || 0,
                    });
                    return config;
                }).filter((config: { platformUrl: string; encryptionKey: string; profileId: string; organizationId: string }) => {
                    const isValid = config.platformUrl && config.encryptionKey && config.profileId;
                    if (!isValid) {
                        console.warn(`⚠️ Filtering out invalid config for org ${config.organizationId}:`, {
                            hasPlatformUrl: !!config.platformUrl,
                            hasEncryptionKey: !!config.encryptionKey,
                            hasProfileId: !!config.profileId,
                        });
                    }
                    return isValid;
                });

                console.log(`✅ Loaded ${configs.length} valid Housing.com configuration(s) from database (${data.length} total found)`);
                return configs;
            }

            console.log('ℹ️ No housing configs found in database');
            return [];
        } catch (err: unknown) {
            console.error('❌ Unexpected error loading housing configs:', (err as Error).message || err);
            return [];
        }
    }

    /**
     * Load latest Housing.com credentials from database (falls back to env)
     * Optionally filters by organization_id if provided
     */
    private async loadActiveConfig(organizationId?: string): Promise<boolean> {
        try {
            let query = supabase
                .from('housing_configs')
                .select('encryption_key, profile_id, platform_url, organization_id, rule_id, is_active, updated_at')
                .eq('platform_name', 'Housing.com')
                .eq('is_active', true)
                .order('updated_at', { ascending: false });

            // If organization_id is provided, filter by it
            if (organizationId) {
                query = query.eq('organization_id', organizationId);
            }

            const { data, error } = await query.limit(1);

            if (error) {
                console.error('❌ Error loading housing config from DB:', error.message);
                this.configSource = 'env';
                // Fallback to env vars
                this.credentials = {
                    encryptionKey: process.env.HOUSING_SECRET_KEY || '',
                    profileId: process.env.HOUSING_PROFILE_ID || '',
                    platformUrl: HOUSING_CONFIG_DEFAULTS.API_URL,
                };
                return false;
            }

            if (data && data.length > 0 && data[0]) {
                const record = data[0];
                this.credentials = {
                    encryptionKey: record.encryption_key || process.env.HOUSING_SECRET_KEY || '',
                    profileId: record.profile_id || process.env.HOUSING_PROFILE_ID || '',
                    platformUrl: record.platform_url || HOUSING_CONFIG_DEFAULTS.API_URL,
                    organizationId: record.organization_id,
                    ruleId: record.rule_id || null,
                };
                this.configSource = 'db';
                console.log('✅ Housing config loaded from database (Housing.com)');
                if (record.organization_id) {
                    console.log(`   Organization ID: ${record.organization_id}`);
                }
                if (record.platform_url) {
                    console.log(`   Platform URL: ${record.platform_url}`);
                }
                if (record.rule_id) {
                    console.log(`   Assignment Rule ID: ${record.rule_id}`);
                }
                return true;
            } else {
                this.configSource = 'env';
                this.credentials = {
                    encryptionKey: process.env.HOUSING_SECRET_KEY || '',
                    profileId: process.env.HOUSING_PROFILE_ID || '',
                    platformUrl: HOUSING_CONFIG_DEFAULTS.API_URL,
                };
                console.warn('⚠️ No active Housing.com config found in DB. Falling back to env vars.');
                return false;
            }
        } catch (err: unknown) {
            console.error('❌ Unexpected error loading housing config:', (err as Error).message || err);
            this.configSource = 'env';
            this.credentials = {
                encryptionKey: process.env.HOUSING_SECRET_KEY || '',
                profileId: process.env.HOUSING_PROFILE_ID || '',
                platformUrl: HOUSING_CONFIG_DEFAULTS.API_URL,
            };
            return false;
        }
    }

    /**
     * Generate HMAC-SHA256 hash for Housing.com API authentication
     * IMPORTANT: Hash is generated from current_time ONLY, not SECRET_KEY + timestamp
     */
    private generateHash(timestamp: number): string {
        if (!this.credentials.encryptionKey) {
            throw new Error('Encryption key not configured. Please set up Housing.com credentials.');
        }
        return crypto.createHmac('sha256', this.credentials.encryptionKey)
            .update(timestamp.toString())  // Only timestamp, not SECRET_KEY + timestamp
            .digest('hex');
    }

    /**
     * Filter out junk/self-leads based on strict criteria
     * DISABLED: User wants all leads, only filter duplicates
     */
    private isJunkLead(_lead: HousingLead): { isJunk: boolean; reason?: string } {
        // DISABLED: Save all leads, only filter duplicates
        return { isJunk: false };
    }

    /**
     * Filter leads and return only genuine ones
     */
    private filterLeads(leads: HousingLead[]): { genuine: HousingLead[]; stats: FilteredLeadStats } {
        const stats: FilteredLeadStats = {
            total: leads.length,
            filtered: 0,
            genuine: 0,
            reasons: {
                ownerInName: 0,
                junkEmail: 0,
                repeatingDigits: 0,
                emptyNameAndEmail: 0,
            },
        };

        const genuine: HousingLead[] = [];

        for (const lead of leads) {
            const junkCheck = this.isJunkLead(lead);

            if (junkCheck.isJunk) {
                stats.filtered++;

                // Track reasons
                if (junkCheck.reason?.includes('owner')) stats.reasons.ownerInName++;
                else if (junkCheck.reason?.includes('Email')) stats.reasons.junkEmail++;
                else if (junkCheck.reason?.includes('repeating')) stats.reasons.repeatingDigits++;
                else if (junkCheck.reason?.includes('empty')) stats.reasons.emptyNameAndEmail++;

                console.log(`🚫 Filtered lead: ${junkCheck.reason} - ${lead.lead_name || 'N/A'} (${lead.lead_email || 'N/A'})`);
            } else {
                genuine.push(lead);
                stats.genuine++;
            }
        }

        return { genuine, stats };
    }

    /**
     * Map Housing.com lead to Supabase leads table structure
     */
    private mapHousingLeadToSupabase(housingLead: HousingLead, organizationId: string): Record<string, unknown> {
        const phone = housingLead.lead_phone || housingLead.lead_mobile || '';
        const cleanedPhone = phone.replace(/\D/g, ''); // Remove non-digits
        const email = (housingLead.lead_email || '').toLowerCase().trim();

        // Generate unique ID - use housing.com lead_id if available, otherwise use phone + email + lead_date
        let uniqueKey: string;
        if (housingLead.lead_id) {
            // Use housing.com lead_id as primary identifier for uniqueness
            uniqueKey = `housing_${housingLead.lead_id}_${organizationId}`;
        } else {
            // Fallback: use phone + email + lead_date + organization
            uniqueKey = `${cleanedPhone}_${email}_${housingLead.lead_date || Date.now()}_${organizationId}`;
        }
        const leadId = `housing_${crypto.createHash('md5').update(uniqueKey).digest('hex').substring(0, 16)}`;

        // Use current time for creation date so leads appear at the top of the list
        // Original date is preserved in the message/description field
        const createdAt = new Date().toISOString();

        const mappedLead: Record<string, unknown> = {
            id: leadId,
            full_name: housingLead.lead_name || '',
            email: email,
            phone: cleanedPhone,
            mobile: cleanedPhone,
            lead_source: 'housing.com',
            subsource: 'housing',
            city: housingLead.city_name || housingLead.city || '',  // Use city_name from API
            location: housingLead.locality_name || housingLead.locality || '',  // Use locality_name from API
            // detailed metadata string to be appended to message/description
            message: `${housingLead.message || housingLead.requirement || ''}

[Housing.com Metadata]
Lead ID: ${housingLead.lead_id || 'N/A'}
Project: ${housingLead.project_name || 'N/A'} (ID: ${housingLead.project_id || 'N/A'})
Locality: ${housingLead.locality_name || housingLead.locality || 'N/A'}
City: ${housingLead.city_name || housingLead.city || 'N/A'}
Original Date: ${new Date((housingLead.lead_date || 0) * 1000).toLocaleString()}`,
            subject: housingLead.project_name || '',
            company: housingLead.project_name || '',
            status: 'Not Contacted',
            created_at: createdAt,  // Use lead_date from API
            organization_id: organizationId,
            // metadata field removed as column does not exist
        };

        return mappedLead;
    }

    /**
     * Check for duplicate lead based on multiple criteria:
     * 1. Housing.com lead_id (if available)
     * 2. Phone + organization_id + lead_source
     * 3. Email + organization_id + lead_source (if email exists)
     */
    private async isDuplicate(
        phone: string,
        email: string,
        housingLeadId: string | null | undefined,
        organizationId: string,
        _createdAt: string
    ): Promise<boolean> {
        try {
            const cleanedPhone = phone ? phone.replace(/\D/g, '') : '';
            const cleanedEmail = email ? email.toLowerCase().trim() : '';

            // Check if lead with same phone exists in last 90 days
            const ninetyDaysAgo = new Date();
            ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

            // First, check by Housing.com lead_id if available (most reliable)
            // SKIPPED: 'metadata' column does not exist in 'leads' table
            /* 
            if (housingLeadId) {
                // Logic removed because metadata column is missing
            }
            */

            // Check by phone + organization + source (within 90 days)
            if (cleanedPhone) {
                const { data: phoneData, error: phoneError } = await supabase
                    .from('leads')
                    .select('id, created_at, full_name, lead_source, organization_id, phone')
                    .eq('phone', cleanedPhone)
                    .eq('organization_id', organizationId)
                    .eq('lead_source', 'housing.com')
                    .gte('created_at', ninetyDaysAgo.toISOString())
                    .limit(1);

                if (!phoneError && phoneData && phoneData.length > 0 && phoneData[0]) {
                    const duplicate = phoneData[0];
                    console.log(`🔍 Duplicate found by phone: ${duplicate.full_name || 'N/A'} (${duplicate.lead_source || 'N/A'}) - ${duplicate.created_at || 'N/A'}`);
                    return true;
                }
            }

            // Check by email + organization + source (within 90 days) - only if email exists
            if (cleanedEmail) {
                const { data: emailData, error: emailError } = await supabase
                    .from('leads')
                    .select('id, created_at, full_name, lead_source, organization_id, email')
                    .eq('email', cleanedEmail)
                    .eq('organization_id', organizationId)
                    .eq('lead_source', 'housing.com')
                    .gte('created_at', ninetyDaysAgo.toISOString())
                    .limit(1);

                if (!emailError && emailData && emailData.length > 0 && emailData[0]) {
                    const duplicate = emailData[0];
                    console.log(`🔍 Duplicate found by email: ${duplicate.full_name || 'N/A'} (${duplicate.lead_source || 'N/A'}) - ${duplicate.created_at || 'N/A'}`);
                    return true;
                }
            }

            return false;
        } catch (error) {
            console.error('❌ Error in isDuplicate:', error);
            return false;
        }
    }

    /**
     * Assign lead according to assignment rule
     */
    private async assignLead(lead: Record<string, unknown>, organizationId: string, ruleId: string | null | undefined): Promise<void> {
        if (!ruleId) {
            console.log('ℹ️  No assignment rule configured, skipping assignment');
            return;
        }

        try {
            console.log(`🔄 Attempting to assign lead to rule: ${ruleId}`);
            const { AssignmentService } = await import('./assignmentService.js');
            const assignedAgentId = await AssignmentService.assignLeadToRule(
                lead,
                organizationId,
                ruleId
            );

            if (assignedAgentId) {
                lead.assigned_to = assignedAgentId;
                console.log(`✅ Lead assigned via rule ${ruleId} -> agent ${assignedAgentId}`);
            } else {
                console.warn(`⚠️ Rule ${ruleId} found but no agent was assigned. Rule may have no agents configured.`);
            }
        } catch (assignErr) {
            console.error('❌ Assignment by rule failed:', assignErr);
            console.error('❌ Error details:', {
                message: assignErr instanceof Error ? assignErr.message : 'Unknown error',
                stack: assignErr instanceof Error ? assignErr.stack : undefined
            });
            // Continue without assignment - don't block lead insertion
        }
    }

    /**
     * Upsert lead to Supabase and emit Socket.IO event
     */
    private async upsertLead(lead: Record<string, unknown>, organizationId: string, ruleId: string | null | undefined): Promise<boolean> {
        try {
            const leadIdentifier = lead.full_name || lead.email || lead.phone || 'Unnamed Lead';
            const housingLeadId = null; // Metadata not available as column
            console.log(`\n🔍 Processing lead: ${leadIdentifier} (Phone: ${lead.phone || 'N/A'}, Email: ${lead.email || 'N/A'}, Housing ID: ${housingLeadId || 'N/A'})`);

            // Check for duplicates using multiple criteria:
            // 1. Housing.com lead_id (if available)
            // 2. Phone + organization + source
            // 3. Email + organization + source
            const isDupe = await this.isDuplicate(
                String(lead.phone || ''),
                String(lead.email || ''),
                housingLeadId,
                organizationId,
                String(lead.created_at || '')
            );

            if (isDupe) {
                console.log(`   ⏭️  SKIPPED - Duplicate found (checked by lead_id/phone/email + organization + source)`);
                return false;
            }

            console.log(`   ✓ Processing lead (name: ${lead.full_name || 'N/A'}, phone: ${lead.phone || 'N/A'}), assigning and inserting...`);

            // Assign lead according to rule before inserting
            await this.assignLead(lead, organizationId, ruleId);

            // Insert lead using service role key (bypasses RLS)
            const { data, error } = await supabase
                .from('leads')
                .upsert(lead, {
                    onConflict: 'id', // Use id as unique constraint
                    ignoreDuplicates: false, // Update if exists
                })
                .select()
                .single();

            if (error) {
                // If error is due to duplicate phone, skip silently
                if (error.code === '23505') { // Unique violation
                    console.log(`   ⏭️  SKIPPED - Lead already exists (unique constraint): ${lead.full_name} (${lead.phone})`);
                    return false;
                }

                console.error(`   ❌ Error upserting lead:`, error);
                return false;
            }

            console.log(`   ✅ SUCCESS - Lead inserted: ${data.id}`);
            
            // Notify stakeholders about the new lead from Housing.com
            try {
                await notifyNewLeadToOrganization({
                    leadId: data.id,
                    leadName: data.full_name || 'New Lead',
                    leadSource: 'Housing.com',
                    organizationId: organizationId,
                    leadEmail: data.email,
                    leadPhone: data.phone,
                    leadCity: data.city,
                    leadLocality: data.location,
                    project: data.company,
                    createdByUserName: 'Housing.com System'
                });
                console.log('   🔔 Notification sent for Housing.com lead');
            } catch (notifyError) {
                console.error('   ❌ Failed to send notification for Housing.com lead:', notifyError);
            }

            // Create timeline event for lead creation and assignment
            try {
                const agentId = data.assigned_to || null;
                const leadName = data.full_name || `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Unknown Lead';

                // Fetch agent name if lead is assigned
                let agentName = null;
                if (agentId) {
                    const { data: agentData } = await supabase
                        .from('users')
                        .select('name')
                        .eq('id', agentId)
                        .single();
                    agentName = agentData?.name || null;
                }

                // Create creation timeline event first
                const { error: creationTimelineError } = await supabase
                    .from('timeline_events')
                    .insert({
                        lead_id: data.id,
                        event_type: 'assignment' as const,
                        event_subtype: 'lead_assigned' as const,
                        title: 'Lead Created',
                        description: `New lead "${leadName}" was imported${data.company ? ` from ${data.company}` : ''} via Housing.com`,
                        metadata: {
                            source: 'housing.com',
                            assigned_to: agentId || null,
                            assigned_to_name: agentName || null,
                            project: data.company,
                            city: data.city,
                            location: data.location,
                            auto_created: true,
                            lead_source: 'Housing.com',
                            company: data.company || null,
                            email: data.email || null,
                            phone: data.phone || null,
                        },
                        outcome: 'successful',
                        priority: 'normal' as const,
                        is_private: false,
                        event_date: new Date().toISOString(),
                        agent_id: agentId || organizationId,
                        organization_id: organizationId,
                    });

                if (creationTimelineError) {
                    console.log(' ⚠️ Creation timeline event failed:', creationTimelineError.message);
                } else {
                    console.log('   📝 Creation timeline event created');
                }

                // Create assignment timeline event if applicable
                if (agentId) {
                    const { error: assignTimelineError } = await supabase
                        .from('timeline_events')
                        .insert({
                            lead_id: data.id,
                            event_type: 'assignment' as const,
                            event_subtype: 'lead_assigned' as const,
                            title: 'Lead Assigned',
                            description: `Lead assigned to "${agentName || 'agent'}"`,
                            metadata: {
                                source: 'housing.com',
                                assigned_to: agentId,
                                assigned_to_name: agentName,
                                auto_created: true,
                                rule_assignment: true,
                            },
                            outcome: 'successful',
                            priority: 'normal' as const,
                            is_private: false,
                            event_date: new Date().toISOString(),
                            agent_id: agentId,
                            organization_id: organizationId,
                        });

                    if (assignTimelineError) {
                        console.log(' ⚠️ Assignment timeline event failed:', assignTimelineError.message);
                    } else {
                        console.log('   📝 Assignment timeline event created');
                    }
                }
            } catch (timelineError) {
                console.log(`   ⚠️  Timeline event error:`, timelineError);
            }

            // Emit Socket.IO event for real-time update
            this.emitUpdate('new-lead', {
                lead: data,
                source: 'housing.com',
                timestamp: new Date().toISOString(),
            });

            return true;
        } catch (error) {
            console.error('❌ Error in upsertLead:', error);
            return false;
        }
    }

    /**
     * Fetch leads from Housing.com API with retry logic and fresh hash generation
     */
    private async fetchHousingLeads(retryCount: number = 0): Promise<HousingLead[]> {
        const MAX_RETRIES = 2;

        try {
            // Validate credentials are loaded
            if (!this.credentials.encryptionKey || !this.credentials.profileId) {
                throw new Error('Housing.com credentials not configured. Please set up Encryption Key and Profile ID in the platform configuration.');
            }

            // Validate platform URL is available - prioritize database URL over hardcoded default
            const apiUrl = this.credentials.platformUrl || HOUSING_CONFIG_DEFAULTS.API_URL;
            if (!apiUrl) {
                throw new Error('Housing.com API URL not configured. Please set up Platform URL in the platform configuration.');
            }

            // Warn if using fallback URL instead of database URL
            if (!this.credentials.platformUrl) {
                console.warn('⚠️ Using fallback API URL. Please set platform_url in housing_configs table for better configuration management.');
            }

            // IMPORTANT: Generate timestamp and hash RIGHT BEFORE API call to ensure freshness
            // Hash is valid for ~14-15 minutes, so we generate it fresh for each request/retry
            const currentTime = Math.floor(Date.now() / 1000);
            const hash = this.generateHash(currentTime);

            // Calculate date range (leads BEFORE 48 hours) as Unix timestamps
            // API LIMITATION: Maximum date difference is EXACTLY 2 days (48 hours)
            // Error: "Date difference should not be more than 2 days"
            // IMPORTANT: Use exactly 48 hours (172800 seconds), not more
            // Fetch leads from LAST 48 hours (Recent leads)
            // API LIMITATION: Maximum date difference is EXACTLY 2 days (48 hours)
            const lookbackSeconds = 48 * 3600; // Exactly 48 hours = 172800 seconds
            const endDate = currentTime; // Now (end of range)
            const startDate = currentTime - lookbackSeconds; // 48 hours ago (start of range)

            // Validate date range is exactly 48 hours or less
            const dateDiffSeconds = endDate - startDate;
            const dateDiffHours = dateDiffSeconds / 3600;

            // Ensure date difference is exactly 48 hours (172800 seconds) or less
            if (dateDiffHours > 48) {
                throw new Error(`Date range ${dateDiffHours.toFixed(2)} hours exceeds API limit of 48 hours`);
            }

            // Log validation for debugging
            console.log(`📅 Date Range Validation: ${dateDiffHours.toFixed(2)} hours (limit: 48 hours)`);

            // Build API request parameters (ALL as Unix timestamps!)
            // Generate fresh hash for each attempt
            const params = {
                id: this.credentials.profileId,
                current_time: currentTime.toString(),
                hash: hash,
                start_date: startDate.toString(),  // Unix timestamp, NOT YYYY-MM-DD
                end_date: endDate.toString(),      // Unix timestamp, NOT YYYY-MM-DD
                per_page: HOUSING_CONFIG_DEFAULTS.PER_PAGE.toString(),
            };

            console.log('\n📡 Fetching leads from Housing.com API (leads BEFORE 48 hours)...');
            if (retryCount > 0) {
                console.log(`🔄 Retry attempt ${retryCount}/${MAX_RETRIES} (regenerating hash)`);
            }
            console.log('🔗 URL:', apiUrl);
            console.log('📅 Date Range (Unix timestamps) - Leads older than 48 hours:');
            console.log('   Start:', startDate, '→', new Date(startDate * 1000).toISOString(), '(96 hours ago)');
            console.log('   End:', endDate, '→', new Date(endDate * 1000).toISOString(), '(48 hours ago)');
            console.log('   Date Difference:', dateDiffHours.toFixed(2), 'hours (max 48 hours)');
            console.log('   📌 Fetching leads from 48-96 hours ago (older than 48 hours)');
            console.log('🔑 Profile ID:', this.credentials.profileId);
            console.log('🔐 Encryption Key:', this.credentials.encryptionKey ? '***configured***' : 'NOT SET');
            console.log('⏰ Current Time:', currentTime, '→', new Date(currentTime * 1000).toISOString());
            console.log('🔐 Hash (first 20 chars):', hash.substring(0, 20) + '...');
            console.log('📊 Config Source:', this.configSource);
            console.log('⏱️  Hash generated fresh - valid for ~14-15 minutes');

            // Make API request using URL from database
            // Use fresh hash generated above
            const response = await axios.get(apiUrl, {
                params,
                timeout: 30000, // 30 second timeout
            });

            console.log('✅ API Response received');
            console.log('📊 Status Code:', response.status);
            console.log('📄 Response Structure:', {
                hasData: !!response.data,
                hasDataData: !!response.data?.data,
                hasDataLeads: !!response.data?.leads,
                isDataArray: Array.isArray(response.data),
                dataKeys: response.data ? Object.keys(response.data) : [],
                totalInData: Array.isArray(response.data?.data) ? response.data.data.length : 'N/A',
                totalInLeads: Array.isArray(response.data?.leads) ? response.data.leads.length : 'N/A',
                totalDirect: Array.isArray(response.data) ? response.data.length : 'N/A',
            });

            // Extract leads from response
            // Housing.com returns: { data: [ {...lead1}, {...lead2}, ... ] }
            let leads: HousingLead[] = [];

            if (Array.isArray(response.data?.data)) {
                // Leads are in response.data.data array
                leads = response.data.data;
                console.log(`📋 Found leads in response.data.data: ${leads.length}`);
            } else if (Array.isArray(response.data?.leads)) {
                // Alternative: leads might be in response.data.leads
                leads = response.data.leads;
                console.log(`📋 Found leads in response.data.leads: ${leads.length}`);
            } else if (Array.isArray(response.data)) {
                // Alternative: leads might be directly in response.data
                leads = response.data;
                console.log(`📋 Found leads directly in response.data: ${leads.length}`);
            } else {
                // Log full response structure for debugging
                console.log('⚠️ Unexpected response structure. Full response:', JSON.stringify(response.data, null, 2));
            }

            console.log(`📋 Total leads fetched: ${leads.length}`);

            // Log first few lead IDs for verification
            if (leads.length > 0) {
                console.log(`📝 Sample lead IDs: ${leads.slice(0, 3).map(l => l.lead_id || l.lead_name || 'N/A').join(', ')}`);
            }

            return leads;
        } catch (error: unknown) {
            const err = error as { message?: string; response?: { status?: number; data?: unknown } };
            console.error('❌ Error fetching Housing.com leads:', err?.message);

            if (err?.response) {
                console.error('📊 Error Status:', err.response.status);
                console.error('📄 Error Data:', JSON.stringify(err.response.data, null, 2));

                // Check if error is due to hash expiration or invalid hash
                const errorData = err.response.data as {
                    apiErrors?: { details?: string; errorCode?: string };
                    api_errors?: { details?: string; error_code?: string };
                } | undefined;
                const errorMessage = errorData?.apiErrors?.details || errorData?.api_errors?.details || err.message || '';
                const errorCode = errorData?.apiErrors?.errorCode || errorData?.api_errors?.error_code || '';

                // Retry if hash might be expired or if it's a 400/401 error (could be hash issue)
                if (retryCount < MAX_RETRIES && (
                    err.response.status === 400 ||
                    err.response.status === 401 ||
                    String(errorMessage).toLowerCase().includes('hash') ||
                    String(errorMessage).toLowerCase().includes('token') ||
                    String(errorMessage).toLowerCase().includes('auth') ||
                    errorCode === 'phl-5'
                )) {
                    console.log(`\n🔄 Retrying API call with fresh hash (attempt ${retryCount + 1}/${MAX_RETRIES})...`);
                    // Wait 1 second before retry to ensure fresh timestamp
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    // Retry with fresh hash (will be generated at start of function)
                    return this.fetchHousingLeads(retryCount + 1);
                }
            }

            // Emit error event
            this.emitUpdate('housing-sync-error', {
                error: String(err?.message || 'Unknown error'),
                timestamp: new Date().toISOString(),
            });

            throw error;
        }
    }

    /**
     * Sync leads for a specific organization configuration
     */
    private async syncLeadsForOrganization(config: {
        encryptionKey: string;
        profileId: string;
        platformUrl: string;
        organizationId: string;
        ruleId: string | null;
    }): Promise<{ fetched: number; filtered: number; inserted: number }> {
        // Set credentials for this organization
        this.credentials = config;

        console.log(`\n🏢 Syncing for Organization: ${config.organizationId}`);

        try {
            // Fetch leads from Housing.com
            const rawLeads = await this.fetchHousingLeads();

            if (rawLeads.length === 0) {
                console.log('ℹ️  No leads found in the specified date range');
                return { fetched: 0, filtered: 0, inserted: 0 };
            }

            // Filter out junk leads
            console.log('\n🔍 Filtering junk/self-leads...');
            const { genuine, stats: filterStats } = this.filterLeads(rawLeads);

            console.log('\n📊 FILTER RESULTS:');
            console.log(`   Total leads: ${filterStats.total}`);
            console.log(`   Genuine leads: ${filterStats.genuine}`);
            console.log(`   Filtered out: ${filterStats.filtered}`);

            // Map and upsert genuine leads (including leads without names)
            console.log('\n💾 Upserting all leads to database (including leads without names)...');
            let insertedCount = 0;
            let skippedCount = 0;

            for (const housingLead of genuine) {
                const mappedLead = this.mapHousingLeadToSupabase(housingLead, config.organizationId);

                // Log if lead has no name
                if (!mappedLead.full_name) {
                    console.log(`   📝 Processing lead without name (Phone: ${mappedLead.phone || 'N/A'}, Email: ${mappedLead.email || 'N/A'})`);
                }

                const success = await this.upsertLead(mappedLead, config.organizationId, config.ruleId);

                if (success) {
                    insertedCount++;
                } else {
                    skippedCount++;
                }

                // Small delay to avoid overwhelming the database
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            console.log(`\n📊 Insert Summary: ${insertedCount} inserted, ${skippedCount} skipped (duplicates)`);

            console.log(`✅ Organization sync completed: ${insertedCount} leads inserted`);
            return {
                fetched: rawLeads.length,
                filtered: filterStats.filtered,
                inserted: insertedCount,
            };
        } catch (error: unknown) {
            console.error(`❌ Error syncing for organization ${config.organizationId}:`, (error as Error).message);
            throw error;
        }
    }

    /**
     * Main sync function - fetches, filters, and upserts leads for all organizations
     * This is called manually via API endpoint
     */
    async syncLeads(organizationId?: string): Promise<{ success: boolean; stats: Record<string, unknown>; error?: string }> {
        if (this.isRunning) {
            console.log('⚠️  Sync already in progress, skipping...');
            return {
                success: false,
                stats: {},
                error: 'Sync already in progress'
            };
        }

        this.isRunning = true;
        const syncStartTime = Date.now();

        try {
            console.log('\n' + '='.repeat(80));
            console.log('🏠 HOUSING.COM LEAD SYNC STARTED (MANUAL)');
            console.log('='.repeat(80));
            console.log('⏰ Sync Time:', new Date().toISOString());
            console.log('📊 Sync #:', this.stats.totalSyncs + 1);

            // Emit sync started event
            this.emitUpdate('housing-sync-started', {
                syncNumber: this.stats.totalSyncs + 1,
                timestamp: new Date().toISOString(),
            });

            // Load all active configurations from database
            let configs = await this.loadAllActiveConfigs();

            // If organizationId is provided, filter configs
            if (organizationId) {
                configs = configs.filter(c => c.organizationId === organizationId);
            }

            // Fallback to env vars if no DB configs found
            if (configs.length === 0) {
                const envConfigLoaded = await this.loadActiveConfig(organizationId);
                if (!envConfigLoaded && !this.credentials.encryptionKey && !this.credentials.profileId) {
                    console.error('❌ No Housing.com credentials available. Skipping sync.');
                    this.emitUpdate('housing-sync-error', {
                        error: 'No Housing.com credentials configured. Please set up Encryption Key and Profile ID.',
                        timestamp: new Date().toISOString(),
                    });
                    return {
                        success: false,
                        stats: {},
                        error: 'No Housing.com credentials configured'
                    };
                }
                // Use env config as single config
                configs.push({
                    encryptionKey: this.credentials.encryptionKey,
                    profileId: this.credentials.profileId,
                    platformUrl: this.credentials.platformUrl || HOUSING_CONFIG_DEFAULTS.API_URL,
                    organizationId: this.credentials.organizationId || 'default',
                    ruleId: this.credentials.ruleId || null,
                });
            }

            console.log(`\n📋 Found ${configs.length} active Housing.com configuration(s)`);

            // Sync leads for each organization
            let totalFetched = 0;
            let totalFiltered = 0;
            let totalInserted = 0;

            for (const config of configs) {
                const orgStats = await this.syncLeadsForOrganization(config);
                totalFetched += orgStats.fetched;
                totalFiltered += orgStats.filtered;
                totalInserted += orgStats.inserted;
            }

            // Update stats
            this.stats.totalSyncs++;
            this.stats.totalLeadsFetched += totalFetched;
            this.stats.totalLeadsInserted += totalInserted;
            this.stats.totalLeadsFiltered += totalFiltered;
            this.stats.lastSyncDuration = Date.now() - syncStartTime;
            this.lastSyncTime = new Date();

            // Final summary
            console.log('\n' + '='.repeat(80));
            console.log('📊 SYNC SUMMARY');
            console.log('='.repeat(80));
            console.log(`   Organizations processed: ${configs.length}`);
            console.log(`   Total leads fetched: ${totalFetched}`);
            console.log(`   Total leads filtered: ${totalFiltered}`);
            console.log(`   Total leads inserted/updated: ${totalInserted}`);
            console.log(`   Duration: ${(this.stats.lastSyncDuration / 1000).toFixed(2)}s`);
            console.log('='.repeat(80));
            console.log('✅ HOUSING.COM SYNC COMPLETED\n');

            // Emit sync completed event
            this.emitUpdate('housing-sync-completed', {
                stats: {
                    fetched: totalFetched,
                    filtered: totalFiltered,
                    inserted: totalInserted,
                    duration: this.stats.lastSyncDuration,
                    organizationsProcessed: configs.length,
                },
                timestamp: new Date().toISOString(),
            });

            return {
                success: true,
                stats: {
                    fetched: totalFetched,
                    filtered: totalFiltered,
                    inserted: totalInserted,
                    duration: this.stats.lastSyncDuration,
                    organizationsProcessed: configs.length,
                }
            };
        } catch (error: unknown) {
            console.error('❌ CRITICAL ERROR in syncLeads:', error);

            this.emitUpdate('housing-sync-error', {
                error: (error as Error).message,
                timestamp: new Date().toISOString(),
            });

            return {
                success: false,
                stats: {},
                error: String((error as { message?: string })?.message || 'Unknown error')
            };
        } finally {
            this.isRunning = false;
        }
    }

    /**
     * Get current service status
     */
    getStatus(): Record<string, unknown> {
        return {
            isRunning: this.isRunning,
            lastSyncTime: this.lastSyncTime?.toISOString() || null,
            stats: {
                totalSyncs: this.stats.totalSyncs,
                totalLeadsFetched: this.stats.totalLeadsFetched,
                totalLeadsInserted: this.stats.totalLeadsInserted,
                totalLeadsFiltered: this.stats.totalLeadsFiltered,
                lastSyncDuration: `${(this.stats.lastSyncDuration / 1000).toFixed(2)}s`,
            },
            config: {
                lookbackHours: HOUSING_CONFIG_DEFAULTS.LOOKBACK_HOURS,
                profileId: this.credentials.profileId || 'Not configured',
                hasEncryptionKey: !!this.credentials.encryptionKey,
                source: this.configSource,
                organizationId: this.credentials.organizationId || null,
            },
        };
    }
    /**
     * Apply assignment rule to existing unassigned leads
     */
    async applyRuleToUnassignedLeads(organizationId: string, ruleId: string): Promise<{ processed: number, assigned: number }> {
        console.log(`\n🔄 Applying rule ${ruleId} to unassigned leads for organization ${organizationId}`);

        try {
            // Find unassigned housing leads
            // Check for both 'housing.com' and 'Housing.com'
            const { data: unassignedLeads, error } = await supabase
                .from('leads')
                .select('id, full_name, created_at')
                .eq('organization_id', organizationId)
                .is('assigned_to', null)
                .or('lead_source.eq.housing.com,lead_source.eq.Housing.com')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('❌ Error finding unassigned leads:', error);
                throw error;
            }

            if (!unassignedLeads || unassignedLeads.length === 0) {
                console.log('ℹ️  No unassigned Housing.com leads found.');
                return { processed: 0, assigned: 0 };
            }

            console.log(`📋 Found ${unassignedLeads.length} unassigned leads. Starting assignment...`);

            let assignedCount = 0;
            const { AssignmentService } = await import('./assignmentService.js');

            for (const lead of unassignedLeads) {
                // Assign using the rule
                const assignedAgentId = await AssignmentService.assignLeadToRule(
                    lead,
                    organizationId,
                    ruleId
                );

                if (assignedAgentId) {
                    // Update lead with assigned agent
                    const { error: updateError } = await supabase
                        .from('leads')
                        .update({ assigned_to: assignedAgentId })
                        .eq('id', lead.id);

                    if (updateError) {
                        console.error(`❌ Failed to update lead ${lead.id}:`, updateError.message);
                    } else {
                        assignedCount++;

                        // Create timeline event for late assignment
                        try {
                            // Fetch agent name for timeline
                            const { data: agentData } = await supabase
                                .from('users')
                                .select('name')
                                .eq('id', assignedAgentId)
                                .single();

                            const agentName = agentData?.name || 'Unknown Agent';

                            await supabase.from('timeline_events').insert({
                                lead_id: lead.id,
                                event_type: 'assignment',
                                event_subtype: 'lead_assigned',
                                title: 'Lead Assigned via Rule',
                                description: `Lead automatically assigned to "${agentName}" by retroactively applied rule`,
                                metadata: {
                                    new_agent: agentName,
                                    new_agent_id: assignedAgentId,
                                    assigned_by: 'system_rule_application',
                                    rule_id: ruleId
                                },
                                agent_id: assignedAgentId,
                                organization_id: organizationId,
                                event_date: new Date().toISOString()
                            });
                        } catch (timelineError) {
                            console.warn('⚠️ Failed to create timeline event:', timelineError);
                        }
                    }
                }
            }

            console.log(`✅ Completed retrospective assignment: ${assignedCount}/${unassignedLeads.length} leads assigned.`);
            return { processed: unassignedLeads.length, assigned: assignedCount };

        } catch (error) {
            console.error('❌ Error in applyRuleToUnassignedLeads:', error);
            throw error;
        }
    }
}

// ============================================================================
// SINGLETON INSTANCE & EXPORT
// ============================================================================

// Export singleton instance
export const housingSyncService = new HousingSyncService();

// Export class for type definitions
export default HousingSyncService;
