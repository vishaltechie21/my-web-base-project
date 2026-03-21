import { supabase } from '../config/database.js';
import { LeadValidator } from '../utils/leadUtils.js';

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  duplicateType: 'email' | 'mobile' | 'both' | 'none';
  existingLead?: {
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
    mobile: string | null;
    created_at: string;
    lead_source: string | null;
  } | null;
  message?: string;
}

export interface LeadData {
  email?: string | null | undefined;
  phone?: string | null | undefined;
  mobile?: string | null | undefined;
  organization_id?: string | null | undefined;
}

export class DuplicateLeadService {
  /**
   * Check for duplicate leads based on phone/mobile number within the same organization
   * NOTE: Email duplicate checking is disabled - only phone-based duplicates are checked
   * Includes 90-day cooldown period to prevent spam
   */
  static async checkForDuplicates(leadData: LeadData): Promise<DuplicateCheckResult> {
    try {
      const { phone, mobile, organization_id } = leadData;

      // Clean and validate the contact information
      // NOTE: Email duplicate checking is disabled - only phone-based duplicates are checked
      const cleanPhone = phone ? LeadValidator.cleanPhone(phone) : null;
      const cleanMobile = mobile ? LeadValidator.cleanPhone(mobile) : null;

      // If no valid phone information, can't check for duplicates
      if (!cleanPhone && !cleanMobile) {
        return {
          isDuplicate: false,
          duplicateType: 'none',
          message: 'No valid phone information provided for duplicate checking'
        };
      }

      // Use Supabase client methods instead of RPC
      console.log('🔍 Checking for duplicates with Supabase client methods (phone only)');

      // Calculate 90 days ago timestamp
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
      const ninetyDaysAgoISO = ninetyDaysAgo.toISOString();

      // Check for duplicates using phone numbers only
      console.log(`🔍 Checking for phone duplicates:`, {
        phone: cleanPhone || 'N/A',
        mobile: cleanMobile || 'N/A',
        organization: organization_id
      });

      let existingLeads: Array<{ id: string; full_name?: string; email?: string; phone?: string; mobile?: string; created_at?: string; lead_source?: string }> = [];
      let error: { code?: string; message?: string } | null = null;

      // Check for phone duplicates only (email checking removed)
      if (cleanPhone || cleanMobile) {
        console.log('📱 Checking phone duplicates with normalized comparison...');

        // Fetch leads with phone/mobile numbers and normalize for comparison
        // This handles cases where numbers are stored in different formats (0, +91, 91 prefix)
        const phoneQuery = supabase
          .from('leads')
          .select('id, full_name, email, phone, mobile, created_at, lead_source')
          .gte('created_at', ninetyDaysAgoISO)
          .or('phone.not.is.null,mobile.not.is.null')
          .order('created_at', { ascending: false })
          .limit(100); // Get more leads to check for normalized matches

        if (organization_id) {
          phoneQuery.eq('organization_id', organization_id);
        }

        // Construct a targeted query using the last 10 digits of the phone/mobile
        // This avoids missing duplicates that are outside the last 100 leads limit
        const filters = [];

        if (cleanPhone) {
          filters.push(`phone.ilike.%${cleanPhone}`);
          filters.push(`mobile.ilike.%${cleanPhone}`);
        }

        if (cleanMobile && cleanMobile !== cleanPhone) {
          filters.push(`phone.ilike.%${cleanMobile}`);
          filters.push(`mobile.ilike.%${cleanMobile}`);
        }

        if (filters.length > 0) {
          phoneQuery.or(filters.join(','));

          // Debug the query being sent
          console.log(`🔍 Executing targeted duplicate search with filters: ${filters.join(',')}`);

          const { data: phoneLeads, error: phoneError } = await phoneQuery;

          if (phoneError) {
            error = phoneError;
          } else if (phoneLeads && phoneLeads.length > 0) {
            console.log(`✅ Found ${phoneLeads.length} potential duplicates in database by phone match`);

            // Normalize and compare phone numbers again in JS to be absolutely sure
            // (Database ILIKE might match '19315688508' for search '9315688508', which is good, but let's verify)
            const matchingLeads: Array<{ id: string; full_name?: string; email?: string; phone?: string; mobile?: string; created_at?: string; lead_source?: string }> = [];
            for (const lead of phoneLeads) {
              const leadPhoneNormalized = LeadValidator.cleanPhone(lead.phone);
              const leadMobileNormalized = LeadValidator.cleanPhone(lead.mobile);

              // Helper to check match
              const isMatch = (target: string | null, candidate: string | null) => target && candidate && target === candidate;

              if (
                (cleanPhone && (isMatch(cleanPhone, leadPhoneNormalized) || isMatch(cleanPhone, leadMobileNormalized))) ||
                (cleanMobile && (isMatch(cleanMobile, leadPhoneNormalized) || isMatch(cleanMobile, leadMobileNormalized)))
              ) {
                matchingLeads.push(lead);
              }
            }

            if (matchingLeads.length > 0) {
              existingLeads = [...existingLeads, ...matchingLeads];
            } else {
              console.log('⚠️ Database match found but normalized check failed - false positive from ILIKE?');
            }
          } else {
            console.log('✅ No duplicates found in database for this phone number');
          }
        } else {
          console.log('⚠️ No valid phone filters could be constructed');
        }
      }

      if (error) {
        console.error('❌ Error checking for duplicates:', error);
        return {
          isDuplicate: false,
          duplicateType: 'none',
          message: 'Error occurred during duplicate checking'
        };
      }

      if (existingLeads && existingLeads.length > 0) {
        const existingLead = existingLeads[0];

        // Determine the type of duplicate (phone/mobile only, no email checking)
        const duplicateType: 'email' | 'mobile' | 'both' = 'mobile';

        return {
          isDuplicate: true,
          duplicateType,
          existingLead: existingLead ? {
            id: existingLead.id,
            full_name: existingLead.full_name || null,
            email: existingLead.email || null,
            phone: existingLead.phone || null,
            mobile: existingLead.mobile || null,
            created_at: existingLead.created_at || new Date().toISOString(),
            lead_source: existingLead.lead_source || null
          } : null,
          message: `Duplicate lead found: phone number already exists within the last 90 days`
        };
      }

      return {
        isDuplicate: false,
        duplicateType: 'none',
        message: 'No duplicate leads found within the last 90 days'
      };

    } catch (error) {
      console.error('❌ Error in duplicate lead checking:', error);
      return {
        isDuplicate: false,
        duplicateType: 'none',
        message: 'Error occurred during duplicate checking'
      };
    }
  }


