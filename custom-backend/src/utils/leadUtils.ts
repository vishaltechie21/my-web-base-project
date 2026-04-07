import { GoogleAdsLead } from '../types/googleAds.js';
import { MetaAdsLead } from '../types/metaAds.js';
import { Lead } from '../types/database.js';
import { DuplicateLeadService, type DuplicateCheckResult, type LeadData } from '../services/duplicateLeadService.js';

export class LeadValidator {
  static validateEmail(email: string | null | undefined): boolean {
    if (!email) return false;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  static validatePhone(phone: string | null | undefined): boolean {
    if (!phone) return false;
    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length >= 10 && cleaned.length <= 15;
  }

  /**
   * Clean and normalize phone number for duplicate checking
   * Handles Indian phone number formats:
   * - +919876543210 -> 9876543210
   * - 919876543210 -> 9876543210
   * - 09876543210 -> 9876543210
   * - 9876543210 -> 9876543210
   */
  static cleanPhone(phone: string | null | undefined): string | null {
    if (!phone) return null;

    // Remove all non-digit characters
    let cleaned = phone.replace(/\D/g, '');

    if (!cleaned || cleaned.length === 0) return null;

    // Handle Indian phone numbers (country code 91)
    // If number starts with 91 and has 12 digits, remove country code
    if (cleaned.startsWith('91') && cleaned.length === 12) {
      cleaned = cleaned.substring(2);
    }

    // Remove leading 0 if present (for numbers like 09876543210)
    if (cleaned.startsWith('0') && cleaned.length > 10) {
      cleaned = cleaned.substring(1);
    }

    // Ensure we always take the last 10 digits for uniqueness check
    if (cleaned.length > 10) {
      cleaned = cleaned.substring(cleaned.length - 10);
    }

    // Return null if number is too short (less than 10 digits)
    if (cleaned.length < 10) {
      return null;
    }

    return cleaned;
  }

  static validateRequired(field: string | null | undefined): boolean {
    return field !== null && field !== undefined && field !== '';
  }

  static sanitizeString(str: string | null | undefined): string | null {
    if (!str) return null;
    return str.trim().replace(/[<>]/g, '');
  }

  static generateLeadId(): string {
    return `google_ads_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  static generateMetaLeadId(): string {
    return `meta_ads_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * Check for duplicate leads before creating a new one
   */
  static async checkForDuplicates(leadData: LeadData): Promise<DuplicateCheckResult> {
    return await DuplicateLeadService.checkForDuplicates(leadData);
  }

  /**
   * Validate if a lead should be created based on duplicate policy
   */
  static async validateLeadCreation(leadData: LeadData, duplicatePolicy: 'reject' | 'allow' | 'update' = 'reject'): Promise<{
    isValid: boolean;
    reason: string;
    duplicateResult?: DuplicateCheckResult;
  }> {
    const result = await DuplicateLeadService.shouldCreateLead(leadData, duplicatePolicy);
    return {
      isValid: result.shouldCreate,
      reason: result.reason,
      ...(result.duplicateResult !== undefined && { duplicateResult: result.duplicateResult })
    };
  }

  /**
   * Normalize email for duplicate checking
   */
  static normalizeEmail(email: string | null | undefined): string | null {
    if (!email) return null;
    return LeadValidator.sanitizeString(email.toLowerCase());
  }

  /**
   * Normalize phone for duplicate checking
   */
  static normalizePhone(phone: string | null | undefined): string | null {
    if (!phone) return null;
    return LeadValidator.cleanPhone(phone);
  }

  /**
   * Check if two phone numbers are the same (considering different formats)
   */
  static arePhonesSame(phone1: string | null | undefined, phone2: string | null | undefined): boolean {
    const normalized1 = LeadValidator.normalizePhone(phone1);
    const normalized2 = LeadValidator.normalizePhone(phone2);

    if (!normalized1 || !normalized2) return false;
    return normalized1 === normalized2;
  }

  /**
   * Check if two emails are the same (case-insensitive)
   */
  static areEmailsSame(email1: string | null | undefined, email2: string | null | undefined): boolean {
    const normalized1 = LeadValidator.normalizeEmail(email1);
    const normalized2 = LeadValidator.normalizeEmail(email2);

    if (!normalized1 || !normalized2) return false;
    return normalized1 === normalized2;
  }
}

export class LeadTransformer {
  static transformGoogleAdsLead(lead: GoogleAdsLead): Partial<Lead> {
    const leadId = LeadValidator.generateLeadId();

    const firstName = this.extractFirstName(lead);
    const lastName = this.extractLastName(lead);
    const email = this.extractEmail(lead);
    const phone = this.extractPhone(lead);
    const company = this.extractCompany(lead);
    const address = this.extractAddress(lead);

    const leadData: Partial<Lead> = {
      id: leadId,
      first_name: firstName,
      last_name: lastName,
      full_name: this.buildFullName(firstName, lastName),
      email: email,
      phone: phone,
      mobile: phone,
      company: company,
      title: lead.jobTitle || null,
      website: null,
      street: address.street,
      city: address.city,
      state: address.state,
      postal_code: address.postalCode,
      country: address.country,
      industry: null,
      lead_source: 'Google Ads',
      status: 'Not Contacted',
      priority: 'Normal',
      web_page: null,
      activity_time: new Date().toISOString(),
      currency: lead.conversionCurrency || 'USD',
      private: false,
      email_opt_out: false,
      fax: null,
      secondary_email: email,
      skype_id: null,
      twitter: null,
      salutation: this.determineSalutation(firstName),
      organization_id: null,
      assigned_to: null,
      ad_lead_id: lead.leadId,
      ad_campaign_id: lead.campaignId?.toString(),
      ad_platform: 'google_ads'
    };

    return this.cleanLeadData(leadData);
  }

  static extractFirstName(lead: GoogleAdsLead): string | null {
    if (lead.firstName) return LeadValidator.sanitizeString(lead.firstName);
    return null;
  }

  static extractLastName(lead: GoogleAdsLead): string | null {
    if (lead.lastName) return LeadValidator.sanitizeString(lead.lastName);
    return null;
  }

  static extractEmail(lead: GoogleAdsLead): string | null {
    if (lead.email && LeadValidator.validateEmail(lead.email)) {
      return LeadValidator.sanitizeString(lead.email);
    }
    return null;
  }

  static extractPhone(lead: GoogleAdsLead): string | null {
    if (lead.phone && LeadValidator.validatePhone(lead.phone)) {
      return LeadValidator.cleanPhone(lead.phone);
    }
    return null;
  }

  static extractCompany(lead: GoogleAdsLead): string | null {
    if (lead.company) return LeadValidator.sanitizeString(lead.company);
    return null;
  }

  static extractAddress(lead: GoogleAdsLead): {
    street: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
  } {
    return {
      street: null,
      city: lead.city ? LeadValidator.sanitizeString(lead.city) : null,
      state: null,
      postalCode: lead.postalCode ? LeadValidator.sanitizeString(lead.postalCode) : null,
      country: lead.country ? LeadValidator.sanitizeString(lead.country) : null,
    };
  }

  static buildFullName(firstName: string | null, lastName: string | null): string | null {
    const fullName = `${firstName || ''} ${lastName || ''}`.trim();
    return fullName || null;
  }


  static determineSalutation(firstName: string | null): string | null {
    if (firstName) return 'Mr.';
    return null;
  }

  static transformMetaAdsLead(lead: MetaAdsLead): Partial<Lead> {
    const leadId = LeadValidator.generateMetaLeadId();

    const firstName = lead.firstName || null;
    const lastName = lead.lastName || null;
    const email = lead.email ? LeadValidator.sanitizeString(lead.email) : null;
    const phone = lead.phone ? LeadValidator.cleanPhone(lead.phone) : null;

    const leadData: Partial<Lead> = {
      id: leadId,
      first_name: firstName,
      last_name: lastName,
      full_name: this.buildFullName(firstName, lastName),
      email: email,
      phone: phone,
      mobile: phone,
      company: lead.company ? LeadValidator.sanitizeString(lead.company) : null,
      title: lead.jobTitle || null,
      city: lead.city ? LeadValidator.sanitizeString(lead.city) : null,
      postal_code: lead.postalCode ? LeadValidator.sanitizeString(lead.postalCode) : null,
      country: lead.country ? LeadValidator.sanitizeString(lead.country) : null,
      lead_source: 'Meta Ads Manual Sync',
      ad_platform: 'meta_ads',
      ad_lead_id: lead.leadId,
      ad_campaign_id: lead.campaignId,
      subsource: lead.adNetwork || 'facebook',
      status: 'Not Contacted',
      priority: 'Normal',
      activity_time: new Date().toISOString(),
      currency: lead.conversionCurrency || 'USD',
      private: false,
      organization_id: null,
      assigned_to: null,
      form_data: lead as unknown as Record<string, unknown>,
      form_name: lead.formId || 'Unknown Form',
      description: null
    };

    return this.cleanLeadData(leadData);
  }

  static cleanLeadData(leadData: Partial<Lead>): Partial<Lead> {
    return Object.fromEntries(
      Object.entries(leadData).filter(([, value]) =>
        value !== null && value !== undefined && value !== ''
      )
    ) as Partial<Lead>;
  }
}
