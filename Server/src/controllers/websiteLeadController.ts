import { Request, Response } from "express";
import { supabase } from "../config/database.js";
[{
	"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadsService.ts",
	"owner": "typescript",
	"code": "2345",
	"severity": 8,
	"message": "Argument of type 'Record<string, unknown>[]' is not assignable to parameter of type 'LeadRecord[]'.\n  Type 'Record<string, unknown>' is not assignable to type 'LeadRecord'.\n    Property 'id' is missing in type 'Record<string, unknown>' but required in type '{ id: string; phone?: string | null; mobile?: string | null; organization_id?: string | null; lead_source?: string | null; enquiry_count?: number | null; created_at?: string; }'.",
	"source": "ts",
	"startLineNumber": 83,
	"startColumn": 7,
	"endLineNumber": 83,
	"endColumn": 48,
	"relatedInformation": [
		{
			"startLineNumber": 5,
			"startColumn": 3,
			"endLineNumber": 5,
			"endColumn": 5,
			"message": "'id' is declared here.",
			"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadSourceTrackingService.ts"
		}
	],
	"origin": "extHost1",
	"extensionID": "vscode.typescript-language-features"
},{
	"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadsService.ts",
	"owner": "typescript",
	"code": "2345",
	"severity": 8,
	"message": "Argument of type 'Record<string, unknown>' is not assignable to parameter of type 'LeadRecord'.\n  Property 'id' is missing in type 'Record<string, unknown>' but required in type '{ id: string; phone?: string | null; mobile?: string | null; organization_id?: string | null; lead_source?: string | null; enquiry_count?: number | null; created_at?: string; }'.",
	"source": "ts",
	"startLineNumber": 102,
	"startColumn": 59,
	"endLineNumber": 102,
	"endColumn": 102,
	"relatedInformation": [
		{
			"startLineNumber": 5,
			"startColumn": 3,
			"endLineNumber": 5,
			"endColumn": 5,
			"message": "'id' is declared here.",
			"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadSourceTrackingService.ts"
		}
	],
	"origin": "extHost1",
	"extensionID": "vscode.typescript-language-features"
},{
	"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadsService.ts",
	"owner": "typescript",
	"code": "2345",
	"severity": 8,
	"message": "Argument of type '{ enquiry_count: number; }' is not assignable to parameter of type 'LeadRecord'.\n  Property 'id' is missing in type '{ enquiry_count: number; }' but required in type '{ id: string; phone?: string | null; mobile?: string | null; organization_id?: string | null; lead_source?: string | null; enquiry_count?: number | null; created_at?: string; }'.",
	"source": "ts",
	"startLineNumber": 316,
	"startColumn": 81,
	"endLineNumber": 319,
	"endColumn": 8,
	"relatedInformation": [
		{
			"startLineNumber": 5,
			"startColumn": 3,
			"endLineNumber": 5,
			"endColumn": 5,
			"message": "'id' is declared here.",
			"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadSourceTrackingService.ts"
		}
	],
	"origin": "extHost1",
	"extensionID": "vscode.typescript-language-features"
},{
	"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadsService.ts",
	"owner": "typescript",
	"code": "2345",
	"severity": 8,
	"message": "Argument of type 'Record<string, unknown>' is not assignable to parameter of type 'LeadRecord'.\n  Property 'id' is missing in type 'Record<string, unknown>' but required in type '{ id: string; phone?: string | null; mobile?: string | null; organization_id?: string | null; lead_source?: string | null; enquiry_count?: number | null; created_at?: string; }'.",
	"source": "ts",
	"startLineNumber": 357,
	"startColumn": 59,
	"endLineNumber": 357,
	"endColumn": 90,
	"relatedInformation": [
		{
			"startLineNumber": 5,
			"startColumn": 3,
			"endLineNumber": 5,
			"endColumn": 5,
			"message": "'id' is declared here.",
			"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadSourceTrackingService.ts"
		}
	],
	"origin": "extHost1",
	"extensionID": "vscode.typescript-language-features"
},{
	"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadsService.ts",
	"owner": "typescript",
	"code": "18047",
	"severity": 8,
	"message": "'lead' is possibly 'null'.",
	"source": "ts",
	"startLineNumber": 575,
	"startColumn": 9,
	"endLineNumber": 575,
	"endColumn": 13,
	"origin": "extHost1",
	"extensionID": "vscode.typescript-language-features"
},{
	"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadsService.ts",
	"owner": "typescript",
	"code": "18047",
	"severity": 8,
	"message": "'lead' is possibly 'null'.",
	"source": "ts",
	"startLineNumber": 594,
	"startColumn": 24,
	"endLineNumber": 594,
	"endColumn": 28,
	"origin": "extHost1",
	"extensionID": "vscode.typescript-language-features"
},{
	"resource": "/d:/Office/Maxpine_CRM/Server/src/services/leadsService.ts",
	"owner": "typescript",
	"code": "18047",
	"severity": 8,
	"message": "'lead' is possibly 'null'.",
	"source": "ts",
	"startLineNumber": 595,
	"startColumn": 17,
	"endLineNumber": 595,
	"endColumn": 21,
	"origin": "extHost1",
	"extensionID": "vscode.typescript-language-features"
}]import { notifyAgentOfAssignment } from "../services/notificationService.js";
import { LeadValidator } from "../utils/leadUtils.js";
import { LeadSourceTrackingService } from "../services/leadSourceTrackingService.js";