  /**
   * Check if a lead should be created based on duplicate rules
   * Includes 90-day cooldown period to prevent spam
   * Returns true if lead should be created, false if it should be rejected
   */
  static async shouldCreateLead(leadData: LeadData, duplicatePolicy: 'reject' | 'allow' | 'update' = 'reject'): Promise<{
    shouldCreate: boolean;
    reason: string;
    duplicateResult?: DuplicateCheckResult;
  }> {
    const duplicateResult = await this.checkForDuplicates(leadData);

    if (!duplicateResult.isDuplicate) {
      return {
        shouldCreate: true,
        reason: 'No duplicates found',
        duplicateResult
      };
    }

    switch (duplicatePolicy) {
      case 'reject':
        return {
          shouldCreate: false,
          reason: `Duplicate lead detected: ${duplicateResult.message}`,
          duplicateResult
        };

      case 'allow':
        return {
          shouldCreate: true,
          reason: `Duplicate lead detected but policy allows creation: ${duplicateResult.message}`,
          duplicateResult
        };

      case 'update':
        // For update policy, we would need additional logic to update the existing lead
        // This is a placeholder for future implementation
        return {
          shouldCreate: false,
          reason: `Duplicate lead detected: ${duplicateResult.message}. Update policy not yet implemented.`,
          duplicateResult
        };

      default:
        return {
          shouldCreate: false,
          reason: `Unknown duplicate policy: ${duplicatePolicy}`,
          duplicateResult
        };
    }
  }

