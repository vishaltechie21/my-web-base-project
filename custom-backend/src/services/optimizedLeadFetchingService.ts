import { FacebookLeadAdsWebhook } from '../webhook/facebookLeadAdsWebhook.js';
import { OptimizedCampaignMonitoringService } from './optimizedCampaignMonitoringService.js';

interface LeadFetchRecord {
  formId: string;
  lastFetchTime: string;
  lastLeadId?: string;
  totalFetched: number;
  lastError?: string;
}

interface BatchLeadData {
  formId: string;
  leads: any[];
  newLeadsCount: number;
}

export class OptimizedLeadFetchingService {
  private static readonly POLLING_INTERVAL = 10 * 60 * 1000; // 10 minutes
  private static readonly BATCH_SIZE = 50; // Process leads in batches
  private static readonly MAX_RETRIES = 3;
  private static fetchRecords = new Map<string, LeadFetchRecord>();
  
  /**
   * Start optimized lead fetching
   */
  static startFetching(): void {
    console.log('🚀 Starting Optimized Facebook Leads Fetching Service...');
    console.log('📊 Polling interval: 10 minutes');
    console.log('📦 Batch size: 50 leads per batch');
    
    setInterval(async () => {
      await this.fetchLeads();
    }, this.POLLING_INTERVAL);
    
    // Initial fetch after 5 seconds
    setTimeout(() => {
      this.fetchLeads();
    }, 5000);
  }
  
