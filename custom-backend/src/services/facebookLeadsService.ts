import axios from 'axios';
import { supabase } from '../config/database.js';
import { MetaConfigService, MetaWebhookConfig } from './metaConfigService.js';
import { DuplicateLeadService, type LeadData } from './duplicateLeadService.js';

export class FacebookLeadsService {
  private baseUrl: string = 'https://graph.facebook.com/v24.0';
  private currentConfig: MetaWebhookConfig | null = null;
  private organizationId: string | null = null;

  // Form IDs and names - will be loaded dynamically from meta_forms table
  private forms: Array<{ id: string; name: string; platform?: string }> = [];

  // Keep formIds array for backward compatibility
  private formIds: string[] = this.forms.map(form => form.id);

  public isRunning: boolean = false;
  private timerInterval: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;
  private countdown: number = 180; // 3 minutes in seconds
  private io: Record<string, unknown> | null = null; // Socket.IO instance

  // Set Socket.IO instance for real-time updates
  setSocketIO(io: Record<string, unknown>): void {
    this.io = io;
  }

  // Set organization ID and load configuration
  async setOrganization(organizationId: string): Promise<void> {
    console.log('\n📋 Loading Meta configuration and forms for organization:', organizationId);

    this.organizationId = organizationId;
    await this.loadConfiguration();
    await this.loadForms();

    // If no forms exist, try to fetch them from Meta API
    if (this.forms.length === 0 && this.currentConfig) {
      console.log('⚠️  No forms found in database. Attempting to fetch from Meta API...');
      try {
        const { MetaFormsService } = await import('./metaFormsService.js');
        const result = await MetaFormsService.fetchAndSaveActiveFormsFromMeta(
          organizationId,
          this.currentConfig.id,
          this.currentConfig.page_id.trim(), // Trim whitespace
          this.currentConfig.page_token,
          (this.currentConfig.platform as 'facebook' | 'instagram') || 'facebook'
        );

        if (result.saved > 0 || result.updated > 0) {
          console.log(`✅ Fetched ${result.fetched} forms: ${result.saved} new, ${result.updated} updated`);
          // Reload forms from database after saving
          await this.loadForms();
        } else if (result.fetched > 0) {
          console.log(`✅ Fetched ${result.fetched} forms (already existed in database)`);
          // Reload forms from database
          await this.loadForms();
        } else {
          console.log('⚠️  No active forms found on Meta API');
        }
      } catch (error) {
        console.error('❌ Error fetching forms from Meta API:', error);
      }
    }

    console.log(`✅ Meta service initialized with ${this.forms.length} active forms`);
    if (this.forms.length > 0) {
      console.log('📊 Active Forms List:');
      this.forms.forEach((form, index) => {
        console.log(`   ${index + 1}. ${form.name} - ID: ${form.id}`);
      });

      // Webhooks are always used for real-time lead delivery (polling removed)
      console.log(`⚡ REAL-TIME MODE: Using webhooks for instant lead delivery`);
      console.log(`📍 Webhook endpoint: POST /webhook/facebook-leadgen`);
      console.log(`🎯 Leads will be delivered instantly (0.1-2 seconds)`);
      console.log(`💡 Configure webhook URL in Meta Developer Console`);
    }
    console.log('');
  }

  // Load Meta configuration from database
  private async loadConfiguration(): Promise<void> {
    if (!this.organizationId) {
      throw new Error('Organization ID is required');
    }

    try {
      this.currentConfig = await MetaConfigService.getConfigByOrganization(this.organizationId);
      if (!this.currentConfig) {
        throw new Error(`No Meta configuration found for organization ${this.organizationId}`);
      }
      console.log(`✅ Loaded Meta configuration for organization ${this.organizationId}`);
    } catch (error) {
      console.error('❌ Failed to load Meta configuration:', error);
      throw error;
    }
  }