export class WebsiteLeadController {
  static async createWebsiteLeadByToken(
    req: Request,
    res: Response,
  ): Promise<void> {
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
        status,
      } = req.body;

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from("users")
        .select("id, name, role")
        .eq("organization_token", organizationToken)
        .eq("role", "organization")
        .single();

      if (orgError || !organization) {
        console.error(
          "❌ Organization not found for token:",
          organizationToken,
        );
        res.status(404).json({ error: "Organization not found" });
        return;
      }

      // Fetch website configuration to get rule_id and source_type FIRST
      // This must happen before duplicate check so job_application requests skip lead validation
      let websiteRuleId: string | null = null;
      let websiteSourceType: string = "lead";

      if (!web_page) {
      } else {
        try {
          // Normalize the incoming web_page URL
          const normalizedReceivedUrl = normalizeUrl(web_page);

          // Get all active websites for this organization (including source_type)
          let allWebsites: any[] | null = null;
          let websitesError: any = null;

          const { data: fetchWebsites, error: fetchError } = await supabase
            .from("websites")
            .select("id, website_name, website_url, rule_id, source_type")
            .eq("organization_id", organization.id)
            .eq("is_active", true);

          allWebsites = fetchWebsites;
          websitesError = fetchError;

          if (websitesError) {
            // Fallback if source_type column is missing (Postgres error 42703)
            if (websitesError.code === "42703") {
              console.warn(
                "⚠️ 'source_type' column does not exist on 'websites' table. Retrying query without it...",
              );
              const { data: retryWebsites, error: retryError } = await supabase
                .from("websites")
                .select("id, website_name, website_url, rule_id")
                .eq("organization_id", organization.id)
                .eq("is_active", true);

              if (retryError) {
                console.error(
                  "❌ Error fetching website configurations (fallback):",
                  retryError,
                );
              } else {
                allWebsites =
                  retryWebsites?.map((w) => ({ ...w, source_type: "lead" })) ||
                  null;
                websitesError = null;
              }
            } else {
              console.error(
                "❌ Error fetching website configurations:",
                websitesError,
              );
            }
          }

          if (allWebsites && allWebsites.length > 0) {
            // Try to find a match using URL normalization
            const matchingWebsite = allWebsites.find((website) => {
              const normalizedConfiguredUrl = normalizeUrl(website.website_url);

              // Check if URLs match using normalization
              return urlsMatch(website.website_url, web_page);
            });

            if (matchingWebsite) {
              websiteSourceType =
                (matchingWebsite as any).source_type || "lead";

              if (matchingWebsite.rule_id) {
                websiteRuleId = matchingWebsite.rule_id;
              } else {
              }
            } else {
            }
          } else {
          }
        } catch (err) {
          console.error("❌ Error looking up website configuration:", err);
        }
      }

