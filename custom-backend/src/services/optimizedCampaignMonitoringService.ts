import { MetaAdsAPI } from './metaAdsService.js';
import { supabase } from '../config/database.js';
import { FacebookLeadAdsWebhook } from '../webhook/facebookLeadAdsWebhook.js';

interface FormStatus {
  formId: string;
  formName: string;
  status: 'ACTIVE' | 'PAUSED' | 'DELETED';
  campaignId?: string;
  campaignName?: string;
  lastChecked: string;
  lastLeadTime?: string;
  leadCount: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
}

interface LeadgenForm {
  id: string;
  name: string;
  status: string;
  leads_count?: number;
  created_time?: string;
}

export class OptimizedCampaignMonitoringService {
  private static readonly POLLING_INTERVAL = 15 * 60 * 1000; // 15 minutes
  private static readonly FORM_CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
  private static formStatusCache = new Map<string, FormStatus>();
  
  /**
   * Start optimized campaign monitoring
   */
  static startMonitoring(): void {
    console.log('🚀 Starting Optimized Meta Ads Campaign Monitoring Service...');
    console.log('📊 Polling interval: 15 minutes');
    
    setInterval(async () => {
      await this.monitorCampaigns();
    }, this.POLLING_INTERVAL);
    
    // Initial check after 5 seconds
    setTimeout(() => {
      this.monitorCampaigns();
    }, 5000);
  }
  
