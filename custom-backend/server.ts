import dotenv from "dotenv";
// Load environment variables from root directory
dotenv.config({ path: '../.env' }); 
// console.log('🔧 Environment Variables Check:');
// console.log('SMTP_USER:', process.env.SMTP_USER);
// console.log('SMTP_PASS:', process.env.SMTP_PASS ? 'SET' : 'NOT SET');
// console.log('EMAIL_FROM:', process.env.EMAIL_FROM);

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
import notificationWebhookRoutes from './src/routes/notificationWebhook.js';
import emailRoutes from './src/routes/email.js';
import tataTeleRoutes from './src/routes/tataTele.js';

const app = express();

// Global monitoring variables
let errorCount = 0;
let leadProcessedCount = 0;

// Middleware
app.use(cors());
app.use(express.json());


// General health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    service: 'RushClick CRM Backend',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// server test 
app.get("/", (req, res) => {
  res.send("Server runninng!")
})

// Health check endpoint for keep-alive service
app.get("/api/google-ads/health", (req, res) => {
  res.status(200).json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.version
  });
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
app.use('/webhook/notification', notificationWebhookRoutes);
app.use('/api/email', emailRoutes);
app.use('/', tataTeleRoutes);

<<<<<<< HEAD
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
    console.log(`Tata Tele Webhook: http://localhost:${SERVER_CONFIG.PORT}/webhook/tata-tele`);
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

    // Start keep-alive service to prevent Render cold starts
    KeepAliveService.start();
    console.log('🔄 Keep-alive service started - server will stay warm');

    // OPTIMIZED FACEBOOK LEADS SYSTEM
    // Enhanced polling with better efficiency
    
    // Auto-fetch Facebook leads every 10 minutes (optimized)
    setInterval(() => {
      console.log('\n' + '─'.repeat(60));
      console.log('⏰ FACEBOOK LEADS AUTO-FETCH TIMER TRIGGERED (10 min)');
      console.log('─'.repeat(60));
      FacebookLeadAdsWebhook.fetchAllLeadsFromForm('webhook-fallback');
    }, 10 * 60 * 1000);

    // Auto-monitor Meta Ads campaigns every 15 minutes (optimized)
    setInterval(async () => {
      console.log('\n' + '─'.repeat(60));
      console.log('⏰ META ADS CAMPAIGN MONITORING TIMER TRIGGERED (15 min)');
      console.log('─'.repeat(60));
      try {
        const { MetaAdsAPI } = await import('./src/services/metaAdsService.js');
        const { ActiveFormsCacheService } = await import('./src/services/activeFormsCacheService.js');
        const { supabase } = await import('./src/config/database.js');
        
        // Get all active Meta Ads accounts
        const { data: adAccounts } = await supabase
          .from('ad_accounts')
          .select('*')
          .eq('platform', 'meta_ads')
          .eq('is_active', true);

        if (adAccounts && adAccounts.length > 0) {
          const metaAdsAPI = new MetaAdsAPI();
          
          // Filter out test accounts (like Priya Saini)
          const productionAccounts = adAccounts.filter(account => 
            !account.account_name.toLowerCase().includes('priya') &&
            !account.account_name.toLowerCase().includes('test') &&
            !account.account_name.toLowerCase().includes('demo')
          );
          
          if (productionAccounts.length === 0) {
            console.log('⚠️ No production Meta Ads accounts found (test accounts filtered out)');
            console.log('🔄 Using direct form detection from Facebook Page...');
            await detectFormsDirectly();
            return;
          }
          
          console.log(`📊 Found ${productionAccounts.length} production Meta Ads accounts (${adAccounts.length - productionAccounts.length} test accounts filtered out)`);
          
          for (const account of productionAccounts) {
            try {
              console.log(`🔍 Monitoring campaigns for account: ${account.account_name}`);
              
              // Get leadgen forms from account (now with resilient error handling)
              const leadForms = await metaAdsAPI.getLeadForms(account.access_token, account.account_id);
              console.log(`📋 Found ${leadForms.length} leadgen forms for account ${account.account_name}`);
              
              // Get campaigns with leadgen forms (now with resilient error handling)
              const campaignsWithLeadgen = await metaAdsAPI.monitorNewActiveCampaigns(
                account.access_token, 
                account.account_id
              );
              
              console.log(`🎯 Found ${campaignsWithLeadgen.length} active campaigns with leadgen forms`);
              
              // Store active forms in cache for lead fetching
              campaignsWithLeadgen.forEach(({ campaign, leadgenFormId }) => {
                console.log(`📊 Campaign: ${campaign.name} | Form ID: ${leadgenFormId}`);
                
                // Find the form name from leadForms array
                const formInfo = leadForms.find(form => form.id === leadgenFormId);
                const formName = formInfo?.name || `Form ${leadgenFormId}`;
                
                // Add to active forms cache
                ActiveFormsCacheService.addActiveForm({
                  formId: leadgenFormId,
                  formName: formName,
                  accountId: account.account_id,
                  accountName: account.account_name,
                  campaignId: campaign.campaignId,
                  campaignName: campaign.name
                });
              });
              
            } catch (error) {
              console.error(`⚠️ Error monitoring account ${account.account_name}:`, error);
              console.log(`🔄 Continuing with other accounts despite this error`);
              // Continue processing other accounts instead of stopping the entire monitoring cycle
            }
          }
          
          // Log cache status after monitoring
          ActiveFormsCacheService.logCacheStatus();
          
        } else {
          console.log('⚠️  No active Meta Ads accounts found for monitoring');
          console.log('🔄 Using direct form detection from Facebook Page...');
          
          // Direct form detection using Page ID
          await detectFormsDirectly();
        }
      } catch (error) {
        console.error('❌ Error in Meta Ads campaign monitoring:', error);
      }
    }, 15 * 60 * 1000);
    
    // Direct form detection function
    const detectFormsDirectly = async () => {
      try {
        const { MetaAdsAPI } = await import('./src/services/metaAdsService.js');
        const { ActiveFormsCacheService } = await import('./src/services/activeFormsCacheService.js');
        
        const businessManagerId = process.env.FACEBOOK_BUSINESS_MANAGER_ID || '3742628306040446';
        const pageId = process.env.FACEBOOK_PAGE_ID || '849032321617972';
        const accessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN || 'EAALpTDvTlugBPm1HZAzt9ii0hBg3lmQ13AZBbQDe9xkYYl0xHggjAei8CZCVFKc3OOecPmk2NWkaUMKqfvmhdrj2gU2ZCKgwvdRJbDSZA8ZAmQnB4CvMKbgJwOooi9ssvTKPRvhMJJkmEeJjk7wdZC45dTMZBSDTS183aPqPocxCRoVWZBQMOCmXTHkjuaAhTNUyDxKq8m4f2';
        
        console.log(`🔍 Detecting forms directly from Facebook Page: ${pageId}`);
        console.log(`🔑 Using Page Access Token: ${accessToken.substring(0, 20)}...`);
        
        const metaAdsAPI = new MetaAdsAPI();
        
        // Get all leadgen forms from Page (not Business Manager)
        console.log('📡 Fetching forms from Facebook Graph API...');
        const leadForms = await metaAdsAPI.getLeadForms(accessToken, pageId);
        console.log(`📋 Found ${leadForms.length} leadgen forms in Facebook Page`);
        
        // If no forms found, log helpful information but don't stop the system
        if (leadForms.length === 0) {
          console.log('⚠️ No leadgen forms found in Facebook Page');
          console.log('💡 This could mean:');
          console.log('   • No forms exist on this Page');
          console.log('   • Access token doesn\'t have permission to view forms');
          console.log('   • Forms are on a different Page');
          console.log('   • API access is blocked (as seen in logs)');
          console.log('🔄 System will continue operating despite this issue');
          return;
        }
        
        console.log('\n📋 Forms detected:');
        leadForms.forEach((form, index) => {
          console.log(`   ${index + 1}. ${form.name} (${form.id}) - Status: ${form.status}`);
        });
        
        console.log('\n🔄 Adding forms to cache...');
        // Add all forms to cache
        leadForms.forEach(form => {
          ActiveFormsCacheService.addActiveForm({
            formId: form.id,
            formName: form.name,
            accountId: pageId,
            accountName: 'Facebook Page',
            campaignId: 'direct_detection',
            campaignName: 'Direct Form Detection'
          });
          console.log(`✅ Added form to cache: ${form.name} (${form.id}) - Status: ${form.status}`);
        });
        
        console.log(`\n🎯 Successfully cached ${leadForms.length} forms for lead fetching`);
        
        // Log cache status
        ActiveFormsCacheService.logCacheStatus();
        
      } catch (error) {
        console.error('❌ Error in direct form detection:', error);
      }
    };
    
    console.log('\n' + '='.repeat(80));
    console.log('🚀 RUSHCLICK CRM - FACEBOOK LEADS SYSTEM STARTED');
    console.log('='.repeat(80));
    console.log('📊 Campaign Monitoring: Every 15 minutes (finds & caches active forms)');
    console.log('📨 Lead Fetching: Every 10 minutes (fetches from ALL active forms)');
    console.log('🎯 Benefits: Only active forms, better efficiency, comprehensive coverage');
    console.log('='.repeat(80) + '\n');

    // Enhanced monitoring and health logging
    let minutesElapsed = 0;
    let lastHealthCheck = Date.now();
    
    const countdownInterval = setInterval(() => {
      minutesElapsed++;
      const remainingMonitoring = 15 - (minutesElapsed % 15);
      const remainingLeadFetch = 10 - (minutesElapsed % 10);
      
      const nextMonitoring = remainingMonitoring === 15 ? 'NOW' : `${remainingMonitoring} min`;
      const nextLeadFetch = remainingLeadFetch === 10 ? 'NOW' : `${remainingLeadFetch} min`;
      
      // Enhanced health monitoring
      const memoryUsage = process.memoryUsage();
      const uptime = process.uptime();
      const healthStatus = {
        uptime: `${Math.floor(uptime / 60)}m ${Math.floor(uptime % 60)}s`,
        memory: `${Math.round(memoryUsage.heapUsed / 1024 / 1024)}MB`,
        errors: errorCount,
        leadsProcessed: leadProcessedCount,
        nextMonitoring,
        nextLeadFetch
      };
      
      console.log(`⏰ Health Check: ${JSON.stringify(healthStatus)}`);
      
      // Log detailed status every 5 minutes
      if (minutesElapsed % 5 === 0) {
        console.log(`📊 System Status Report (${minutesElapsed} min uptime):`);
        console.log(`   🔍 Next Monitoring: ${remainingMonitoring} minutes`);
        console.log(`   📨 Next Lead Fetch: ${remainingLeadFetch} minutes`);
        console.log(`   💾 Memory Usage: ${Math.round(memoryUsage.heapUsed / 1024 / 1024)}MB`);
        console.log(`   ❌ Total Errors: ${errorCount}`);
        console.log(`   ✅ Leads Processed: ${leadProcessedCount}`);
        console.log(`   🔄 Keep-Alive Status: ${KeepAliveService ? 'Active' : 'Inactive'}`);
        
        // Check if keep-alive service is still running
        if (minutesElapsed % 10 === 0) {
          console.log('🔍 Verifying keep-alive service status...');
          // The keep-alive service will log its own status
        }
      }
      
      // Alert if no activity for too long
      if (minutesElapsed % 30 === 0 && leadProcessedCount === 0) {
        console.log('⚠️ WARNING: No leads processed in the last 30 minutes');
      }
      
    }, 60 * 1000); // Every minute

    // Initial cache population and Facebook lead fetch after 5 seconds
    setTimeout(async () => {
      console.log('\n' + '='.repeat(60));
      console.log('🚀 PERFORMING INITIAL SETUP');
      console.log('='.repeat(60));
      
      try {
        // Check if we have active Meta Ads accounts
        console.log('🔍 Checking for active Meta Ads accounts in database...');
        const { supabase } = await import('./src/config/database.js');
        const { data: adAccounts } = await supabase
          .from('ad_accounts')
          .select('*')
          .eq('platform', 'meta_ads')
          .eq('is_active', true);

        if (adAccounts && adAccounts.length > 0) {
          // Filter out test accounts (like Priya Saini)
          const productionAccounts = adAccounts.filter(account => 
            !account.account_name.toLowerCase().includes('priya') &&
            !account.account_name.toLowerCase().includes('test') &&
            !account.account_name.toLowerCase().includes('demo')
          );
          
          if (productionAccounts.length === 0) {
            console.log('⚠️ No production Meta Ads accounts found (test accounts filtered out)');
            console.log('🔄 Using direct form detection from Facebook Page...');
            await detectFormsDirectly();
            return;
          }
          
          console.log(`📊 Found ${productionAccounts.length} production Meta Ads accounts (${adAccounts.length - productionAccounts.length} test accounts filtered out)`);
          console.log('🔄 Running immediate form detection from configured accounts...');
          
          // Run immediate form detection from configured accounts
          const { MetaAdsAPI } = await import('./src/services/metaAdsService.js');
          const { ActiveFormsCacheService } = await import('./src/services/activeFormsCacheService.js');
          
          const metaAdsAPI = new MetaAdsAPI();
          
          for (const account of productionAccounts) {
            try {
              console.log(`🔍 Detecting forms from account: ${account.account_name}`);
              
              // Get leadgen forms from account
              const leadForms = await metaAdsAPI.getLeadForms(account.access_token, account.account_id);
              console.log(`📋 Found ${leadForms.length} leadgen forms for account ${account.account_name}`);
              
              // Get campaigns with leadgen forms
              const campaignsWithLeadgen = await metaAdsAPI.monitorNewActiveCampaigns(
                account.access_token, 
                account.account_id
              );
              
              console.log(`🎯 Found ${campaignsWithLeadgen.length} active campaigns with leadgen forms`);
              
              // Store active forms in cache immediately
              campaignsWithLeadgen.forEach(({ campaign, leadgenFormId }) => {
                console.log(`📊 Campaign: ${campaign.name} | Form ID: ${leadgenFormId}`);
                
                // Find the form name from leadForms array
                const formInfo = leadForms.find(form => form.id === leadgenFormId);
                const formName = formInfo?.name || `Form ${leadgenFormId}`;
                
                // Add to active forms cache
                ActiveFormsCacheService.addActiveForm({
                  formId: leadgenFormId,
                  formName: formName,
                  accountId: account.account_id,
                  accountName: account.account_name,
                  campaignId: campaign.campaignId,
                  campaignName: campaign.name
                });
              });
              
            } catch (error) {
              console.error(`⚠️ Error detecting forms from account ${account.account_name}:`, error);
              console.log(`🔄 Falling back to direct form detection from Facebook Page...`);
              
              // Fallback to direct form detection if account-based detection fails
              try {
                await detectFormsDirectly();
              } catch (fallbackError) {
                console.error(`❌ Fallback form detection also failed:`, fallbackError);
              }
            }
          }
          
          // Log cache status after immediate detection
          ActiveFormsCacheService.logCacheStatus();
          
        } else {
          console.log('⚠️  No active Meta Ads accounts found in database');
          console.log('🔄 Using direct form detection from Facebook Page...');
          
          // Use direct form detection to find all forms
          await detectFormsDirectly();
        }
        
        // Perform initial Facebook lead fetch
        console.log('\n🔄 Performing initial Facebook lead fetch...');
        console.log('─'.repeat(40));
        FacebookLeadAdsWebhook.fetchAllLeadsFromForm('webhook-fallback');
        
      } catch (error) {
        console.error('❌ Error in initial setup:', error);
      }
    }, 5000);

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
          // Filter out test accounts (like Priya Saini)
          const productionAccounts = adAccounts.filter(account => 
            !account.account_name.toLowerCase().includes('priya') &&
            !account.account_name.toLowerCase().includes('test') &&
            !account.account_name.toLowerCase().includes('demo')
          );
          
          console.log(`📊 Checking ${productionAccounts.length} production Meta Ads accounts for token expiration (${adAccounts.length - productionAccounts.length} test accounts filtered out)`);
          
          for (const account of productionAccounts) {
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
=======
// Start server with proper shutdown handling
const server = app.listen(SERVER_CONFIG.PORT, () => {
  console.log('🚀 RushClick CRM Backend Server Started');
  console.log('=====================================');
  console.log(`Port: ${SERVER_CONFIG.PORT}`);
  console.log(`Health Check: http://localhost:${SERVER_CONFIG.PORT}/api/google-ads/health`);
  console.log(`Debug Config: http://localhost:${SERVER_CONFIG.PORT}/api/google-ads/debug/google-ads-config`);
  console.log(`Webhook URL: http://localhost:${SERVER_CONFIG.PORT}/webhook/google-ads`);
  console.log(`Test URL: http://localhost:${SERVER_CONFIG.PORT}/webhook/test`);
  console.log(`Notification Webhook URL: http://localhost:${SERVER_CONFIG.PORT}/webhook/notification/process`);
  console.log(`Email API URL: http://localhost:${SERVER_CONFIG.PORT}/api/email/status`);
  console.log(`Google Ads Webhook: http://localhost:${SERVER_CONFIG.PORT}/webhook/google-ads`);
  console.log(`Tata Tele Webhook: http://localhost:${SERVER_CONFIG.PORT}/webhook/tata-tele`);
  console.log(`Test Webhook: http://localhost:${SERVER_CONFIG.PORT}/webhook/test`);
  console.log(`Notification Webhook: http://localhost:${SERVER_CONFIG.PORT}/webhooks/notifications`);
  console.log('=====================================');
  console.log('✅ Server is ready to receive webhooks!');
  
  // Start keep-alive service for Render free tier (with delay to avoid 502 errors)
  if (process.env.NODE_ENV === 'production') {
    // Wait 30 seconds before starting keep-alive to ensure service is fully ready
    setTimeout(() => {
      KeepAliveService.start();
    }, 30000);
  }
});
>>>>>>> 129fd8a55f9748ba96af75c30e47ce581410bd3c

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

// Handle uncaught exceptions with recovery
process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception:', err);
  console.log('🔄 Attempting to recover instead of crashing...');
  
  // Increment error counter for monitoring
  errorCount++;
  
  // Stop keep-alive service
  KeepAliveService.stop();
  
  // Log the error for debugging
  console.error('📊 Error details:', {
    message: err.message,
    stack: err.stack,
    timestamp: new Date().toISOString(),
    errorCount: errorCount || 'unknown'
  });
  
  // Restart keep-alive service after a delay
  setTimeout(() => {
    try {
      KeepAliveService.start();
      console.log('✅ Keep-alive service restarted after error');
    } catch (restartError) {
      console.error('❌ Failed to restart keep-alive service:', restartError);
    }
  }, 5000);
  
  // Don't exit - let the server continue running
  console.log('⚠️ Server continuing despite uncaught exception');
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
  console.log('🔄 Attempting to recover from unhandled rejection...');
  
  // Increment error counter for monitoring
  errorCount++;
  
  // Log the rejection for debugging
  console.error('📊 Rejection details:', {
    reason: reason,
    promise: promise,
    timestamp: new Date().toISOString(),
    errorCount: errorCount || 'unknown'
  });
  
  // Don't exit - let the server continue running
  console.log('⚠️ Server continuing despite unhandled rejection');
});

console.log('Environment variables check:');
console.log('WHATSAPP_ACCESS_TOKEN:', process.env.WHATSAPP_ACCESS_TOKEN ? 'Set' : 'Not Set');
console.log('WHATSAPP_PHONE_NUMBER_ID:', process.env.WHATSAPP_PHONE_NUMBER_ID ? 'Set' : 'Not Set');
console.log('FACEBOOK_PAGE_ACCESS_TOKEN:', process.env.FACEBOOK_PAGE_ACCESS_TOKEN ? 'Set' : 'Not Set');
console.log('FACEBOOK_LEADGEN_FORM_ID:', process.env.FACEBOOK_LEADGEN_FORM_ID ? 'Set' : 'Not Set');