      const normalizedLeadSource =
        LeadSourceTrackingService.normalizeSourceName(lead_source, "Website");
      const id =
        normalizedLeadSource +
        "_" +
        Date.now() +
        "_" +
        Math.random().toString(36).substring(2, 11);

      // ── BRANCH: If source_type is 'job_application', create a job application instead of a lead ──
      if (websiteSourceType === "job_application") {
        try {
          const candidateName =
            name ||
            full_name ||
            `${first_name || ""} ${last_name || ""}`.trim() ||
            "Unknown";
          const candidateEmail = email || secondary_email || "";
          const candidatePhone = phone || mobile || "";

          if (!candidateEmail) {
            res
              .status(400)
              .json({ error: "Email is required for job applications" });
            return;
          }

          // Check for duplicate active applications
          const duplicateCheck = await JobApplicationService.checkDuplicate(
            organization.id,
            candidateEmail,
            candidatePhone,
          );

          if (duplicateCheck.isDuplicate) {
            res.status(409).json({
              error: "Duplicate application",
              message:
                "A candidate with this email or phone already has an active application",
              existingApplication: duplicateCheck.existingApplication,
            });
            return;
          }

          let assignedHrId: string | null = null;
          if (websiteRuleId) {
            assignedHrId = await AssignmentService.assignJobApplicationToRule(
              {
                city: city || location || undefined,
                state: state || undefined,
                street: street || undefined,
              },
              organization.id,
              websiteRuleId,
            );
          }
          if (!assignedHrId) {
            assignedHrId = await JobApplicationService.autoAssignToHr(
              organization.id,
            );
          }

          // Create the job application
          const jobApplication = await JobApplicationService.createFromWebhook(
            {
              organization_id: organization.id,
              candidate_name: candidateName,
              candidate_email: candidateEmail,
              candidate_phone: candidatePhone || undefined,
              position_applied: subject || title || undefined,
              source: lead_source || subsource || "Career Page",
              web_page: web_page,
            },
            assignedHrId,
          );

          // Seed default recruitment stages if not already done
          await JobApplicationService.seedDefaultStages(organization.id);

          res.status(201).json({
            success: true,
            type: "job_application",
            data: jobApplication,
            assigned_to: assignedHrId,
          });
          return;
        } catch (jobAppErr: unknown) {
          console.error(
            "❌ Error creating job application from webhook:",
            jobAppErr,
          );
          res.status(500).json({
            error:
              jobAppErr instanceof Error
                ? jobAppErr.message
                : "Failed to create job application",
          });
          return;
        }
      }

      const existingLead =
        await LeadSourceTrackingService.findExistingLeadByPhone({
          organizationId: organization.id,
          phone: typeof phone === "string" ? phone : null,
          mobile: typeof mobile === "string" ? mobile : null,
        });