  // Load forms from database
  private async loadForms(): Promise<void> {
    if (!this.organizationId || !this.currentConfig) {
      throw new Error('Organization ID and Config are required');
    }

    try {
      console.log(`\n📡 Loading ACTIVE forms from database...`);

      // Fetch forms from database for this organization (no status/platform dependency)
      const { data, error } = await supabase
        .from('meta_forms')
        .select('form_id, form_name')
        .eq('organization_id', this.organizationId)
        ;

      if (error) {
        // If table doesn't exist, just use empty array
        console.error('❌ Error loading forms from database:', error);
        this.forms = [];
        this.formIds = [];
        return;
      }

      if (data && data.length > 0) {
        console.log(`\n📋 Found ${data.length} ACTIVE forms in database`);

        // Map database forms to our form structure (default platform to facebook)
        this.forms = data.map((form: Record<string, unknown>) => ({
          id: form.form_id as string,  // This is the leadgen ID
          name: form.form_name as string,
          platform: 'facebook'
        }));

        this.formIds = this.forms.map(form => form.id);

        console.log(`\n✅ Successfully loaded ${this.forms.length} ACTIVE forms (leadgen IDs):`);
        console.log(`📊 Active Forms (Leadgen IDs):`);
        this.forms.forEach((form, index) => {
          console.log(`   ${index + 1}. ${form.name} (Leadgen ID: ${form.id})`);
        });
      } else {
        console.log(`\n⚠️  No forms found in database`);
        this.forms = [];
        this.formIds = [];
      }
    } catch (error: unknown) {
      console.error('❌ Failed to load forms from database:', error);
      this.forms = [];
      this.formIds = [];
    }
  }

  // Get current page access token
  private getPageAccessToken(): string {
    if (!this.currentConfig) {
      throw new Error('Meta configuration not loaded. Call setOrganization() first.');
    }

    const token = this.currentConfig.page_token;
    if (!token || token.trim().length === 0) {
      throw new Error('Page access token is empty in meta_webhook_config table');
    }

    // Debug log (masked token)
    const maskedToken = token.length > 20
      ? `${token.substring(0, 10)}...${token.substring(token.length - 5)}`
      : 'Token too short';
    console.log(`🔑 Using page access token: ${maskedToken}`);

    return token.trim();
  }

  // Get current page ID
  private getPageId(): string {
    if (!this.currentConfig) {
      throw new Error('Meta configuration not loaded. Call setOrganization() first.');
    }
    return this.currentConfig.page_id;
  }

  // Emit real-time updates to all connected clients
  private emitUpdate(event: string, data: Record<string, unknown>): void {
    if (this.io && typeof this.io === 'object' && 'emit' in this.io) {
      (this.io as { emit: (event: string, data: Record<string, unknown>) => void }).emit(event, data);
    }
  }

  // Get form name by ID
  private getFormName(formId: string): string {
    const form = this.forms.find(f => f.id === formId);
    return form ? form.name : `Form ${formId}`;
  }

  // Start countdown timer
  startCountdown(): void {
    this.startTime = new Date();
    this.countdown = 5; // 5 seconds instead of 3 minutes for instant leads
    this.isRunning = true;

    console.log('\n' + '='.repeat(80));
    console.log('🚀 STARTING LEADS FETCHING PROCESS');
    console.log('='.repeat(80));
    console.log('⏰ Countdown: 5 seconds (instant leads)');
    console.log('📋 Forms to fetch:');
    this.forms.forEach((form, index) => {
      console.log(`   ${index + 1}. ${form.name} (ID: ${form.id})`);
    });
    console.log('='.repeat(80));

    // Emit countdown started event
    this.emitUpdate('countdown-started', {
      message: 'Leads fetching countdown started (5 seconds)',
      countdown: this.countdown,
      forms: this.forms,
      formIds: this.formIds,
      status: this.getStatus()
    });

    this.timerInterval = setInterval(() => {
      const minutes = Math.floor(this.countdown / 60);
      const seconds = this.countdown % 60;

      process.stdout.write(`\r⏳ Countdown: ${minutes}m ${seconds}s remaining...`);

      // Emit countdown update every second
      this.emitUpdate('countdown-update', {
        countdown: this.countdown,
        minutes: minutes,
        seconds: seconds,
        remaining: `${minutes}m ${seconds}s`
      });

      if (this.countdown <= 0) {
        if (this.timerInterval) {
          clearInterval(this.timerInterval);
          this.timerInterval = null;
        }
        console.log('\n\n🎯 TIME UP! Starting to fetch leads...\n');

        // Emit countdown finished event
        this.emitUpdate('countdown-finished', {
          message: 'Countdown finished, starting to fetch leads',
          status: this.getStatus()
        });

        this.fetchAllLeads();
      }

      this.countdown--;
    }, 1000);
  }