  /**
   * Get duplicate statistics for an organization
   */
  static async getDuplicateStats(organizationId: string): Promise<{
    totalLeads: number;
    duplicateEmails: number;
    duplicatePhones: number;
    duplicateBoth: number;
    recentDuplicates: number;
  }> {
    try {
      console.log(`📊 Getting duplicate statistics for organization: ${organizationId}`);

      // Calculate 90 days ago for recent duplicates
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
      const ninetyDaysAgoISO = ninetyDaysAgo.toISOString();

      // Get total leads count
      const { count: totalLeads, error: totalError } = await supabase
        .from('leads')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId);

      if (totalError) {
        console.error('❌ Error getting total leads count:', totalError);
        throw totalError;
      }

      // Get recent leads for duplicate analysis
      const { data: recentLeads, error: recentError } = await supabase
        .from('leads')
        .select('id, email, phone, mobile, created_at')
        .eq('organization_id', organizationId)
        .gte('created_at', ninetyDaysAgoISO)
        .order('created_at', { ascending: false });

      if (recentError) {
        console.error('❌ Error getting recent leads:', recentError);
        throw recentError;
      }

      // Analyze duplicates in recent leads
      let duplicateEmails = 0;
      let duplicatePhones = 0;
      let duplicateBoth = 0;
      let recentDuplicates = 0;

      if (recentLeads && recentLeads.length > 0) {
        const emailMap = new Map<string, number>();
        const phoneMap = new Map<string, number>();

        // Count email and phone occurrences
        recentLeads.forEach(lead => {
          if (lead.email && typeof lead.email === 'string') {
            const cleanEmail = LeadValidator.sanitizeString(lead.email.toLowerCase());
            if (cleanEmail) {
              emailMap.set(cleanEmail, (emailMap.get(cleanEmail) || 0) + 1);
            }
          }

          if (lead.phone && typeof lead.phone === 'string') {
            const cleanPhone = LeadValidator.cleanPhone(lead.phone);
            if (cleanPhone) {
              phoneMap.set(cleanPhone, (phoneMap.get(cleanPhone) || 0) + 1);
            }
          }

          if (lead.mobile && typeof lead.mobile === 'string') {
            const cleanMobile = LeadValidator.cleanPhone(lead.mobile);
            if (cleanMobile) {
              phoneMap.set(cleanMobile, (phoneMap.get(cleanMobile) || 0) + 1);
            }
          }
        });

        // Count duplicates
        emailMap.forEach(count => {
          if (count > 1) {
            duplicateEmails += count - 1; // Subtract 1 because first occurrence is not duplicate
          }
        });

        phoneMap.forEach(count => {
          if (count > 1) {
            duplicatePhones += count - 1;
          }
        });

        // Find leads that have both email and phone duplicates
        recentLeads.forEach(lead => {
          if (lead.email && typeof lead.email === 'string' && (lead.phone || lead.mobile)) {
            const cleanEmail = LeadValidator.sanitizeString(lead.email.toLowerCase());
            const phoneNumber = (lead.phone || lead.mobile) as string;
            const cleanPhone = LeadValidator.cleanPhone(phoneNumber);

            if (cleanEmail && cleanPhone && emailMap.get(cleanEmail)! > 1 && phoneMap.get(cleanPhone)! > 1) {
              duplicateBoth++;
            }
          }
        });

        recentDuplicates = duplicateEmails + duplicatePhones;
      }

      const stats = {
        totalLeads: totalLeads || 0,
        duplicateEmails,
        duplicatePhones,
        duplicateBoth,
        recentDuplicates
      };

      console.log(`✅ Duplicate statistics calculated:`, stats);
      return stats;

    } catch (error) {
      console.error('❌ Error getting duplicate stats:', error);
      return {
        totalLeads: 0,
        duplicateEmails: 0,
        duplicatePhones: 0,
        duplicateBoth: 0,
        recentDuplicates: 0
      };
    }
  }
}
