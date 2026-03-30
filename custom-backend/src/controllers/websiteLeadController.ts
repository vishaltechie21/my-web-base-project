import { Request, Response } from "express";
import { supabase } from "../config/database.js";
import { notifyNewLeadToOrganization, notifyAgentOfAssignment } from "../services/notificationService.js";
import { LeadValidator } from "../utils/leadUtils.js";
import { AssignmentService } from "../services/assignmentService.js";
import { normalizeUrl, urlsMatch } from "../utils/urlUtils.js";

export class WebsiteLeadController {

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
        // email: email,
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

      // Fetch website configuration to get rule_id if web_page is provided
      let websiteRuleId: string | null = null;
      
      if (!web_page) {
        console.log("ℹ️ No web_page provided, skipping website rule assignment");
      } else {
        console.log("🔍 Looking for website configuration with web_page:", web_page);
        
        try {
          // Normalize the incoming web_page URL
          const normalizedReceivedUrl = normalizeUrl(web_page);
          console.log("   Normalized received URL:", normalizedReceivedUrl);
          
          // Get all active websites for this organization
          const { data: allWebsites, error: websitesError } = await supabase
            .from('websites')
            .select('id, website_name, website_url, rule_id')
            .eq('organization_id', organization.id)
            .eq('is_active', true);

          if (websitesError) {
            console.error("❌ Error fetching website configurations:", websitesError);
          } else if (allWebsites && allWebsites.length > 0) {
            console.log("📋 Available website configurations:", allWebsites.map(w => w.website_url));
            
            // Try to find a match using URL normalization
            const matchingWebsite = allWebsites.find(website => {
              const normalizedConfiguredUrl = normalizeUrl(website.website_url);
              console.log(`   Comparing: "${normalizedReceivedUrl}" with "${normalizedConfiguredUrl}"`);
              
              // Check if URLs match using normalization
              return urlsMatch(website.website_url, web_page);
            });

            if (matchingWebsite) {
              console.log("✅ Found URL match:", {
                received: web_page,
                configured: matchingWebsite.website_url,
                website_name: matchingWebsite.website_name
              });
              
              if (matchingWebsite.rule_id) {
                websiteRuleId = matchingWebsite.rule_id;
                console.log("📋 Found website configuration with rule_id:", websiteRuleId);
              } else {
                console.log("⚠️ Website found but has no rule_id configured");
              }
            } else {
              console.log("❌ No URL match found after checking all websites");
              console.log("   Received URL:", web_page);
              console.log("   Available URLs:", allWebsites.map(w => w.website_url));
            }
          } else {
            console.log("⚠️ No website configurations found for this organization");
          }
        } catch (err) {
          console.error("❌ Error looking up website configuration:", err);
        }
      }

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

