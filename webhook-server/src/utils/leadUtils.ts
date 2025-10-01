import { GoogleAdsWebhookPayload } from '../types/webhook.js';
import { Lead } from '../types/database.js';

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

  static cleanPhone(phone: string | null | undefined): string | null {
    if (!phone) return null;
    return phone.replace(/\D/g, '');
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
}

export class LeadTransformer {
  static transformGoogleAdsLead(lead: GoogleAdsWebhookPayload): Partial<Lead> {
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
      title: lead.jobTitle || lead.title || null,
      website: lead.website || null,
      street: address.street,
      city: address.city,
      state: address.state,
      postal_code: address.postalCode,
      country: address.country,
      industry: lead.industry || null,
      lead_source: lead.leadSource || 'Google Ads',
      status: this.mapLeadStatus(lead.leadStatus),
      priority: this.mapPriority(lead),
      web_page: lead.website || null,
      activity_time: new Date().toISOString(),
      currency: 'USD',
      private: false,
      email_opt_out: false,
      fax: lead.fax || null,
      secondary_email: lead.email || null,
      skype_id: lead.skypeId || null,
      twitter: lead.twitter || null,
      salutation: this.determineSalutation(firstName),
    };

    return this.cleanLeadData(leadData);
  }

  static extractFirstName(lead: GoogleAdsWebhookPayload): string | null {
    if (lead.firstName) return LeadValidator.sanitizeString(lead.firstName);
    if (lead.fullName) {
      const parts = lead.fullName.split(' ');
      return parts[0] || null;
    }
    return null;
  }

  static extractLastName(lead: GoogleAdsWebhookPayload): string | null {
    if (lead.lastName) return LeadValidator.sanitizeString(lead.lastName);
    if (lead.fullName) {
      const parts = lead.fullName.split(' ');
      return parts.slice(1).join(' ') || null;
    }
    return null;
  }

  static extractEmail(lead: GoogleAdsWebhookPayload): string | null {
    if (lead.email && LeadValidator.validateEmail(lead.email)) {
      return LeadValidator.sanitizeString(lead.email);
    }
    return null;
  }

  static extractPhone(lead: GoogleAdsWebhookPayload): string | null {
    const phone = lead.phone || lead.mobile || lead.workPhone;
    if (phone && LeadValidator.validatePhone(phone)) {
      return LeadValidator.cleanPhone(phone);
    }
    return null;
  }

  static extractCompany(lead: GoogleAdsWebhookPayload): string | null {
    if (lead.company) return LeadValidator.sanitizeString(lead.company);
    return null;
  }

  static extractAddress(lead: GoogleAdsWebhookPayload): {
    street: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
  } {
    return {
      street: lead.address ? LeadValidator.sanitizeString(lead.address) : null,
      city: lead.city ? LeadValidator.sanitizeString(lead.city) : null,
      state: lead.state ? LeadValidator.sanitizeString(lead.state) : null,
      postalCode: lead.postalCode ? LeadValidator.sanitizeString(lead.postalCode) : null,
      country: lead.country ? LeadValidator.sanitizeString(lead.country) : null,
    };
  }

  static buildFullName(firstName: string | null, lastName: string | null): string | null {
    const fullName = `${firstName || ''} ${lastName || ''}`.trim();
    return fullName || null;
  }

  static mapLeadStatus(status: string | null | undefined): string {
    const statusMap: Record<string, string> = {
      'new': 'Not Contacted',
      'contacted': 'Contacted',
      'qualified': 'Qualified',
      'unqualified': 'Unqualified',
      'junk': 'Junk Lead',
      'lost': 'Lost Lead',
    };
    return statusMap[status?.toLowerCase() || ''] || 'Not Contacted';
  }

  static mapPriority(lead: GoogleAdsWebhookPayload): string {
    if (lead.budget && lead.budget.toLowerCase().includes('urgent')) return 'Urgent';
    return 'Normal';
  }

  static determineSalutation(firstName: string | null): string | null {
    if (firstName) return 'Mr.';
    return null;
  }

  static cleanLeadData(leadData: Partial<Lead>): Partial<Lead> {
    return Object.fromEntries(
      Object.entries(leadData).filter(([_, value]) => 
        value !== null && value !== undefined && value !== ''
      )
    ) as Partial<Lead>;
  }
}