  /**
   * Monitor all active Meta Ads accounts for new campaigns and form status changes
   */
  private static async monitorCampaigns(): Promise<void> {
    try {
      console.log('⏰ Campaign monitoring timer triggered (15 min)');
      
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true);

      if (!adAccounts || adAccounts.length === 0) {
        console.log('⚠️ No active Meta Ads accounts found');
        return;
      }

      const metaAdsAPI = new MetaAdsAPI();
      const allActiveForms = new Set<string>();
      
      for (const account of adAccounts) {
        console.log(`🔍 Monitoring campaigns for account: ${account.account_name}`);
        
        // Get all leadgen forms from account
        const accountForms = await this.getAccountForms(metaAdsAPI, account);
        
        // Get forms from campaigns
        const campaignForms = await this.getCampaignForms(metaAdsAPI, account);
        
        // Combine and deduplicate
        const allForms = [...accountForms, ...campaignForms];
        const uniqueForms = Array.from(new Set(allForms.map(f => f.id)));
        
        console.log(`📋 Found ${uniqueForms.length} unique forms for account ${account.account_name}`);
        
        // Check status of each form
        for (const formId of uniqueForms) {
          const formStatus = await this.checkFormStatus(formId, account.access_token);
          if (formStatus && formStatus.status === 'ACTIVE') {
            allActiveForms.add(formId);
            console.log(`✅ Active form: ${formStatus.formName} (ID: ${formId})`);
          } else if (formStatus) {
            console.log(`❌ Inactive form: ${formStatus.formName} (ID: ${formId}) - Status: ${formStatus.status}`);
          }
        }
      }
      
      // Store active forms for lead fetching service
      await this.storeActiveForms(Array.from(allActiveForms));
      
      console.log(`📊 Total active forms found: ${allActiveForms.size}`);
      
    } catch (error) {
      console.error('❌ Error in campaign monitoring:', error);
    }
  }
  
  /**
   * Get leadgen forms directly from account
   */
  private static async getAccountForms(metaAdsAPI: MetaAdsAPI, account: any): Promise<LeadgenForm[]> {
    try {
      const leadForms = await metaAdsAPI.getLeadForms(account.access_token, account.account_id);
      return leadForms.map(form => ({
        id: form.id,
        name: form.name,
        status: form.status
      }));
    } catch (error) {
      console.error(`❌ Error fetching account forms for ${account.account_name}:`, error);
      return [];
    }
  }
  
  /**
   * Get leadgen forms from campaigns
   */
  private static async getCampaignForms(metaAdsAPI: MetaAdsAPI, account: any): Promise<LeadgenForm[]> {
    try {
      const campaignsWithLeadgen = await metaAdsAPI.monitorNewActiveCampaigns(
        account.access_token, 
        account.account_id
      );
      
      return campaignsWithLeadgen.map(({ campaign, leadgenFormId }) => ({
        id: leadgenFormId,
        name: `${campaign.name} - Leadgen Form`,
        status: 'ACTIVE' // Campaigns with leadgen forms are typically active
      }));
    } catch (error) {
      console.error(`❌ Error fetching campaign forms for ${account.account_name}:`, error);
      return [];
    }
  }
  
  /**
   * Check form status with multiple validation methods
   */
  private static async checkFormStatus(formId: string, accessToken: string): Promise<FormStatus | null> {
    try {
      // Check cache first
      const cached = this.formStatusCache.get(formId);
      if (cached && (Date.now() - new Date(cached.lastChecked).getTime()) < this.FORM_CACHE_DURATION) {
        return cached;
      }
      
      // Method 1: Direct form status check
      const formStatus = await this.getFormStatus(formId, accessToken);
      
      // Method 2: Check recent lead activity
      const recentActivity = await this.checkRecentActivity(formId, accessToken);
      
      // Method 3: Check associated campaign status
      const campaignStatus = await this.checkCampaignStatus(formId, accessToken);
      
      // Determine final status with confidence level
      const finalStatus = this.determineFormStatus(formStatus, recentActivity, campaignStatus);
      
      // Cache the result
      this.formStatusCache.set(formId, finalStatus);
      
      return finalStatus;
      
    } catch (error) {
      console.error(`❌ Error checking form status for ${formId}:`, error);
      return null;
    }
  }
  
  /**
   * Get direct form status from Facebook API
   */
  private static async getFormStatus(formId: string, accessToken: string): Promise<any> {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${formId}?fields=id,name,status,leads_count,created_time&access_token=${accessToken}`
      );
      
      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error(`❌ Error fetching form status for ${formId}:`, error);
      return null;
    }
  }
  
  /**
   * Check recent lead activity
   */
  private static async checkRecentActivity(formId: string, accessToken: string): Promise<any> {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${formId}/leads?fields=created_time&limit=5&access_token=${accessToken}`
      );
      
      if (!response.ok) {
        return { recentLeads: 0, lastLeadTime: null };
      }
      
      const data = await response.json();
      const recentLeads = data.data?.length || 0;
      const lastLeadTime = data.data?.[0]?.created_time || null;
      
      return { recentLeads, lastLeadTime };
    } catch (error) {
      console.error(`❌ Error checking recent activity for ${formId}:`, error);
      return { recentLeads: 0, lastLeadTime: null };
    }
  }
  
  /**
   * Check associated campaign status
   */
  private static async checkCampaignStatus(formId: string, accessToken: string): Promise<any> {
    try {
      // This is a simplified check - in reality, you'd need to find campaigns associated with this form
      // For now, we'll assume forms without campaign association are still valid
      return { campaignStatus: 'UNKNOWN', campaignId: null };
    } catch (error) {
      console.error(`❌ Error checking campaign status for ${formId}:`, error);
      return { campaignStatus: 'UNKNOWN', campaignId: null };
    }
  }
  
  /**
   * Determine final form status with confidence level
   */
  private static determineFormStatus(formData: any, activity: any, campaign: any): FormStatus {
    const now = new Date().toISOString();
    
    // Primary indicator: Facebook's status field
    const facebookStatus = formData?.status || 'UNKNOWN';
    
    // Secondary indicator: Recent activity
    const hasRecentActivity = activity.recentLeads > 0;
    const lastLeadTime = activity.lastLeadTime;
    
    // Determine confidence and final status
    let finalStatus: 'ACTIVE' | 'PAUSED' | 'DELETED';
    let confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    
    if (facebookStatus === 'ACTIVE' && hasRecentActivity) {
      finalStatus = 'ACTIVE';
      confidence = 'HIGH';
    } else if (facebookStatus === 'ACTIVE' && !hasRecentActivity) {
      finalStatus = 'ACTIVE';
      confidence = 'MEDIUM';
    } else if (facebookStatus === 'PAUSED') {
      finalStatus = 'PAUSED';
      confidence = 'HIGH';
    } else if (facebookStatus === 'DELETED') {
      finalStatus = 'DELETED';
      confidence = 'HIGH';
    } else {
      finalStatus = 'PAUSED';
      confidence = 'LOW';
    }
    
    return {
      formId: formData?.id || 'unknown',
      formName: formData?.name || 'Unknown Form',
      status: finalStatus,
      lastChecked: now,
      lastLeadTime: lastLeadTime,
      leadCount: formData?.leads_count || 0,
      confidence: confidence
    };
  }
  
  /**
   * Store active forms for lead fetching service
   */
  private static async storeActiveForms(activeFormIds: string[]): Promise<void> {
    try {
      const fs = await import('fs');
      const path = await import('path');
      
      const dataDir = path.join(process.cwd(), 'data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      
      const filePath = path.join(dataDir, 'active-leadgen-forms.json');
      const data = {
        activeFormIds,
        lastUpdated: new Date().toISOString(),
        count: activeFormIds.length
      };
      
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
      
      console.log(`💾 Stored ${activeFormIds.length} active leadgen form IDs`);
      
    } catch (error) {
      console.error('❌ Error storing active forms:', error);
    }
  }
  
  /**
   * Get stored active forms
   */
  static async getActiveForms(): Promise<string[]> {
    try {
      const fs = await import('fs');
      const path = await import('path');
      
      const filePath = path.join(process.cwd(), 'data', 'active-leadgen-forms.json');
      
      if (!fs.existsSync(filePath)) {
        console.log('⚠️ No active forms file found');
        return [];
      }
      
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return data.activeFormIds || [];
      
    } catch (error) {
      console.error('❌ Error reading active forms:', error);
      return [];
    }
  }
}
