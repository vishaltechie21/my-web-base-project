import cron from 'node-cron';
import { supabase } from '../config/database.js';
import { GoogleAdsAPI } from '../services/googleAdsService.js';
import { LeadTransformer } from '../utils/leadUtils.js';
import { notifyNewLeadToOrganization } from '../services/notificationService.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface AdAccount {
  id: string;
  account_id: string;
  account_name: string;
  access_token: string;
  refresh_token: string;
  token_expires_at: string;
  [key: string]: any;
}

// Helper function to refresh access token if needed
async function refreshTokenIfNeeded(account: AdAccount): Promise<string> {
  // Check if token is expired or about to expire
  const now = new Date();
  const expiresAt = account.token_expires_at ? new Date(account.token_expires_at) : null;

  if (!expiresAt || now >= expiresAt) {
    console.log(`🔄 Refreshing access token for account ${account.account_id}...`);

    try {
      // Refresh the token using Google OAuth2
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_ADS_CLIENT_ID || '',
          client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET || '',
          refresh_token: account.refresh_token,
          grant_type: 'refresh_token',
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to refresh token');
      }

      const data = await response.json() as { access_token: string; expires_in: number };

      // Update the access token in database
      await supabase
        .from('ad_accounts')
        .update({
          access_token: data.access_token,
          token_expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
        })
        .eq('id', account.id);

      console.log(`✅ Access token refreshed for account ${account.account_id}`);
      return data.access_token;
    } catch (error) {
      console.error(`❌ Failed to refresh token for account ${account.account_id}:`, error);
      throw error;
    }
  }

  return account.access_token;
}

// Helper functions to sync data
async function syncCampaignsForAccount(account: AdAccount, accessToken: string): Promise<void> {
  console.log(`📊 Syncing campaigns for account ${account.account_id}...`);

  try {
    const campaigns = await GoogleAdsAPI.getCampaignsWithMetrics(accessToken, account.account_id as string);

    for (const result of campaigns) {
      const typedResult = result as Record<string, any>;
      const campaign = typedResult.campaign;
      const budget = typedResult.campaignBudget;
      const metrics = typedResult.metrics;

      await supabase
        .from('google_ads_campaigns')
        .upsert({
          ad_account_id: account.id as string,
          campaign_id: campaign.id.toString(),
          campaign_name: campaign.name,
          status: campaign.status,
          campaign_type: campaign.advertisingChannelType,
          budget_amount_micros: budget?.amountMicros || 0,
          budget_type: budget?.type || 'UNSPECIFIED',
          bidding_strategy_type: campaign.biddingStrategyType || 'UNSPECIFIED',
          start_date: campaign.startDate,
          end_date: campaign.endDate,
          target_cpa_micros: campaign.targetCpa?.targetCpaMicros,
          target_roas: campaign.targetRoas?.targetRoas,
          impressions: metrics?.impressions || 0,
          clicks: metrics?.clicks || 0,
          cost_micros: metrics?.costMicros || 0,
          conversions: metrics?.conversions || 0,
          conversions_value: metrics?.conversionsValue || 0,
          ctr: metrics?.ctr || 0,
          average_cpc_micros: metrics?.averageCpc || 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,campaign_id'
        });
    }

    console.log(`✅ Synced ${campaigns.length} campaigns for account ${account.account_id}`);
  } catch (error) {
    console.error(`❌ Failed to sync campaigns for account ${account.account_id}:`, error);
    throw error;
  }
}

async function syncAdGroupsForAccount(account: AdAccount, accessToken: string): Promise<void> {
  console.log(`📊 Syncing ad groups for account ${account.account_id}...`);

  try {
    const adGroups = await GoogleAdsAPI.getAdGroups(accessToken, account.account_id as string);

    for (const result of adGroups) {
      const typedResult = result as Record<string, any>;
      const adGroup = typedResult.adGroup;
      const campaign = typedResult.campaign;
      const metrics = typedResult.metrics;

      await supabase
        .from('google_ads_ad_groups')
        .upsert({
          ad_account_id: account.id as string,
          campaign_id: campaign.id.toString(),
          ad_group_id: adGroup.id.toString(),
          ad_group_name: adGroup.name,
          status: adGroup.status,
          type: adGroup.type,
          cpc_bid_micros: adGroup.cpcBidMicros,
          impressions: metrics?.impressions || 0,
          clicks: metrics?.clicks || 0,
          cost_micros: metrics?.costMicros || 0,
          conversions: metrics?.conversions || 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,ad_group_id'
        });
    }

    console.log(`✅ Synced ${adGroups.length} ad groups for account ${account.account_id}`);
  } catch (error) {
    console.error(`❌ Failed to sync ad groups for account ${account.account_id}:`, error);
    throw error;
  }
}

