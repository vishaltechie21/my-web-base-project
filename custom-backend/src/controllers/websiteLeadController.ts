import { Request, Response } from "express";
import { supabase } from "../config/database.js";
import { notifyNewLeadToOrganization } from "../services/notificationService.js";
import { LeadValidator } from "../utils/leadUtils.js";
import { RoundRobinService } from "../services/roundRobinService.js";

export class WebsiteLeadController {

  /**
   * Create website lead using organization token
   */
  static async createWebsiteLeadByToken(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      const {
        name,
        phone,
        email,
        subject,
        message,
        areaInYards,
        location,
        lead_source,
        // Additional fields for better lead tracking
        subsource,
        project_interested,
        date,
        time,
        number_of_visitor,
        city,
        state,
        country,
        postal_code,
        company,
        title,
        industry,
        website,
        mobile,
        secondary_email,
        first_name,
        last_name,
        full_name,
        street,
        fax,
        skype_id,
        twitter,
        web_page,
        salutation,
        priority,
        private: isPrivate,
        email_opt_out,
        date_of_birth,
        currency,
        activity_time,
        ad_platform,
        ad_campaign_id,
        ad_lead_id,
        ad_keyword,
        ad_network,
        ad_device,
        ad_click_id,
        utm_source,
        utm_medium,
        utm_campaign,
        utm_term,
        utm_content,
        status
      } = req.body;

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      const id =
        lead_source +
        "_" +
        Date.now() +
        "_" +
        Math.random().toString(36).substring(2, 11);

      console.log("📥 Website lead payload:", req.body);
      console.log("🏢 Organization:", organization.name);

      // Check for duplicate leads before inserting
      const duplicateCheckData = {
        email: email,
        phone: phone,
        mobile: mobile,
        organization_id: organization.id
      };

      const duplicateValidation = await LeadValidator.validateLeadCreation(duplicateCheckData, 'reject');
      
      if (!duplicateValidation.isValid) {
        console.log("🚫 Duplicate lead detected:", duplicateValidation.reason);
        res.status(409).json({ 
          error: 'Duplicate lead detected',
          message: duplicateValidation.reason,
          duplicateType: duplicateValidation.duplicateResult?.duplicateType,
          existingLead: duplicateValidation.duplicateResult?.existingLead
        });
        return;
      }

      console.log("✅ No duplicate found, proceeding with lead creation");

      const { data, error } = await supabase
        .from("leads")
        .insert({
          id: id,
          // Basic contact information
          full_name: name || full_name,
          first_name: first_name,
          last_name: last_name,
          phone: phone,
          mobile: mobile,
          email: email,
          secondary_email: secondary_email,
          // Form-specific fields
          subject: subject,
          message: message,
          area_in_yards: areaInYards,
          location: location,
          // Lead source tracking
          lead_source: lead_source ?? 'Website',
          subsource: subsource,
          // Project and visit details
          project_interested: project_interested,
          date: date,
          time: time,
          number_of_visitor: number_of_visitor,
          // Address information
          street: street,
          city: city,
          state: state,
          postal_code: postal_code,
          country: country,
          // Business information
          company: company,
          title: title,
          industry: industry,
          website: website,
          web_page: web_page,
          // Additional contact methods
          fax: fax,
          skype_id: skype_id,
          twitter: twitter,
          // Personal information
          salutation: salutation,
          date_of_birth: date_of_birth,
          // Lead management
          priority: priority,
          private: isPrivate,
          email_opt_out: email_opt_out,
          status: status,
          currency: currency,
          activity_time: activity_time,
          // Ad platform tracking
          ad_platform: ad_platform,
          ad_campaign_id: ad_campaign_id,
          ad_lead_id: ad_lead_id,
          ad_keyword: ad_keyword,
          ad_network: ad_network,
          ad_device: ad_device,
          ad_click_id: ad_click_id,
          // UTM tracking
          utm_source: utm_source,
          utm_medium: utm_medium,
          utm_campaign: utm_campaign,
          utm_term: utm_term,
          utm_content: utm_content,
          // Organization assignment
          organization_id: organization.id,
          assigned_to: null,
        })
        .select()
        .single();

      if (error) {
        console.error("❌ Supabase insert error:", error);
        res.status(500).json({ error: error.message });
        return;
      }

      // Send notification for new lead creation
      if (data) {
        const leadName = data.full_name || `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Unknown Lead';
        
        await notifyNewLeadToOrganization({
          leadId: data.id,
          leadName: leadName,
          leadSource: data.lead_source || 'Website',
          organizationId: organization.id,
          organizationName: organization.name,
          leadEmail: data.email,
          leadPhone: data.phone,
          leadCompany: data.company
        });

        // Apply Round Robin assignment
        try {
          const assignmentResult = await RoundRobinService.assignLeadRoundRobin(data.id, organization.id);
          
          if (assignmentResult.success) {
            console.log(`🎯 Lead automatically assigned to: ${assignmentResult.assignedToName}`);
          } else {
            console.log(`⚠️ Auto-assignment failed: ${assignmentResult.message}`);
          }
        } catch (assignmentError) {
          console.error('❌ Auto-assignment error:', assignmentError);
          // Don't fail the lead creation if assignment fails
        }
      }

      res.json(data);
    } catch (err: any) {
      console.error("💥 createWebsiteLeadByToken unexpected error:", err);
      res.status(500).json({ error: err?.message || "Internal server error" });
    }
  }

  static async createWebsiteLead(req: Request, res: Response): Promise<void> {
    try {
      const {
        name,
        phone,
        email,
        subject,
        message,
        areaInYards,
        location,
        lead_source,
        // Additional fields for better lead tracking
        subsource,
        project_interested,
        date,
        time,
        number_of_visitor,
        city,
        state,
        country,
        postal_code,
        company,
        title,
        industry,
        website,
        mobile,
        secondary_email,
        first_name,
        last_name,
        full_name,
        street,
        fax,
        skype_id,
        twitter,
        web_page,
        salutation,
        priority,
        private: isPrivate,
        email_opt_out,
        date_of_birth,
        currency,
        activity_time,
        ad_platform,
        ad_campaign_id,
        ad_lead_id,
        ad_keyword,
        ad_network,
        ad_device,
        ad_click_id,
        utm_source,
        utm_medium,
        utm_campaign,
        utm_term,
        utm_content,
        status
      } = req.body;

      const id =
        lead_source +
        "_" +
        Date.now() +
        "_" +
        Math.random().toString(36).substring(2, 11);

      console.log("📥 Website lead payload:", req.body);

      // Check for duplicate leads before inserting
      const duplicateCheckData = {
        email: email,
        phone: phone,
        mobile: mobile,
        organization_id: null // This method doesn't have organization context
      };

      const duplicateValidation = await LeadValidator.validateLeadCreation(duplicateCheckData, 'reject');
      
      if (!duplicateValidation.isValid) {
        console.log("🚫 Duplicate lead detected:", duplicateValidation.reason);
        res.status(409).json({ 
          error: 'Duplicate lead detected',
          message: duplicateValidation.reason,
          duplicateType: duplicateValidation.duplicateResult?.duplicateType,
          existingLead: duplicateValidation.duplicateResult?.existingLead
        });
        return;
      }

      console.log("✅ No duplicate found, proceeding with lead creation");

      const { data, error } = await supabase
        .from("leads")
        .insert({
          id: id,
          // Basic contact information
          full_name: name || full_name,
          first_name: first_name,
          last_name: last_name,
          phone: phone,
          mobile: mobile,
          email: email,
          secondary_email: secondary_email,
          // Form-specific fields
          subject: subject,
          message: message,
          area_in_yards: areaInYards,
          location: location,
          // Lead source tracking
          lead_source: lead_source ?? 'Website',
          subsource: subsource,
          // Project and visit details
          project_interested: project_interested,
          date: date,
          time: time,
          number_of_visitor: number_of_visitor,
          // Address information
          street: street,
          city: city,
          state: state,
          postal_code: postal_code,
          country: country,
          // Business information
          company: company,
          title: title,
          industry: industry,
          website: website,
          web_page: web_page,
          // Additional contact methods
          fax: fax,
          skype_id: skype_id,
          twitter: twitter,
          // Personal information
          salutation: salutation,
          date_of_birth: date_of_birth,
          // Lead management
          priority: priority,
          private: isPrivate,
          email_opt_out: email_opt_out,
          status: status,
          currency: currency,
          activity_time: activity_time,
          // Ad platform tracking
          ad_platform: ad_platform,
          ad_campaign_id: ad_campaign_id,
          ad_lead_id: ad_lead_id,
          ad_keyword: ad_keyword,
          ad_network: ad_network,
          ad_device: ad_device,
          ad_click_id: ad_click_id,
          // UTM tracking
          utm_source: utm_source,
          utm_medium: utm_medium,
          utm_campaign: utm_campaign,
          utm_term: utm_term,
          utm_content: utm_content,
          // Organization assignment
          organization_id: req.body.organization_id || null,
          assigned_to: null,
        })
        .select()
        .single();

      if (error) {
        console.error("❌ Supabase insert error:", error);
        res.status(500).json({ error: error.message });
        return;
      }

      res.json(data);
    } catch (err: any) {
      console.error("💥 createWebsiteLead unexpected error:", err);
      res.status(500).json({ error: err?.message || "Internal server error" });
    }
  }
}
