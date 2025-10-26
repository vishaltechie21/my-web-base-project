import axios from 'axios';
import { MetaConfigService, MetaWebhookConfig } from './metaConfigService.js';

export class FacebookLeadsService {
  private baseUrl: string = 'https://graph.facebook.com/v19.0';
  private currentConfig: MetaWebhookConfig | null = null;
  private organizationId: string | null = null;
  
  // Form IDs and names - will be loaded dynamically from meta_forms table
  private forms: Array<{ id: string; name: string; platform: string }> = [];
  
  // Keep formIds array for backward compatibility
  private formIds: string[] = this.forms.map(form => form.id);
  
  public isRunning: boolean = false;
  private timerInterval: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;
  private countdown: number = 180; // 3 minutes in seconds
  private io: any = null; // Socket.IO instance

  // Set Socket.IO instance for real-time updates
  setSocketIO(io: any): void {
    this.io = io;
  }

  // Set organization ID and load configuration
  async setOrganization(organizationId: string): Promise<void> {
    this.organizationId = organizationId;
    await this.loadConfiguration();
    await this.loadForms();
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
    if (!this.organizationId) {
      throw new Error('Organization ID is required');
    }

    try {
      const { MetaFormsService } = await import('./metaFormsService.js');
      const formsData = await MetaFormsService.getFormsByOrganization(this.organizationId);
      
      this.forms = formsData.map(form => ({
        id: form.form_id,
        name: form.form_name,
        platform: form.platform
      }));
      
      this.formIds = this.forms.map(form => form.id);
      
      console.log(`✅ Loaded ${this.forms.length} forms for organization ${this.organizationId}`);
      this.forms.forEach((form, index) => {
        console.log(`   ${index + 1}. ${form.name} (${form.platform}) - ID: ${form.id}`);
      });
    } catch (error) {
      console.error('❌ Failed to load forms:', error);
      throw error;
    }
  }

  // Get current page access token
  private getPageAccessToken(): string {
    if (!this.currentConfig) {
      throw new Error('Meta configuration not loaded. Call setOrganization() first.');
    }
    return this.currentConfig.page_token;
  }

  // Get current page ID
  private getPageId(): string {
    if (!this.currentConfig) {
      throw new Error('Meta configuration not loaded. Call setOrganization() first.');
    }
    return this.currentConfig.page_id;
  }

  // Emit real-time updates to all connected clients
  private emitUpdate(event: string, data: any): void {
    if (this.io) {
      this.io.emit(event, data);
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

  // Fetch leads from a specific form
  async fetchLeadsFromForm(formId: string): Promise<any> {
    try {
      const url = `${this.baseUrl}/${formId}/leads`;
      const params = {
        fields: 'created_time,field_data',
        access_token: this.getPageAccessToken()
      };

      console.log(`\n📡 Fetching leads from Form ID: ${formId}`);
      console.log('🔗 URL:', url);
      console.log('📋 Fields:', params.fields);

      // Emit form fetching started event
      this.emitUpdate('form-fetching-started', {
        formId: formId,
        formName: this.getFormName(formId),
        message: `Started fetching leads from ${this.getFormName(formId)}`
      });

      const response = await axios.get(url, { params });
      
      console.log('✅ SUCCESS - Leads fetched!');
      console.log('📊 Status Code:', response.status);
      console.log('📄 Response Data:');
      console.log(JSON.stringify(response.data, null, 2));
      
      // Display leads summary
      if (response.data.data && response.data.data.length > 0) {
        console.log(`\n📋 LEADS SUMMARY for ${this.getFormName(formId)}:`);
        console.log(`   Form ID: ${formId}`);
        console.log(`   Total Leads: ${response.data.data.length}`);
        
        response.data.data.forEach((lead: any, index: number) => {
          console.log(`\n   Lead #${index + 1}:`);
          console.log(`   📅 Created: ${lead.created_time}`);
          console.log(`   📝 Field Data:`);
          
          if (lead.field_data && lead.field_data.length > 0) {
            lead.field_data.forEach((field: any) => {
              console.log(`      - ${field.name}: ${field.values ? field.values.join(', ') : 'N/A'}`);
            });
          } else {
            console.log(`      No field data available`);
          }
        });
      } else {
        console.log(`\n⚠️  No leads found for ${this.getFormName(formId)}`);
      }
      
      // Emit form fetching completed event
      this.emitUpdate('form-fetching-completed', {
        formId: formId,
        formName: this.getFormName(formId),
        success: true,
        leadCount: response.data.data ? response.data.data.length : 0,
        leads: response.data.data || [],
        message: `Successfully fetched ${response.data.data ? response.data.data.length : 0} leads from ${this.getFormName(formId)}`
      });
      
      return {
        success: true,
        formId: formId,
        data: response.data,
        status: response.status
      };
    } catch (error: any) {
      console.error(`\n❌ ERROR fetching leads from Form ${formId}:`);
      console.error('🚨 Error Details:', error.response?.data || error.message);
      console.error('📊 Error Status:', error.response?.status);
      
      // Emit form fetching error event
      this.emitUpdate('form-fetching-error', {
        formId: formId,
        formName: this.getFormName(formId),
        success: false,
        error: error.response?.data || error.message,
        status: error.response?.status || 500,
        message: `Failed to fetch leads from ${this.getFormName(formId)}`
      });
      
      return {
        success: false,
        formId: formId,
        error: error.response?.data || error.message,
        status: error.response?.status || 500
      };
    }
  }

  // Fetch leads from all forms
  async fetchAllLeads(): Promise<any[]> {
    try {
      console.log('\n' + '='.repeat(80));
      console.log('🎯 FETCHING LEADS FROM ALL FORMS');
      console.log('='.repeat(80));
      
      // Emit fetching all leads started event
      this.emitUpdate('fetching-all-leads-started', {
        message: 'Started fetching leads from all forms',
        totalForms: this.formIds.length,
        forms: this.formIds
      });
      
      const results: any[] = [];
      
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
      
      results.forEach((result, index) => {
        if (result.success) {
          successfulForms++;
          const leadCount = result.data.data ? result.data.data.length : 0;
          totalLeads += leadCount;
          console.log(`✅ ${this.getFormName(result.formId)}: ${leadCount} leads`);
        } else {
          console.log(`❌ ${this.getFormName(result.formId)}: Failed to fetch`);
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
  getStatus(): any {
    const now = new Date();
    const elapsed = this.startTime ? Math.floor((now.getTime() - this.startTime.getTime()) / 1000) : 0;
    const remaining = this.countdown;

    return {
      isRunning: this.isRunning,
      organizationId: this.organizationId,
      hasConfig: !!this.currentConfig,
      pageId: this.currentConfig?.page_id || null,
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