async function syncKeywordsForAccount(account: AdAccount, accessToken: string): Promise<void> {
  console.log(`📊 Syncing keywords for account ${account.account_id}...`);

  try {
    const keywords = await GoogleAdsAPI.getKeywordsWithMetrics(accessToken, account.account_id as string);

    for (const result of keywords) {
      const typedResult = result as Record<string, any>;
      const criterion = typedResult.adGroupCriterion;
      const campaign = typedResult.campaign;
      const adGroup = typedResult.adGroup;
      const metrics = typedResult.metrics;

      if (!criterion || !criterion.keyword) continue;

      await supabase
        .from('google_ads_keywords')
        .upsert({
          ad_account_id: account.id as string,
          ad_group_id: adGroup.id.toString(),
          campaign_id: campaign.id.toString(),
          criterion_id: criterion.criterionId.toString(),
          keyword_text: criterion.keyword.text,
          match_type: criterion.keyword.matchType,
          status: criterion.status,
          cpc_bid_micros: criterion.cpcBidMicros,
          quality_score: criterion.qualityInfo?.qualityScore,
          impressions: metrics?.impressions || 0,
          clicks: metrics?.clicks || 0,
          cost_micros: metrics?.costMicros || 0,
          conversions: metrics?.conversions || 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,criterion_id'
        });
    }

    console.log(`✅ Synced ${keywords.length} keywords for account ${account.account_id}`);
  } catch (error) {
    console.error(`❌ Failed to sync keywords for account ${account.account_id}:`, error);
    throw error;
  }
}

async function syncAdsForAccount(account: AdAccount, accessToken: string): Promise<void> {
  console.log(`📊 Syncing ads for account ${account.account_id}...`);

  try {
    const ads = await GoogleAdsAPI.getAds(accessToken, account.account_id as string);

    for (const result of ads) {
      const typedResult = result as Record<string, any>;
      const adGroupAd = typedResult.adGroupAd;
      const ad = adGroupAd?.ad;
      const campaign = typedResult.campaign;
      const adGroup = typedResult.adGroup;
      const metrics = typedResult.metrics;

      if (!ad) continue;

      await supabase
        .from('google_ads_ads')
        .upsert(
          {
            ad_account_id: account.id as string,
            ad_group_id: adGroup?.id?.toString?.() ?? '',
            campaign_id: campaign?.id?.toString?.() ?? '',
            ad_id: ad.id.toString(),
            ad_type: ad.type,
            status: adGroupAd.status,
            headlines: ad.responsiveSearchAd?.headlines || [],
            descriptions: ad.responsiveSearchAd?.descriptions || [],
            final_urls: ad.finalUrls || [],
            impressions: metrics?.impressions || 0,
            clicks: metrics?.clicks || 0,
            cost_micros: metrics?.costMicros || 0,
            conversions: metrics?.conversions || 0,
            last_synced_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'ad_account_id,ad_id' }
        );
    }

    console.log(`✅ Synced ${ads.length} ads for account ${account.account_id}`);
  } catch (error) {
    console.error(`❌ Failed to sync ads for account ${account.account_id}:`, error);
    throw error;
  }
}

