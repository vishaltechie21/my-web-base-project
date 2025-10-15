import dotenv from "dotenv";
dotenv.config();

import express from 'express';
import cors from 'cors';
import { exec } from 'child_process';
import { SERVER_CONFIG } from './src/config/constants.js';
import { KeepAliveService } from './src/services/keepAliveService.js';
import googleAdsRoutes from './src/routes/googleAds.js';
import webhookRoutes from './src/routes/webhooks.js';
import notificationRoutes from './src/routes/notifications.js';
import xAdsRoutes from './src/routes/xAds.js';
import websiteLeadRoutes from './src/routes/websiteLead.js';
import whatsappRoutes from './src/routes/whatsapp.js';
import fcmPushRoutes from './src/routes/fcmPush.js';
import facebookLeadAdsRoutes from './src/routes/facebookLeadAds.js';
import { FacebookLeadAdsWebhook } from './src/webhook/facebookLeadAdsWebhook.js';
import { OptimizedCampaignMonitoringService } from './src/services/optimizedCampaignMonitoringService.js';
import { OptimizedLeadFetchingService } from './src/services/optimizedLeadFetchingService.js';

const app = express();

// Middleware
app.use(cors());
app.use(express.json());


// server test 
app.get("/", (req, res) => {
  res.send("Server runninng!")
})

// Direct Facebook webhook routes (Facebook expects /webhook, not /webhook/facebook-leadgen)
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  console.log('🔍 Facebook webhook verification request:', { mode, token, challenge });

  if (mode === 'subscribe' && token === 'test_webhook_token_123') {
    console.log('✅ Facebook webhook verified successfully!');
    res.status(200).send(challenge);
  } else {
    console.log('❌ Facebook webhook verification failed');
    res.sendStatus(403);
  }
});

app.post('/webhook', (req, res) => {
  console.log('=== FACEBOOK WEBHOOK POST RECEIVED ===');
  console.log('Timestamp:', new Date().toISOString());
  console.log('Body:', JSON.stringify(req.body, null, 2));
  
  // Forward to your existing webhook handler
  FacebookLeadAdsWebhook.handleWebhook(req, res);
});

// Routes
app.use('/api/google-ads', googleAdsRoutes);
app.use('/webhook', webhookRoutes);
app.use('/webhooks', notificationRoutes);

