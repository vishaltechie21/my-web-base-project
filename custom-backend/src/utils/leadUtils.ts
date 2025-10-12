import { GoogleAdsLead } from '../types/googleAds.js';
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
      lead_source: 'Google Ads Webhook',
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

  static cleanLeadData(leadData: Partial<Lead>): Partial<Lead> {
    return Object.fromEntries(
      Object.entries(leadData).filter(([_, value]) => 
        value !== null && value !== undefined && value !== ''
      )
    ) as Partial<Lead>;
  }
}