async function syncLeadsForAccount(account: AdAccount, accessToken: string): Promise<number> {
  console.log(`📊 Syncing leads for account ${account.account_id}...`);

  try {
    const leads = await GoogleAdsAPI.getLeads(accessToken, account.account_id as string);
    if (!leads || leads.length === 0) return 0;

    // Get organization ID for the user who owns the ad account
    const { data: userData } = await supabase
      .from('users')
      .select('organization_id, id, role')
      .eq('id', account.user_id)
      .single();

    const organizationId = userData?.role === 'organization' ? userData.id : userData?.organization_id;

    if (!organizationId) {
      console.error(`❌ Could not find organization ID for user ${account.user_id}`);
      return 0;
    }

    let syncedCount = 0;

    for (const leadData of leads) {
      try {
        const transformedLead = LeadTransformer.transformGoogleAdsLead(leadData);
        transformedLead.organization_id = organizationId;

        if (transformedLead.ad_lead_id) {
          const { data: existingLead } = await supabase
            .from('leads')
            .select('id')
            .eq('ad_lead_id', transformedLead.ad_lead_id)
            .eq('organization_id', organizationId)
            .maybeSingle();

          if (!existingLead) {
            const { data: newLead, error: insertError } = await supabase
              .from('leads')
              .insert(transformedLead)
              .select()
              .single();

            if (insertError) {
              console.error('❌ Error inserting lead:', insertError);
              continue;
            }

            syncedCount++;

            // Notify organization stakeholders
            await notifyNewLeadToOrganization({
              leadId: newLead.id,
              leadName: newLead.full_name || `${newLead.first_name} ${newLead.last_name}`,
              leadSource: newLead.lead_source || 'Google Ads',
              organizationId: organizationId,
              leadEmail: newLead.email,
              leadPhone: newLead.phone
            });
          }
        }
      } catch (err) {
        console.error('❌ Error processing lead during auto-sync:', err);
      }
    }

    console.log(`✅ Synced ${syncedCount} new leads for account ${account.account_id}`);
    return syncedCount;
  } catch (error) {
    console.error(`❌ Failed to sync leads for account ${account.account_id}:`, error);
    throw error;
  }
}

// Hourly sync job - runs every hour
export function initializeGoogleAdsSyncJob() {
  console.log('📅 Initializing Google Ads hourly sync job...');

  // Run every hour at the start of the hour
  cron.schedule('0 * * * *', async () => {
    // console.log('🔄 Running Google Ads hourly sync...');
    
    try {
      // Get all active Google Ads accounts
      const { data: accounts, error } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'google_ads')
        .eq('is_active', true);

        if (error) {
        console.error('❌ Failed to fetch Google Ads accounts:', error);
        return;
      }

      if (!accounts || accounts.length === 0) {
        // console.log('ℹ️ No active Google Ads accounts to sync');
        return;
      }

      // console.log(`📊 Found ${accounts.length} active Google Ads account(s) to sync`);

      for (const account of accounts) {
        // console.log(`\n🔄 Starting sync for account: ${account.account_name} (${account.account_id})`);

        try {
          // Create sync history record
          const { data: syncRecord } = await supabase
            .from('google_ads_sync_history')
            .insert({
              ad_account_id: account.id,
              sync_type: 'hourly_auto',
              status: 'in_progress',
            })
            .select()
            .single();

          // Refresh access token if needed
          const accessToken = await refreshTokenIfNeeded(account);

          // Sync campaigns
          await syncCampaignsForAccount(account, accessToken);

          // Sync ad groups
          await syncAdGroupsForAccount(account, accessToken);

          // Sync keywords
          await syncKeywordsForAccount(account, accessToken);

          // Sync ads
          await syncAdsForAccount(account, accessToken);

          // Sync leads
          const leadsSyncedCount = await syncLeadsForAccount(account, accessToken);
          // console.log(`✅ Job: Finished syncing ${leadsSyncedCount} leads for account ${account.account_id}`);

          // Update last_sync_at
          await supabase
            .from('ad_accounts')
            .update({ last_sync_at: new Date().toISOString() })
            .eq('id', account.id);

          // Update sync history
          if (syncRecord) {
            await supabase
              .from('google_ads_sync_history')
              .update({
                status: 'completed',
                completed_at: new Date().toISOString(),
              })
              .eq('id', syncRecord.id);
          }

          // console.log(`✅ Successfully synced account ${account.account_id}`);
        } catch (error) {
          console.error(`❌ Failed to sync account ${account.account_id}:`, error);

          // Log the error in sync history
          await supabase
            .from('google_ads_sync_history')
            .insert({
              ad_account_id: account.id,
              sync_type: 'hourly_auto',
              status: 'failed',
              error_message: error instanceof Error ? error.message : 'Unknown error',
              completed_at: new Date().toISOString(),
            });
        }
      }

      // console.log('\n✅ Hourly sync job completed');
    } catch (error) {
      console.error('❌ Error in hourly sync job:', error);
    }
  });

  console.log('✅ Google Ads hourly sync job initialized');
}