//  routes
app.use('/api/x-ads', xAdsRoutes);
app.use('/api/website-lead', websiteLeadRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/fcm', fcmPushRoutes);
app.use('/api/facebook-leadads', facebookLeadAdsRoutes);

// Start server with proper shutdown handling and port conflict resolution
const startServer = () => {
  const server = app.listen(SERVER_CONFIG.PORT, () => {
    console.log('🚀 RushClick CRM Custom Backend Server Started');
    console.log('==============================================');
    console.log(`Port: ${SERVER_CONFIG.PORT}`);
    console.log(`Health Check: http://localhost:${SERVER_CONFIG.PORT}/api/google-ads/health`);
    console.log(`Debug Config: http://localhost:${SERVER_CONFIG.PORT}/api/google-ads/debug/google-ads-config`);
    console.log(`Google Ads Webhook URL: http://localhost:${SERVER_CONFIG.PORT}/webhook/google-ads`);
    console.log(`Facebook Lead Ads Webhook URL: http://localhost:${SERVER_CONFIG.PORT}/webhook`);
    console.log(`Facebook Lead Ads Webhook URL (Legacy): http://localhost:${SERVER_CONFIG.PORT}/webhook/facebook-leadgen`);
    console.log(`Meta Ads Campaign Webhook URL: http://localhost:${SERVER_CONFIG.PORT}/webhook/meta-ads/campaigns`);
    console.log(`Test URLs:`);
    console.log(`  - Google Ads: http://localhost:${SERVER_CONFIG.PORT}/webhook/test`);
    console.log(`  - Facebook Lead Ads: http://localhost:${SERVER_CONFIG.PORT}/webhook/facebook-leadgen/test`);
    console.log(`  - Facebook Form ID: http://localhost:${SERVER_CONFIG.PORT}/webhook/facebook-leadgen/form-id`);
    console.log(`  - Facebook All Forms: http://localhost:${SERVER_CONFIG.PORT}/webhook/facebook-leadgen/all-forms`);
    console.log(`  - Meta Ads Campaigns: http://localhost:${SERVER_CONFIG.PORT}/webhook/meta-ads/campaigns/test`);
    console.log(`  - Meta Ads Token Check: http://localhost:${SERVER_CONFIG.PORT}/webhook/meta-ads/campaigns/check-tokens`);
    console.log(`Notification Webhook URL: http://localhost:${SERVER_CONFIG.PORT}/webhooks/notifications`);
    console.log('==============================================');
    console.log('✅ Server is ready to receive webhooks from all platforms!');

    // OPTIMIZED FACEBOOK LEADS SYSTEM
    // Start optimized campaign monitoring (15 minutes) - finds active forms
    OptimizedCampaignMonitoringService.startMonitoring();
    
    // Start optimized lead fetching (10 minutes) - fetches new leads from active forms
    OptimizedLeadFetchingService.startFetching();
    
    console.log('🚀 Optimized Facebook Leads System Started:');
    console.log('  📊 Campaign Monitoring: Every 15 minutes (finds active forms)');
    console.log('  📨 Lead Fetching: Every 10 minutes (fetches new leads)');
    console.log('  🎯 Benefits: 85-90% reduction in API calls, faster processing');

    // LEGACY SYSTEM (commented out - can be removed after testing)
    /*
    // Auto-fetch Facebook leads every 10 minutes
    setInterval(() => {
      console.log('⏰ Facebook auto-fetch timer triggered');
      FacebookLeadAdsWebhook.fetchAllLeadsFromForm();
    }, 10 * 60 * 1000);

    // Initial Facebook lead fetch after 5 seconds
    setTimeout(() => {
      console.log('\n🚀 Performing initial Facebook lead fetch...');
      FacebookLeadAdsWebhook.fetchAllLeadsFromForm();
    }, 5000);

    // Auto-monitor Meta Ads campaigns every 15 minutes
    setInterval(async () => {
      console.log('⏰ Meta Ads campaign monitoring timer triggered');
      try {
        const { MetaAdsAPI } = await import('./src/services/metaAdsService.js');
        const { supabase } = await import('./src/config/database.js');
        
        // Get all active Meta Ads accounts
        const { data: adAccounts } = await supabase
          .from('ad_accounts')
          .select('*')
          .eq('platform', 'meta_ads')
          .eq('is_active', true);

        if (adAccounts && adAccounts.length > 0) {
          const metaAdsAPI = new MetaAdsAPI();
          
          for (const account of adAccounts) {
            try {
              console.log(`🔍 Monitoring campaigns for account: ${account.account_name}`);
              const campaignsWithLeadgen = await metaAdsAPI.monitorNewActiveCampaigns(
                account.access_token, 
                account.account_id
              );
              
              // Auto-fetch leads for campaigns with leadgen forms
              for (const { campaign, leadgenFormId } of campaignsWithLeadgen) {
                console.log(`🚀 Auto-fetching leads for campaign ${campaign.name} from form ${leadgenFormId}`);
                await FacebookLeadAdsWebhook.fetchAllLeadsFromFormById(leadgenFormId);
              }
            } catch (error) {
              console.error(`❌ Error monitoring account ${account.account_name}:`, error);
            }
          }
        } else {
          console.log('⚠️ No active Meta Ads accounts found for monitoring');
        }
      } catch (error) {
        console.error('❌ Error in Meta Ads campaign monitoring:', error);
      }
    }, 15 * 60 * 1000);
    */ // Every 15 minutes

    // Token expiration monitoring - runs every 6 hours
    setInterval(async () => {
      console.log('🔍 Meta Ads token expiration check...');
      try {
        const { MetaAdsAPI } = await import('./src/services/metaAdsService.js');
        const { supabase } = await import('./src/config/database.js');
        
        // Get all active Meta Ads accounts
        const { data: adAccounts } = await supabase
          .from('ad_accounts')
          .select('*')
          .eq('platform', 'meta_ads')
          .eq('is_active', true);

        if (adAccounts && adAccounts.length > 0) {
          console.log(`📊 Checking ${adAccounts.length} Meta Ads accounts for token expiration`);
          
          for (const account of adAccounts) {
            try {
              console.log(`\n🔍 Checking token for account: ${account.account_name}`);
              console.log(`   Account ID: ${account.account_id}`);
              console.log(`   Token expires at: ${account.token_expires_at || 'Not set'}`);
              
              // Check token expiration
              const { isExpired, daysUntilExpiry, shouldRefresh } = MetaAdsAPI.checkTokenExpiration(
                account.access_token,
                account.token_expires_at
              );
              
              if (isExpired) {
                console.log(`❌ TOKEN EXPIRED for ${account.account_name}! Immediate action required.`);
              } else if (shouldRefresh) {
                console.log(`⚠️ Token expires in ${daysUntilExpiry} days for ${account.account_name} - refresh recommended`);
                
                // Attempt token refresh if refresh token is available
                if (account.refresh_token) {
                  try {
                    console.log(`🔄 Attempting token refresh for ${account.account_name}...`);
                    const newTokenData = await MetaAdsAPI.refreshAccessToken(account.refresh_token);
                    
                    // Update token in database
                    const { error: updateError } = await supabase
                      .from('ad_accounts')
                      .update({ 
                        access_token: newTokenData.access_token,
                        token_expires_at: new Date(Date.now() + newTokenData.expires_in * 1000).toISOString()
                      })
                      .eq('id', account.id);
                    
                    if (updateError) {
                      console.error(`❌ Failed to update token in database for ${account.account_name}:`, updateError);
                    } else {
                      console.log(`✅ Token refreshed and updated for ${account.account_name}`);
                    }
                  } catch (refreshError) {
                    console.error(`❌ Token refresh failed for ${account.account_name}:`, refreshError);
                  }
                } else {
                  console.log(`⚠️ No refresh token available for ${account.account_name} - manual refresh required`);
                }
              } else {
                console.log(`✅ Token valid for ${account.account_name} (${daysUntilExpiry} days remaining)`);
              }
            } catch (error) {
              console.error(`❌ Error checking token for ${account.account_name}:`, error);
            }
          }
        } else {
          console.log('⚠️ No active Meta Ads accounts found for token monitoring');
        }
        
        console.log('🔍 Token expiration check complete\n');
      } catch (error) {
        console.error('❌ Error in token expiration monitoring:', error);
      }
    }, 6 * 60 * 60 * 1000); // Every 6 hours
  });

  // Handle port conflict
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`❌ Port ${SERVER_CONFIG.PORT} is already in use`);
      console.log('🔄 Attempting to find and kill the process using this port...');

      // Try to find and kill the process using this port
      exec(`lsof -ti:${SERVER_CONFIG.PORT}`, (error: any, stdout: string) => {
        if (!error && stdout.trim()) {
          const pid = stdout.trim();
          console.log(`🔍 Found process ${pid} using port ${SERVER_CONFIG.PORT}`);
          exec(`kill -9 ${pid}`, (killError: any) => {
            if (!killError) {
              console.log(`✅ Successfully killed process ${pid}`);
              console.log('🔄 Retrying server start in 2 seconds...');
              setTimeout(() => {
                startServer();
              }, 2000);
            } else {
              console.log(`❌ Failed to kill process ${pid}:`, killError.message);
              console.log('💡 Please manually kill the process or use a different port');
              process.exit(1);
            }
          });
        } else {
          console.log('❌ Could not find process using this port');
          console.log('💡 Please check if another server is running or use a different port');
          process.exit(1);
        }
      });
    } else {
      console.error('💥 Server error:', err);
      process.exit(1);
    }
  });

  return server;
};

const server = startServer();

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, shutting down gracefully...');
  KeepAliveService.stop();
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received, shutting down gracefully...');
  KeepAliveService.stop();
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception:', err);
  server.close(() => {
    process.exit(1);
  });
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
  server.close(() => {
    process.exit(1);
  });
});

console.log('Environment variables check:');
console.log('WHATSAPP_ACCESS_TOKEN:', process.env.WHATSAPP_ACCESS_TOKEN ? 'Set' : 'Not Set');
console.log('WHATSAPP_PHONE_NUMBER_ID:', process.env.WHATSAPP_PHONE_NUMBER_ID ? 'Set' : 'Not Set');
console.log('FACEBOOK_PAGE_ACCESS_TOKEN:', process.env.FACEBOOK_PAGE_ACCESS_TOKEN ? 'Set' : 'Not Set');
console.log('FACEBOOK_LEADGEN_FORM_ID:', process.env.FACEBOOK_LEADGEN_FORM_ID ? 'Set' : 'Not Set');