  /**
   * Fetch leads from all active forms with incremental processing
   */
  private static async fetchLeads(): Promise<void> {
    try {
      console.log('⏰ Lead fetching timer triggered (10 min)');
      
      // Get active forms from campaign monitoring service
      const activeFormIds = await OptimizedCampaignMonitoringService.getActiveForms();
      
      if (activeFormIds.length === 0) {
        console.log('⚠️ No active leadgen forms found, skipping lead fetch');
        return;
      }
      
      console.log(`📋 Fetching leads from ${activeFormIds.length} active forms`);
      
      // Process forms in parallel (but limit concurrency)
      const batchPromises = [];
      const concurrencyLimit = 3; // Process max 3 forms simultaneously
      
      for (let i = 0; i < activeFormIds.length; i += concurrencyLimit) {
        const batch = activeFormIds.slice(i, i + concurrencyLimit);
        const batchPromise = this.processFormBatch(batch);
        batchPromises.push(batchPromise);
      }
      
      // Wait for all batches to complete
      const results = await Promise.allSettled(batchPromises);
      
      // Process results
      let totalNewLeads = 0;
      let totalErrors = 0;
      
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          totalNewLeads += result.value;
        } else {
          totalErrors++;
          console.error(`❌ Batch ${index} failed:`, result.reason);
        }
      });
      
      console.log(`✅ Lead fetching completed: ${totalNewLeads} new leads, ${totalErrors} errors`);
      
    } catch (error) {
      console.error('❌ Error in lead fetching:', error);
    }
  }
  
  /**
   * Process a batch of forms
   */
  private static async processFormBatch(formIds: string[]): Promise<number> {
    const promises = formIds.map(formId => this.fetchLeadsFromForm(formId));
    const results = await Promise.allSettled(promises);
    
    let totalNewLeads = 0;
    results.forEach(result => {
      if (result.status === 'fulfilled') {
        totalNewLeads += result.value;
      }
    });
    
    return totalNewLeads;
  }
  
  /**
   * Fetch leads from a specific form with incremental processing
   */
  private static async fetchLeadsFromForm(formId: string): Promise<number> {
    try {
      console.log(`🔄 Fetching leads from form ID: ${formId}`);
      
      // Get last fetch record
      const fetchRecord = this.fetchRecords.get(formId) || {
        formId,
        lastFetchTime: new Date(0).toISOString(), // Start from beginning if no record
        totalFetched: 0
      };
      
      // Fetch new leads since last fetch
      const newLeads = await this.fetchNewLeadsFromForm(formId, fetchRecord);
      
      if (newLeads.length === 0) {
        console.log(`📭 No new leads found for form ${formId}`);
        return 0;
      }
      
      console.log(`📨 Found ${newLeads.length} new leads for form ${formId}`);
      
      // Process leads in batches
      const processedLeads = await this.processLeadsInBatches(formId, newLeads);
      
      // Update fetch record
      const updatedRecord: LeadFetchRecord = {
        formId,
        lastFetchTime: new Date().toISOString(),
        lastLeadId: newLeads[0]?.id, // Most recent lead ID
        totalFetched: fetchRecord.totalFetched + processedLeads,
        lastError: undefined
      };
      
      this.fetchRecords.set(formId, updatedRecord);
      
      console.log(`✅ Successfully processed ${processedLeads} leads from form ${formId}`);
      return processedLeads;
      
    } catch (error) {
      console.error(`❌ Error fetching leads from form ${formId}:`, error);
      
      // Update fetch record with error
      const fetchRecord = this.fetchRecords.get(formId);
      if (fetchRecord) {
        fetchRecord.lastError = error instanceof Error ? error.message : 'Unknown error';
        this.fetchRecords.set(formId, fetchRecord);
      }
      
      return 0;
    }
  }
  
  /**
   * Fetch new leads from form since last fetch
   */
  private static async fetchNewLeadsFromForm(formId: string, fetchRecord: LeadFetchRecord): Promise<any[]> {
    try {
      // Use the existing Facebook lead fetching logic but with timestamp filtering
      const response = await fetch(
        `https://graph.facebook.com/v23.0/${formId}/leads?fields=id,created_time,field_data&access_token=${process.env.FACEBOOK_PAGE_ACCESS_TOKEN}`
      );
      
      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }
      
      const data = await response.json();
      
      if (data.error) {
        throw new Error(`Facebook API error: ${data.error.message}`);
      }
      
      const allLeads = data.data || [];
      
      // Filter for new leads since last fetch
      const lastFetchTime = new Date(fetchRecord.lastFetchTime);
      const newLeads = allLeads.filter((lead: any) => {
        const leadTime = new Date(lead.created_time);
        return leadTime > lastFetchTime;
      });
      
      // Sort by creation time (newest first)
      newLeads.sort((a: any, b: any) => 
        new Date(b.created_time).getTime() - new Date(a.created_time).getTime()
      );
      
      return newLeads;
      
    } catch (error) {
      console.error(`❌ Error fetching new leads from form ${formId}:`, error);
      throw error;
    }
  }
  
  /**
   * Process leads in batches to avoid overwhelming the system
   */
  private static async processLeadsInBatches(formId: string, leads: any[]): Promise<number> {
    let processedCount = 0;
    
    for (let i = 0; i < leads.length; i += this.BATCH_SIZE) {
      const batch = leads.slice(i, i + this.BATCH_SIZE);
      
      try {
        console.log(`📦 Processing batch ${Math.floor(i / this.BATCH_SIZE) + 1} for form ${formId} (${batch.length} leads)`);
        
        // Process batch using existing Facebook webhook logic
        const batchResult = await this.processLeadBatch(formId, batch);
        processedCount += batchResult;
        
        // Small delay between batches to avoid rate limiting
        if (i + this.BATCH_SIZE < leads.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
      } catch (error) {
        console.error(`❌ Error processing batch for form ${formId}:`, error);
        // Continue with next batch even if this one fails
      }
    }
    
    return processedCount;
  }
  
  /**
   * Process a batch of leads using existing Facebook webhook logic
   */
  private static async processLeadBatch(formId: string, leads: any[]): Promise<number> {
    try {
      let processedCount = 0;
      
      for (const lead of leads) {
        try {
          // Check if lead already exists
          const { data: existingLead } = await supabase
            .from('leads')
            .select('id')
            .eq('ad_lead_id', lead.id)
            .single();
          
          if (existingLead) {
            console.log(`⚠️ Lead ${lead.id} already exists, skipping`);
            continue;
          }
          
          // Transform lead data using existing logic
          const transformedLead = await FacebookLeadAdsWebhook.transformFacebookLeadToCRMFormat(lead);
          
          // Insert lead into database
          const { error } = await supabase
            .from('leads')
            .insert(transformedLead);
          
          if (error) {
            throw new Error(`Database error: ${error.message}`);
          }
          
          processedCount++;
          
        } catch (error) {
          console.error(`❌ Error processing lead ${lead.id}:`, error);
          // Continue with next lead
        }
      }
      
      return processedCount;
      
    } catch (error) {
      console.error(`❌ Error processing lead batch for form ${formId}:`, error);
      throw error;
    }
  }
  
  /**
   * Get fetch statistics for monitoring
   */
  static getFetchStatistics(): any {
    const stats = {
      totalForms: this.fetchRecords.size,
      activeForms: 0,
      totalLeadsFetched: 0,
      formsWithErrors: 0,
      lastFetchTimes: {} as Record<string, string>
    };
    
    this.fetchRecords.forEach((record, formId) => {
      stats.totalLeadsFetched += record.totalFetched;
      stats.lastFetchTimes[formId] = record.lastFetchTime;
      
      if (record.lastError) {
        stats.formsWithErrors++;
      } else {
        stats.activeForms++;
      }
    });
    
    return stats;
  }
  
  /**
   * Clear fetch records (for testing or reset)
   */
  static clearFetchRecords(): void {
    this.fetchRecords.clear();
    console.log('🧹 Cleared all fetch records');
  }
}