      if (existingLead) {
        const nextCount =
          await LeadSourceTrackingService.incrementLeadEnquiryCount(
            existingLead.id,
            existingLead.enquiry_count as number | null | undefined,
          );
        await LeadSourceTrackingService.incrementSourceTracking(
          existingLead.id,
          normalizedLeadSource,
        );

        const hydratedExistingLead =
          await LeadSourceTrackingService.attachTrackingToLead({
            ...existingLead,
            enquiry_count: nextCount,
          });
        res.status(200).json(hydratedExistingLead);
        return;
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
          lead_source: normalizedLeadSource,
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

      await LeadSourceTrackingService.createInitialTracking(
        data.id,
        normalizedLeadSource,
        data.created_at,
      );

      // Assign lead to rule if website configuration was found
      let assignedUserId: string | null = null;
      if (websiteRuleId && data) {
        try {
          assignedUserId = await AssignmentService.assignLeadToRule(
            data,
            organization.id,
            websiteRuleId,
          );

          if (assignedUserId) {
            // Update the lead with assigned user
            const { error: updateError } = await supabase
              .from("leads")
              .update({ assigned_to: assignedUserId })
              .eq("id", data.id);

            if (updateError) {
              console.error(
                "❌ Failed to update lead with assigned user:",
                updateError,
              );
            } else {
              // Update data object to reflect assignment
              data.assigned_to = assignedUserId;
              // Notify the assigned agent so they receive email/push/in-app alerts
              try {
                await notifyAgentOfAssignment({
                  agentId: assignedUserId,
                  leadId: data.id,
                  leadName:
                    data.full_name ||
                    `${data.first_name || ""} ${data.last_name || ""}`.trim() ||
                    "New Lead",
                  organizationId: organization.id,
                  organizationName: organization.name,
                  leadEmail: data.email || null,
                  leadPhone: data.phone || null,
                  leadCompany: data.company || null,
                });
              } catch (notifyErr) {
                console.error("❌ Error notifying assigned agent:", notifyErr);
              }
            }
          } else {
          }
        } catch (assignError) {
          console.error("❌ Error in assignment process:", assignError);
          console.error("   Lead ID:", data.id);
          console.error("   Organization ID:", organization.id);
          console.error("   Rule ID:", websiteRuleId);
        }
      } else {
        if (!websiteRuleId) {
        }
        if (!data) {
        }
      }

      // Send notification for new lead creation
      if (data) {
        const leadName =
          data.full_name ||
          `${data.first_name || ""} ${data.last_name || ""}`.trim() ||
          "Unknown Lead";

        await notifyNewLeadToOrganization({
          leadId: data.id,
          leadName: leadName,
          leadSource: data.lead_source || normalizedLeadSource,
          organizationId: organization.id,
          organizationName: organization.name,
          leadEmail: data.email,
          leadPhone: data.phone,
          leadCompany: data.company,
        });

        // Create timeline event for lead creation
        try {
          const finalAssignedTo = data.assigned_to || assignedUserId || null;
          const timelineEventData = {
            lead_id: data.id,
            event_type: "assignment" as const,
            event_subtype: "lead_assigned" as const,
            title: finalAssignedTo ? "Lead Created & Assigned" : "Lead Created",
            description: `New lead "${leadName}" was created from website${finalAssignedTo ? ` and assigned to agent` : ""}${data.company ? ` from ${data.company}` : ""}${data.lead_source ? ` via ${data.lead_source}` : ""}`,
            metadata: {
              created_via: "website",
              assigned_to: finalAssignedTo,
              lead_source: data.lead_source || normalizedLeadSource,
              company: data.company || null,
              email: data.email || null,
              phone: data.phone || null,
              web_page: data.web_page || null,
            },
            priority: "normal" as const,
            is_private: false,
            event_date: new Date().toISOString(),
            // Use assigned_to if available, otherwise use organization.id as agent_id
            agent_id: finalAssignedTo || organization.id,
            organization_id: organization.id,
          };

          const { error: timelineError } = await supabase
            .from("timeline_events")
            .insert(timelineEventData);

          if (timelineError) {
            console.error(
              "❌ Failed to create timeline event for website lead:",
              timelineError,
            );
            // Don't fail the request if timeline creation fails
          } else {
          }
        } catch (timelineErr) {
          console.error("❌ Error creating timeline event:", timelineErr);
          // Don't fail the request if timeline creation fails
        }
      }

      const hydratedLead = await LeadSourceTrackingService.attachTrackingToLead(
        data as Record<string, unknown>,
      );
      res.status(201).json(hydratedLead);
    } catch (err: unknown) {
      console.error("💥 createWebsiteLeadByToken unexpected error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Internal server error",
      });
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
        status,
      } = req.body;

      const normalizedLeadSource =
        LeadSourceTrackingService.normalizeSourceName(lead_source, "Website");
      const id =
        normalizedLeadSource +
        "_" +
        Date.now() +
        "_" +
        Math.random().toString(36).substring(2, 11);

      const organizationId = req.body.organization_id || null;
      const existingLead =
        await LeadSourceTrackingService.findExistingLeadByPhone({
          organizationId,
          phone: typeof phone === "string" ? phone : null,
          mobile: typeof mobile === "string" ? mobile : null,
        });

      if (existingLead) {
        const nextCount =
          await LeadSourceTrackingService.incrementLeadEnquiryCount(
            existingLead.id,
            existingLead.enquiry_count as number | null | undefined,
          );
        await LeadSourceTrackingService.incrementSourceTracking(
          existingLead.id,
          normalizedLeadSource,
        );

        const hydratedExistingLead =
          await LeadSourceTrackingService.attachTrackingToLead({
            ...existingLead,
            enquiry_count: nextCount,
          });
        res.status(200).json(hydratedExistingLead);
        return;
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
          lead_source: normalizedLeadSource,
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
          organization_id: organizationId,
          assigned_to: null,
        })
        .select()
        .single();

      if (error) {
        console.error("❌ Supabase insert error:", error);
        res.status(500).json({ error: error.message });
        return;
      }

      await LeadSourceTrackingService.createInitialTracking(
        data.id,
        normalizedLeadSource,
        data.created_at,
      );

      // Create timeline event if organization_id is present
      if (data && data.organization_id) {
        try {
          const leadName =
            data.full_name ||
            `${data.first_name || ""} ${data.last_name || ""}`.trim() ||
            "Unknown Lead";

          // Notify organization about the new lead
          await notifyNewLeadToOrganization({
            leadId: data.id,
            leadName: leadName,
            leadSource: data.lead_source || normalizedLeadSource,
            organizationId: data.organization_id,
            organizationName: "Your Organization", // We don't have the name here easily, but the ID is what matters for the room
            leadEmail: data.email,
            leadPhone: data.phone,
            leadCompany: data.company,
          });

          const timelineEventData = {
            lead_id: data.id,
            event_type: "assignment" as const,
            event_subtype: "lead_assigned" as const,
            title: data.assigned_to
              ? "Lead Created & Assigned"
              : "Lead Created",
            description: `New lead "${leadName}" was created from website${data.assigned_to ? ` and assigned to agent` : ""}${data.company ? ` from ${data.company}` : ""}${data.lead_source ? ` via ${data.lead_source}` : ""}`,
            metadata: {
              created_via: "website",
              assigned_to: data.assigned_to || null,
              lead_source: data.lead_source || normalizedLeadSource,
              company: data.company || null,
              email: data.email || null,
              phone: data.phone || null,
              web_page: data.web_page || null,
            },
            priority: "normal" as const,
            is_private: false,
            event_date: new Date().toISOString(),
            // Use assigned_to if available, otherwise use organization_id as agent_id
            agent_id: data.assigned_to || data.organization_id,
            organization_id: data.organization_id,
          };

          const { error: timelineError } = await supabase
            .from("timeline_events")
            .insert(timelineEventData);

          if (timelineError) {
            console.error(
              "❌ Failed to create timeline event for website lead:",
              timelineError,
            );
            // Don't fail the request if timeline creation fails
          } else {
          }
        } catch (timelineErr) {
          console.error("❌ Error creating timeline event:", timelineErr);
          // Don't fail the request if timeline creation fails
        }
      }

      const hydratedLead = await LeadSourceTrackingService.attachTrackingToLead(
        data as Record<string, unknown>,
      );
      res.status(201).json(hydratedLead);
    } catch (err: unknown) {
      console.error("💥 createWebsiteLead unexpected error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Internal server error",
      });
    }
  }
}
