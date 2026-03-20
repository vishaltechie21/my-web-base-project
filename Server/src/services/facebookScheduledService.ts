import axios from 'axios';
import * as cron from 'node-cron';
import { MetaConfigService, MetaWebhookConfig } from './metaConfigService.js';

export class FacebookScheduledService {
  private baseUrl: string = 'https://graph.facebook.com/v24.0';
  private currentConfig: MetaWebhookConfig | null = null;
  private organizationId: string | null = null;
  private isRunning: boolean = false;
  private cronJob: cron.ScheduledTask | null = null;
  private timerInterval: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;
  private callCount: number = 0;
  private leadsService: Record<string, unknown> | null = null; // Reference to leads service
  private io: Record<string, unknown> | null = null; // Socket.IO instance

  // Set leads service reference
  setLeadsService(leadsService: Record<string, unknown>): void {
    this.leadsService = leadsService;
  }

  // Set Socket.IO instance for real-time updates
  setSocketIO(io: Record<string, unknown>): void {
    this.io = io;
  }

  // Set organization ID and load configuration
  async setOrganization(organizationId: string): Promise<void> {
    this.organizationId = organizationId;
    await this.loadConfiguration();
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
      console.log(`✅ Loaded Meta configuration for scheduler - organization ${this.organizationId}`);
    } catch (error) {
      console.error('❌ Failed to load Meta configuration for scheduler:', error);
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
  private emitUpdate(event: string, data: Record<string, unknown>): void {
    if (this.io) {
      const io = this.io as { emit?: (event: string, data: unknown) => void };
      io.emit?.(event, data);
    }
  }

  // Start timer display
  private startTimer(): void {
    this.startTime = new Date();
    this.callCount = 0;
    
    this.timerInterval = setInterval((): void => {
      const now = new Date();
      const elapsed = Math.floor((now.getTime() - this.startTime!.getTime()) / 1000);
      const minutes = Math.floor(elapsed / 60);
      const seconds = elapsed % 60;
      const nextCall = 60 - (elapsed % 60);
      
      // Check if leads service is running to avoid conflicts
      const leadsService = this.leadsService as Record<string, unknown>;
      const leadsRunning = this.leadsService && leadsService.isRunning;
      const leadsStatus = leadsRunning ? ' | 🔄 LEADS FETCHING' : '';
      
      process.stdout.write(`\r⏰ Timer: ${minutes}m ${seconds}s | 📞 Calls: ${this.callCount} | ⏳ Next call in: ${nextCall}s${leadsStatus}`);
    }, 1000);
  }

  // Stop timer display
  private stopTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    console.log('\n');
  }

  // Fetch leadgen forms data
  async fetchLeadgenForms(): Promise<Record<string, unknown>> {
    try {
      // Check if leads service is running to avoid conflicts
      if (this.leadsService && this.leadsService.isRunning) {
        console.log('\n⏸️  Skipping scheduled call - Leads fetching is active');
        
        // Emit scheduler skipped event
        this.emitUpdate('scheduler-skipped', {
          message: 'Scheduled call skipped - Leads fetching is active',
          reason: 'Leads fetching is active',
          timestamp: new Date().toISOString()
        });
        
        return {
          success: true,
          skipped: true,
          reason: 'Leads fetching is active',
          timestamp: new Date().toISOString()
        };
      }

      this.callCount++;
      const url = `${this.baseUrl}/${this.getPageId()}/leadgen_forms`;
      const params = {
        fields: 'id,name,status,created_time',
        access_token: this.getPageAccessToken()
      };

      const timestamp = new Date().toISOString();
      console.log('\n' + '='.repeat(80));
      console.log(`🕐 SCHEDULED FACEBOOK API CALL #${this.callCount} - ${timestamp}`);
      console.log('='.repeat(80));
      console.log('📡 URL:', url);
      console.log('🔑 Access Token:', this.getPageAccessToken().substring(0, 20) + '...');
      console.log('📋 Fields:', params.fields);
      console.log('');

      // Emit scheduler call started event
      this.emitUpdate('scheduler-call-started', {
        callNumber: this.callCount,
        timestamp: timestamp,
        message: `Scheduled API call #${this.callCount} started`
      });

      const response = await axios.get(url, { params });
      
      console.log('✅ SUCCESS - Facebook API Response:');
      console.log('📊 Status Code:', response.status);
      console.log('📄 Response Data:');
      console.log(JSON.stringify(response.data, null, 2));
      
      // Log form details
      if (response.data.data && response.data.data.length > 0) {
        console.log('\n📋 LEADGEN FORMS SUMMARY:');
        response.data.data.forEach((form: Record<string, unknown>, index: number): void => {
          const formData = form as { name: string; id: string; status: string };
          console.log(`   ${index + 1}. ${formData.name} (ID: ${formData.id}) - Status: ${formData.status}`);
        });
        console.log(`   Total Forms: ${response.data.data.length}`);
      } else {
        console.log('\n⚠️  No leadgen forms found');
      }
      
      console.log('='.repeat(80));
      console.log('✅ API CALL COMPLETED SUCCESSFULLY\n');
      
      // Emit scheduler call completed event
      this.emitUpdate('scheduler-call-completed', {
        callNumber: this.callCount,
        success: true,
        formsCount: response.data.data ? response.data.data.length : 0,
        forms: response.data.data || [],
        timestamp: timestamp,
        message: `Scheduled API call #${this.callCount} completed successfully`
      });
      
      return {
        success: true,
        data: response.data,
        timestamp: timestamp
      };
    } catch (error: Record<string, unknown> | unknown) {
      const err = error as Record<string, unknown>;
      const timestamp = new Date().toISOString();
      const errorResponse = ((err as unknown) as { response?: { data?: unknown; status?: number; url?: string } }).response;
      const errorMessage = ((err as unknown) as { message?: string }).message;
      const errorData = errorResponse?.data || errorMessage || 'Unknown error';
      
      console.log('\n' + '='.repeat(80));
      console.log(`❌ SCHEDULED FACEBOOK API ERROR - ${timestamp}`);
      console.log('='.repeat(80));
      console.error('🚨 Error Details:', errorData);
      console.error('📊 Error Status:', errorResponse?.status);
      console.error('🔗 Error URL:', errorResponse?.url);
      console.log('='.repeat(80));
      console.log('❌ API CALL FAILED\n');
      
      // Emit scheduler call error event
      this.emitUpdate('scheduler-call-error', {
        callNumber: this.callCount,
        success: false,
        error: errorData,
        status: errorResponse?.status,
        timestamp: timestamp,
        message: `Scheduled API call #${this.callCount} failed`
      });
      
      return {
        success: false,
        error: errorData,
        timestamp: timestamp
      };
    }
  }