  // Stop countdown
  stopCountdown(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    this.isRunning = false;
    console.log('\n🛑 Countdown stopped');

    // Emit countdown stopped event
    this.emitUpdate('countdown-stopped', {
      message: 'Countdown stopped',
      status: this.getStatus()
    });
  }


  // Get form details from in-memory forms and config
  private async getFormDetails(formId: string): Promise<{ platform: string; form_name: string } | null> {
    try {
      // Find the form from loaded forms
      const form = this.forms.find(f => f.id === formId);

      if (!form) {
        console.error(`❌ Form not found for ${formId}`);
        return null;
      }

      // Get platform from config (not from form)
      const configPlatform = this.currentConfig?.platform || 'facebook';

      return {
        platform: configPlatform,
        form_name: form.name
      };
    } catch (error) {
      console.error('❌ Error in getFormDetails:', error);
      return null;
    }
  }

  // Map field_data to leads table columns
  private mapFieldDataToLeadData(fieldData: Array<Record<string, unknown>>): Record<string, unknown> {
    const mappedData: Record<string, unknown> = {
      full_name: '',
      email: '',
      phone: '',
      city: ''
    };

    if (!fieldData) return mappedData;

    fieldData.forEach((field: Record<string, unknown>) => {
      const fieldValues = field.values as unknown[];
      const value = fieldValues && Array.isArray(fieldValues) && fieldValues.length > 0 ? fieldValues[0] : '';

      switch (field.name) {
        case 'full_name':
          mappedData.full_name = value;
          break;
        case 'email':
          mappedData.email = value;
          break;
        case 'phone_number':
        case 'phone':
          mappedData.phone = value;
          break;
        case 'city':
          mappedData.city = value;
          break;
        default:
          // Store other fields in a generic way or skip
          break;
      }
    });

    return mappedData;
  }