      // Assign lead to rule if website configuration was found
      let assignedUserId: string | null = null;
      if (websiteRuleId && data) {
        console.log("🎯 Attempting to assign lead to rule:", websiteRuleId);
        try {
          assignedUserId = await AssignmentService.assignLeadToRule(
            data,
            organization.id,
            websiteRuleId
          );
          
          if (assignedUserId) {
            console.log("✅ Assignment service returned user ID:", assignedUserId);
            
            // Update the lead with assigned user
            const { error: updateError } = await supabase
              .from('leads')
              .update({ assigned_to: assignedUserId })
              .eq('id', data.id);

            if (updateError) {
              console.error("❌ Failed to update lead with assigned user:", updateError);
            } else {
              console.log("✅ Successfully updated lead with assigned user:", assignedUserId);
              // Update data object to reflect assignment
              data.assigned_to = assignedUserId;
              // Notify the assigned agent so they receive email/push/in-app alerts
              try {
                await notifyAgentOfAssignment({
                  agentId: assignedUserId,
                  leadId: data.id,
                  leadName: data.full_name || `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'New Lead',
                  organizationId: organization.id,
                  organizationName: organization.name,
                  leadEmail: data.email || null,
                  leadPhone: data.phone || null,
                  leadCompany: data.company || null
                });
              } catch (notifyErr) {
                console.error('❌ Error notifying assigned agent:', notifyErr);
              }
            }
          } else {
            console.log("⚠️ Assignment service returned null - no agent available for rule:", websiteRuleId);
          }
        } catch (assignError) {
          console.error("❌ Error in assignment process:", assignError);
          console.error("   Lead ID:", data.id);
          console.error("   Organization ID:", organization.id);
          console.error("   Rule ID:", websiteRuleId);
        }
      } else {
        if (!websiteRuleId) {
          console.log("ℹ️ No assignment rule configured for this website");
        }
        if (!data) {
          console.log("⚠️ No lead data available for assignment");
        }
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

        // Create timeline event for lead creation
        try {
          const finalAssignedTo = data.assigned_to || assignedUserId || null;
          const timelineEventData = {
            lead_id: data.id,
            event_type: 'assignment' as const,
            event_subtype: 'lead_assigned' as const,
            title: finalAssignedTo ? 'Lead Created & Assigned' : 'Lead Created',
            description: `New lead "${leadName}" was created from website${finalAssignedTo ? ` and assigned to agent` : ''}${data.company ? ` from ${data.company}` : ''}${data.lead_source ? ` via ${data.lead_source}` : ''}`,
            metadata: {
              created_via: 'website',
              assigned_to: finalAssignedTo,
              lead_source: data.lead_source || 'Website',
              company: data.company || null,
              email: data.email || null,
              phone: data.phone || null,
              web_page: data.web_page || null
            },
            priority: 'normal' as const,
            is_private: false,
            event_date: new Date().toISOString(),
            // Use assigned_to if available, otherwise use organization.id as agent_id
            agent_id: finalAssignedTo || organization.id,
            organization_id: organization.id
          };

          const { error: timelineError } = await supabase
            .from('timeline_events')
            .insert(timelineEventData);

          if (timelineError) {
            console.error('❌ Failed to create timeline event for website lead:', timelineError);
            // Don't fail the request if timeline creation fails
          } else {
            console.log('✅ Timeline event created for website lead:', data.id);
          }
        } catch (timelineErr) {
          console.error('❌ Error creating timeline event:', timelineErr);
          // Don't fail the request if timeline creation fails
        }
      }

      res.json(data);
    } catch (err: unknown) {
      console.error("💥 createWebsiteLeadByToken unexpected error:", err);
      res.status(500).json({ error: err instanceof Error ? err.message : "Internal server error" });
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

      // Create timeline event if organization_id is present
      if (data && data.organization_id) {
        try {
          const leadName = data.full_name || `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Unknown Lead';

          // Notify organization about the new lead
          await notifyNewLeadToOrganization({
            leadId: data.id,
            leadName: leadName,
            leadSource: data.lead_source || 'Website',
            organizationId: data.organization_id,
            organizationName: 'Your Organization', // We don't have the name here easily, but the ID is what matters for the room
            leadEmail: data.email,
            leadPhone: data.phone,
            leadCompany: data.company
          });

          const timelineEventData = {
            lead_id: data.id,
            event_type: 'assignment' as const,
            event_subtype: 'lead_assigned' as const,
            title: data.assigned_to ? 'Lead Created & Assigned' : 'Lead Created',
            description: `New lead "${leadName}" was created from website${data.assigned_to ? ` and assigned to agent` : ''}${data.company ? ` from ${data.company}` : ''}${data.lead_source ? ` via ${data.lead_source}` : ''}`,
            metadata: {
              created_via: 'website',
              assigned_to: data.assigned_to || null,
              lead_source: data.lead_source || 'Website',
              company: data.company || null,
              email: data.email || null,
              phone: data.phone || null,
              web_page: data.web_page || null
            },
            priority: 'normal' as const,
            is_private: false,
            event_date: new Date().toISOString(),
            // Use assigned_to if available, otherwise use organization_id as agent_id
            agent_id: data.assigned_to || data.organization_id,
            organization_id: data.organization_id
          };

          const { error: timelineError } = await supabase
            .from('timeline_events')
            .insert(timelineEventData);

          if (timelineError) {
            console.error('❌ Failed to create timeline event for website lead:', timelineError);
            // Don't fail the request if timeline creation fails
          } else {
            console.log('✅ Timeline event created for website lead:', data.id);
          }
        } catch (timelineErr) {
          console.error('❌ Error creating timeline event:', timelineErr);
          // Don't fail the request if timeline creation fails
        }
      }

      res.json(data);
    } catch (err: unknown) {
      console.error("💥 createWebsiteLead unexpected error:", err);
      res.status(500).json({ error: err instanceof Error ? err.message : "Internal server error" });
    }
  }
}