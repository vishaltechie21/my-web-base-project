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
   * Check for duplicate leads based on email and mobile number within the same organization
   * Includes 90-day cooldown period to prevent spam
   */
  static async checkForDuplicates(leadData: LeadData): Promise<DuplicateCheckResult> {
    try {
      const { email, phone, mobile, organization_id } = leadData;
      
      // Clean and validate the contact information
      const cleanEmail = email ? LeadValidator.sanitizeString(email.toLowerCase()) : null;
      const cleanPhone = phone ? LeadValidator.cleanPhone(phone) : null;
      const cleanMobile = mobile ? LeadValidator.cleanPhone(mobile) : null;
      
      // If no valid contact information, can't check for duplicates
      if (!cleanEmail && !cleanPhone && !cleanMobile) {
        return {
          isDuplicate: false,
          duplicateType: 'none',
          message: 'No valid contact information provided for duplicate checking'
        };
      }
      
      // Use Supabase client methods instead of RPC
      console.log('🔍 Checking for duplicates with Supabase client methods');
      
      // Calculate 90 days ago timestamp
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
      const ninetyDaysAgoISO = ninetyDaysAgo.toISOString();

      // Check for duplicates using separate queries for better accuracy
      console.log(`🔍 Checking for duplicates:`, {
        email: cleanEmail || 'N/A',
        phone: cleanPhone || 'N/A', 
        mobile: cleanMobile || 'N/A',
        organization: organization_id
      });

      let existingLeads: any[] = [];
      let error: any = null;

      // Check for email duplicates
      if (cleanEmail) {
        console.log('📧 Checking email duplicates...');
        const emailQuery = supabase
          .from('leads')
          .select('id, full_name, email, phone, mobile, created_at, lead_source')
          .gte('created_at', ninetyDaysAgoISO)
          .ilike('email', cleanEmail)
          .order('created_at', { ascending: false })
          .limit(5);

        if (organization_id) {
          emailQuery.eq('organization_id', organization_id);
        }

        const { data: emailDuplicates, error: emailError } = await emailQuery;
        if (emailError) {
          error = emailError;
        } else if (emailDuplicates && emailDuplicates.length > 0) {
          existingLeads = [...existingLeads, ...emailDuplicates];
        }
      }

      // Check for phone duplicates (if no email duplicates found yet)
      if (existingLeads.length === 0 && (cleanPhone || cleanMobile)) {
        console.log('📱 Checking phone duplicates...');
        
        // Build phone query conditions
        const phoneConditions = [];
        if (cleanPhone) {
          phoneConditions.push(`phone.eq.${cleanPhone}`);
        }
        if (cleanMobile) {
          phoneConditions.push(`mobile.eq.${cleanMobile}`);
          // Also check if mobile is stored in phone field
          phoneConditions.push(`phone.eq.${cleanMobile}`);
        }
        
        if (phoneConditions.length > 0) {
          const phoneQuery = supabase
            .from('leads')
            .select('id, full_name, email, phone, mobile, created_at, lead_source')
            .gte('created_at', ninetyDaysAgoISO)
            .or(phoneConditions.join(','))
            .order('created_at', { ascending: false })
            .limit(5);

          if (organization_id) {
            phoneQuery.eq('organization_id', organization_id);
          }

          const { data: phoneDuplicates, error: phoneError } = await phoneQuery;
          if (phoneError) {
            error = phoneError;
          } else if (phoneDuplicates && phoneDuplicates.length > 0) {
            existingLeads = [...existingLeads, ...phoneDuplicates];
          }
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
        
        // Determine the type of duplicate
        let duplicateType: 'email' | 'mobile' | 'both' = 'email';
        if (cleanEmail && (cleanPhone || cleanMobile)) {
          // Check if both email and phone match
          const emailMatches = existingLead?.email && 
            LeadValidator.sanitizeString(existingLead.email.toLowerCase()) === cleanEmail;
          const phoneMatches = (cleanPhone && existingLead?.phone === cleanPhone) ||
            (cleanMobile && existingLead?.mobile === cleanMobile);
          
          if (emailMatches && phoneMatches) {
            duplicateType = 'both';
          } else if (phoneMatches) {
            duplicateType = 'mobile';
          }
        } else if (cleanPhone || cleanMobile) {
          duplicateType = 'mobile';
        }
        
        return {
          isDuplicate: true,
          duplicateType,
          existingLead: existingLead ? {
            id: existingLead.id,
            full_name: existingLead.full_name,
            email: existingLead.email,
            phone: existingLead.phone,
            mobile: existingLead.mobile,
            created_at: existingLead.created_at,
            lead_source: existingLead.lead_source
          } : null,
          message: `Duplicate lead found: ${duplicateType === 'both' ? 'email and mobile' : duplicateType} already exists within the last 90 days`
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