  // Save lead to database with duplicate prevention
  private async saveLeadToDatabase(leadData: Record<string, unknown>, platform: string, formName: string, formId?: string): Promise<boolean> {
    try {
      // Prepare lead data for duplicate checking
      const duplicateCheckData: LeadData = {
        email: typeof leadData.email === 'string' ? leadData.email : null,
        phone: typeof leadData.phone === 'string' ? leadData.phone : null,
        mobile: typeof leadData.phone === 'string' ? leadData.phone : null, // Use phone as mobile for checking
        organization_id: this.organizationId
      };

      console.log(`🔍 Checking for duplicate leads...`);
      console.log(`   Email: ${duplicateCheckData.email || 'N/A'}`);
      console.log(`   Phone: ${duplicateCheckData.phone || 'N/A'}`);
      console.log(`   Organization: ${this.organizationId}`);

      // Check for duplicates with 'reject' policy (prevent duplicates)
      const duplicateCheck = await DuplicateLeadService.shouldCreateLead(
        duplicateCheckData,
        'reject' // Change to 'allow' if you want to allow duplicates
      );

      if (!duplicateCheck.shouldCreate) {
        console.log(`🚫 DUPLICATE LEAD REJECTED: ${duplicateCheck.reason}`);
        console.log(`   Existing Lead: ${duplicateCheck.duplicateResult?.existingLead?.full_name || 'Unknown'}`);
        console.log(`   Created: ${duplicateCheck.duplicateResult?.existingLead?.created_at || 'Unknown'}`);
        console.log(`   Source: ${duplicateCheck.duplicateResult?.existingLead?.lead_source || 'Unknown'}`);

        // Return true to indicate successful processing (even though we rejected it)
        // This prevents the system from treating it as an error
        return true;
      }

      console.log(`✅ No duplicates found - proceeding with lead creation`);

      // Generate a unique lead ID
      const leadId = `meta_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;

      // Clean phone number before saving for consistent duplicate detection
      const rawPhone = (leadData.phone as string) || '';
      const cleanedPhone = rawPhone ? rawPhone.replace(/\D/g, '') : '';

      // Prepare lead object for insertion
      const leadToInsert: Record<string, unknown> = {
        id: leadId,
        full_name: leadData.full_name || '',
        email: leadData.email || '',
        phone: cleanedPhone, // Store cleaned phone number
        city: leadData.city || '',
        lead_source: 'Meta Ads', // Source: Meta Ads
        subsource: platform || 'facebook', // Sub-source: facebook or instagram (from meta_forms table)
        form_name: formName, // Form name: "Skyline Form", "AH Form"
        organization_id: this.organizationId,
        status: 'Not Contacted',
        created_at: new Date().toISOString()
      };

      // Assign lead based on form -> rule mapping if formId is provided
      if (formId && this.organizationId) {
        try {
          // Convert form_id to string explicitly to ensure type matching
          const formIdString = String(formId);
          console.log('🔍 Checking assignment rule for lead (saveLeadToDatabase):', {
            formId: formIdString,
            formIdType: typeof formIdString,
            organizationId: this.organizationId,
            leadId: leadId
          });

          const { MetaFormsService } = await import('./metaFormsService.js');
          const ruleId = await MetaFormsService.getFormAssignmentRuleByFormId(this.organizationId, formIdString);
          console.log('📋 Assignment rule lookup result:', {
            formId: formIdString,
            organizationId: this.organizationId,
            ruleId,
            hasRule: !!ruleId
          });

          if (ruleId) {
            console.log('🔄 Attempting to assign lead to rule:', ruleId);
            const { AssignmentService } = await import('./assignmentService.js');
            const assignedAgentId = await AssignmentService.assignLeadToRule(
              leadToInsert,
              this.organizationId,
              ruleId
            );
            console.log('👤 Assignment result:', {
              ruleId,
              assignedAgentId,
              hasAgent: !!assignedAgentId
            });

            if (assignedAgentId) {
              leadToInsert.assigned_to = assignedAgentId;
              console.log(`🎯 Lead assigned via form rule: ${ruleId} -> agent ${assignedAgentId}`);

              // Validation: Verify assigned_to was set correctly
              console.log('✅ Assignment validation:', {
                assigned_to: leadToInsert.assigned_to,
                assigned_toType: typeof leadToInsert.assigned_to,
                matchesAgentId: leadToInsert.assigned_to === assignedAgentId
              });
            } else {
              console.warn(`⚠️ Rule ${ruleId} found but no agent was assigned. Rule may have no agents configured.`);
            }
          } else {
            console.log(`ℹ️ No assignment rule configured for form ${formIdString}`);
          }
        } catch (assignErr) {
          console.error('❌ Assignment by form rule failed:', assignErr);
          console.error('❌ Error details:', {
            message: assignErr instanceof Error ? assignErr.message : 'Unknown error',
            stack: assignErr instanceof Error ? assignErr.stack : undefined
          });
          // Continue without assignment - don't block lead insertion
        }
      }

      const { data, error } = await supabase
        .from('leads')
        .insert(leadToInsert)
        .select()
        .single();

      if (error) {
        console.error('❌ Error saving lead:', error);
        return false;
      }

      // Post-insert verification: Check if assigned_to was saved correctly
      if (data) {
        const expectedAssignedTo = leadToInsert.assigned_to;
        const actualAssignedTo = data.assigned_to;
        console.log('🔍 Post-insert assignment verification:', {
          expectedAssignedTo,
          actualAssignedTo,
          match: expectedAssignedTo === actualAssignedTo,
          leadId: data.id
        });

        if (expectedAssignedTo && expectedAssignedTo !== actualAssignedTo) {
          console.error('❌ ASSIGNMENT MISMATCH!', {
            expected: expectedAssignedTo,
            actual: actualAssignedTo,
            leadId: data.id
          });
        } else if (actualAssignedTo) {
          console.log(`✅ Assignment verified: Lead assigned to agent ${actualAssignedTo}`);
        }
      }

      // 🕒 Create Timeline Event for Lead Creation
      try {
        const orgUuid = data.organization_id;
        const agentUuid = data.assigned_to || orgUuid;

        if (orgUuid) {
          console.log('🕒 Creating timeline event: Lead Created');
          const timelineEventData = {
            lead_id: data.id,
            organization_id: orgUuid,
            agent_id: agentUuid,
            event_type: 'status_change',
            event_subtype: 'status_updated',
            title: 'Lead Created',
            description: `Lead captured from Meta Ads`,
            metadata: {
              source: 'Meta Ads',
              form_id: formId || null,
              form_name: formName
            },
            event_date: new Date().toISOString(),
            priority: 'normal',
            is_private: false
          };

          const { error: tlError } = await supabase
            .from('timeline_events')
            .insert(timelineEventData);

          if (tlError) console.error('❌ Failed to create timeline event:', tlError);
          else console.log('✅ Timeline event created successfully');
        } else {
          console.error('❌ Cannot create timeline event: Missing organization_id in data');
        }
      } catch (e) {
        console.error('❌ Exception creating timeline event:', e);
      }

      console.log(`✅ Lead saved: ${data.id} - ${data.full_name} (NEW UNIQUE LEAD)`);
      return true;
    } catch (error) {
      console.error('❌ Error in saveLeadToDatabase:', error);
      return false;
    }
  }

  // Fetch leads from a specific form using the leadgen ID
  // formId = leadgen ID (from active forms)
  async fetchLeadsFromForm(formId: string): Promise<Record<string, unknown>> {
    try {
      // Use form ID directly to fetch leads: /{form_id}/leads  
      const url = `${this.baseUrl}/${formId}/leads`;
      const params = {
        fields: 'created_time,id,ad_id,form_id,form,field_data,custom_disclaimer_responses,tracking_parameters,platform',
        access_token: this.getPageAccessToken()
      };

      console.log(`\n📡 Fetching leads directly from Form ID: ${formId}`);
      console.log('🔗 URL:', url);

      // Validate token before API call
      const token = this.getPageAccessToken();
      console.log(`🔑 Token validation: ${token ? 'Present' : 'Missing'} (Length: ${token?.length || 0})`);

      // Emit form fetching started event
      this.emitUpdate('form-fetching-started', {
        formId: formId,
        formName: this.getFormName(formId),
        message: `Started fetching leads from ${this.getFormName(formId)}`
      });

      // Fetch leads from Meta API with error handling
      console.log(`📤 Making API request to Meta Graph API...`);
      const response = await axios.get(url, { params });

      console.log('✅ SUCCESS - Leads fetched!');
      console.log('📊 Status Code:', response.status);

      let savedCount = 0;
      let totalLeads = 0;

      if (response.data.data && response.data.data.length > 0) {
        totalLeads = response.data.data.length;
        console.log(`\n📋 Found ${totalLeads} leads from ${this.getFormName(formId)}`);

        // Get form details from meta_forms table
        const formDetails = await this.getFormDetails(formId);

        if (!formDetails) {
          console.error(`❌ Form details not found for ${formId}`);
          return {
            success: false,
            formId: formId,
            message: 'Form details not found in meta_forms table'
          };
        }

        console.log(`📝 Platform: ${formDetails.platform}, Form Name: ${formDetails.form_name}`);

        // Process each lead
        for (const lead of response.data.data as Array<Record<string, unknown>>) {
          console.log(`\n📅 Processing lead created at: ${lead.created_time}`);
          console.log(`📋 Lead from API:`, {
            leadId: lead.id,
            leadFormId: lead.form_id,
            formIdParam: formId,
            formIdMatch: lead.form_id === formId || String(lead.form_id) === String(formId)
          });

          // Map field_data to leads table structure
          const leadData = this.mapFieldDataToLeadData((lead.field_data as Array<Record<string, unknown>>) || []);

          // Use the form_id from the lead response if available, otherwise fall back to the parameter
          // This ensures we use the actual form_id from Meta API
          const actualFormId = String(lead.form_id || formId);
          console.log(`🔍 Using formId for assignment:`, {
            fromLead: lead.form_id,
            fromParam: formId,
            actualFormId: actualFormId,
            willUse: actualFormId
          });

          // Save lead to database (pass actualFormId for assignment rule lookup)
          const saved = await this.saveLeadToDatabase(leadData, formDetails.platform, formDetails.form_name, actualFormId);

          if (saved) {
            savedCount++;
          }
        }
      }

      console.log(`\n✅ Summary for ${this.getFormName(formId)}:`);
      console.log(`   Total fetched: ${totalLeads}`);
      console.log(`   Successfully saved: ${savedCount}`);

      // Emit form fetching completed event
      this.emitUpdate('form-fetching-completed', {
        formId: formId,
        formName: this.getFormName(formId),
        success: true,
        leadCount: totalLeads,
        savedCount: savedCount,
        message: `Successfully fetched and saved ${savedCount} leads from ${this.getFormName(formId)}`
      });

      return {
        success: true,
        formId: formId,
        totalLeads,
        savedCount,
        leads: response.data.data as Array<Record<string, unknown>> || []
      };
    } catch (error: unknown) {
      const err = error as { response?: { data?: unknown; status?: number }; message?: string };
      console.error(`\n❌ ERROR fetching leads from Form ${formId}:`);
      console.error('🚨 Error Details:', err.response?.data || err.message);
      console.error('📊 Error Status:', err.response?.status);

      // Emit form fetching error event
      this.emitUpdate('form-fetching-error', {
        formId: formId,
        formName: this.getFormName(formId),
        success: false,
        error: err.response?.data || err.message,
        status: err.response?.status || 500,
        message: `Failed to fetch leads from ${this.getFormName(formId)}`
      });

      return {
        success: false,
        formId: formId,
        error: err.response?.data || err.message,
        status: err.response?.status || 500
      };
    }
  }

  // Fetch leads from all forms
  async fetchAllLeads(): Promise<Array<Record<string, unknown>>> {
    try {
      console.log('\n' + '='.repeat(80));
      console.log('🎯 FETCHING LEADS FROM ALL FORMS');
      console.log('='.repeat(80));

      // Check if organization is configured
      if (!this.organizationId) {
        console.log('⚠️  NO ORGANIZATION CONFIGURED');
        console.log('❌ Cannot fetch leads - organization not set');
        console.log('💡 Call POST /api/meta/set-organization with organization_id to configure');
        console.log('='.repeat(80) + '\n');
        return [];
      }

      // Always reload configuration and forms from database to ensure we have the latest list
      // This allows the "Sync Leads" button to work immediately after "Sync Forms" without restart
      await this.loadConfiguration();
      await this.loadForms();

      // Check if forms are loaded
      if (this.forms.length === 0) {
        console.log('⚠️  NO FORMS LOADED');
        console.log('❌ Cannot fetch leads - no Meta forms configured');
        console.log('💡 Add Meta forms to the database for organization:', this.organizationId);
        console.log('💡 Forms should be in meta_forms table with this organization_id');
        console.log('📋 Current forms array:', JSON.stringify(this.forms, null, 2));
        console.log('='.repeat(80) + '\n');
        return [];
      }

      console.log('✅ Configuration OK');
      console.log('📊 Organization ID:', this.organizationId);
      console.log('📋 Active Forms Count:', this.forms.length);
      console.log('📋 Form IDs:', this.formIds);
      console.log('📋 Forms Details:');
      this.forms.forEach((form, index) => {
        console.log(`   ${index + 1}. ${form.name} (${form.platform}) - ID: ${form.id}`);
      });
      console.log('');

      // Emit fetching all leads started event
      this.emitUpdate('fetching-all-leads-started', {
        message: 'Started fetching leads from all forms',
        totalForms: this.formIds.length,
        forms: this.formIds
      });

      const results: Array<Record<string, unknown>> = [];

      for (let i = 0; i < this.formIds.length; i++) {
        const formId = this.formIds[i];
        if (!formId) continue;

        console.log(`\n📋 Processing Form ${i + 1}/${this.formIds.length}: ${formId}`);

        // Emit form processing started event
        this.emitUpdate('form-processing-started', {
          formId: formId,
          formName: this.getFormName(formId),
          currentForm: i + 1,
          totalForms: this.formIds.length,
          message: `Processing form ${i + 1}/${this.formIds.length}: ${this.getFormName(formId)}`
        });

        const result = await this.fetchLeadsFromForm(formId);
        results.push(result);

        // Add delay between requests to avoid rate limiting
        if (i < this.formIds.length - 1) {
          console.log('\n⏳ Waiting 2 seconds before next request...');
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }

      // Display final summary
      console.log('\n' + '='.repeat(80));
      console.log('📊 FINAL LEADS SUMMARY');
      console.log('='.repeat(80));

      let totalLeads = 0;
      let successfulForms = 0;

      results.forEach((result: Record<string, unknown>) => {
        if (result.success) {
          successfulForms++;
          const leadsValue = (result as { leads?: unknown }).leads;
          const totalLeadsValue = (result as { totalLeads?: number }).totalLeads;
          const leadCount = Array.isArray(leadsValue) ? leadsValue.length : (totalLeadsValue || 0);
          totalLeads += leadCount;
          console.log(`${this.getFormName(String(result.formId))}: ${leadCount} leads`);
        } else {
          console.log(` ${this.getFormName(String(result.formId))}: Failed to fetch`);
        }
      });

      console.log(`\n📈 SUMMARY:`);
      console.log(`   Forms processed: ${this.formIds.length}`);
      console.log(`   Successful forms: ${successfulForms}`);
      console.log(`   Total leads fetched: ${totalLeads}`);
      console.log('='.repeat(80));
      console.log('✅ LEADS FETCHING COMPLETED!\n');

      // Emit final summary event
      this.emitUpdate('fetching-all-leads-completed', {
        message: 'Completed fetching leads from all forms',
        summary: {
          totalForms: this.formIds.length,
          successfulForms: successfulForms,
          totalLeads: totalLeads,
          results: results
        },
        status: this.getStatus()
      });

      return results;
    } catch (error) {
      console.error('❌ CRITICAL ERROR in fetchAllLeads:', error);

      // Emit error event
      this.emitUpdate('fetching-all-leads-error', {
        message: 'Error occurred while fetching leads',
        error: error instanceof Error ? error.message : 'Unknown error',
        status: this.getStatus()
      });

      throw error; // Re-throw to maintain error propagation
    } finally {
      // CRITICAL: Always reset isRunning flag, even if error occurs
      this.isRunning = false;
      console.log('🔓 Lock released: isRunning set to false');
    }
  }

  // Get status
  getStatus(): Record<string, unknown> {
    const now = new Date();
    const elapsed = this.startTime ? Math.floor((now.getTime() - this.startTime.getTime()) / 1000) : 0;
    const remaining = this.countdown;

    // Mask page token for security (show first 10 and last 5 characters)
    const pageToken = this.currentConfig?.page_token;
    const maskedPageToken = pageToken
      ? `${pageToken.substring(0, 10)}...${pageToken.substring(pageToken.length - 5)}`
      : null;

    return {
      isRunning: this.isRunning,
      organizationId: this.organizationId,
      hasConfig: !!this.currentConfig,
      pageId: this.currentConfig?.page_id || null,
      pageToken: maskedPageToken,
      formIds: this.formIds,
      forms: this.forms,
      hasAccessToken: !!this.currentConfig?.page_token,
      timer: {
        elapsed: `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`,
        remaining: `${Math.floor(remaining / 60)}m ${remaining % 60}s`,
        countdown: remaining
      }
    };
  }
}
