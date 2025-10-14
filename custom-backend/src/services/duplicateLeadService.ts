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
      
      // If no valid contact information, return no duplicates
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

      // Build query using Supabase client
      let query = supabase
        .from('leads')
        .select('id, full_name, email, phone, mobile, created_at, lead_source')
        .gte('created_at', ninetyDaysAgoISO) // Only check leads from last 90 days
        .order('created_at', { ascending: false })
        .limit(1);
      
      // Add organization filter
      if (organization_id) {
        query = query.eq('organization_id', organization_id);
      }
      
      // Add email condition
      if (cleanEmail) {
        query = query.ilike('email', cleanEmail);
      }
      
      // Add phone conditions
      const phoneOrConditions: string[] = [];
      if (cleanPhone) {
        phoneOrConditions.push(`phone.eq.${cleanPhone}`);
      }
      if (cleanMobile) {
        phoneOrConditions.push(`mobile.eq.${cleanMobile}`);
      }
      
      if (phoneOrConditions.length > 0) {
        query = query.or(phoneOrConditions.join(','));
      }
      
      const { data: existingLeads, error } = await query;
      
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
  }> {
    try {
      // This would require more complex queries to identify duplicates
      // For now, returning basic structure
      return {
        totalLeads: 0,
        duplicateEmails: 0,
        duplicatePhones: 0,
        duplicateBoth: 0
      };
    } catch (error) {
      console.error('❌ Error getting duplicate stats:', error);
      return {
        totalLeads: 0,
        duplicateEmails: 0,
        duplicatePhones: 0,
        duplicateBoth: 0
      };
    }
  }
}