  // Start the scheduled job (every 1 minute)
  startScheduledCalls(): void {
    if (this.isRunning) {
      console.log('⚠️  Scheduled Facebook API calls are already running!');
      return;
    }

    console.log('\n🚀 STARTING SCHEDULED FACEBOOK API CALLS');
    console.log('⏰ Schedule: Every 1 minute');
    console.log('📡 Endpoint: Facebook Leadgen Forms API');
    console.log('🔄 Status: ACTIVE');
    console.log('📊 Timer: Starting countdown...\n');

    // Emit scheduler started event
    this.emitUpdate('scheduler-started', {
      message: 'Scheduled Facebook API calls started',
      schedule: 'Every 1 minute',
      status: this.getStatus() as Record<string, unknown>
    });

    // Start timer display
    this.startTimer();

    // Schedule job to run every minute
    this.cronJob = cron.schedule('* * * * *', async (): Promise<void> => {
      await this.fetchLeadgenForms();
    }, {
      scheduled: true,
      timezone: "UTC"
    });

    this.isRunning = true;
    
    // Run immediately once
    console.log('🔄 Running initial API call...');
    this.fetchLeadgenForms();
  }

  // Stop the scheduled job
  stopScheduledCalls(): void {
    if (!this.isRunning) {
      console.log('⚠️  No scheduled Facebook API calls are running!');
      return;
    }

    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
    }

    // Stop timer display
    this.stopTimer();

    this.isRunning = false;
    console.log('🛑 SCHEDULED FACEBOOK API CALLS STOPPED');
    console.log(`📊 Total calls made: ${this.callCount}`);
    
    // Emit scheduler stopped event
    this.emitUpdate('scheduler-stopped', {
      message: 'Scheduled Facebook API calls stopped',
      totalCalls: this.callCount,
      status: this.getStatus()
    });
  }

  // Get status
  getStatus(): Record<string, unknown> {
    const now = new Date();
    const elapsed = this.startTime ? Math.floor((now.getTime() - this.startTime.getTime()) / 1000) : 0;
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    const nextCall = this.isRunning ? (60 - (elapsed % 60)) : 0;

    return {
      isRunning: this.isRunning,
      organizationId: this.organizationId,
      hasConfig: !!this.currentConfig,
      pageId: (this.currentConfig?.page_id || null) as string | null,
      baseUrl: this.baseUrl,
      hasAccessToken: !!this.currentConfig?.page_token,
      nextRun: this.isRunning ? 'Every minute' : 'Not scheduled',
      timer: {
        elapsed: `${minutes}m ${seconds}s`,
        callCount: this.callCount,
        nextCallIn: `${nextCall}s`
      }
    };
  }
}
