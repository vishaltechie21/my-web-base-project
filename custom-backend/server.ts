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
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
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
import metaFormsRoutes from './src/routes/metaForms.js';
import { FacebookLeadAdsWebhook } from './src/webhook/facebookLeadAdsWebhook.js';
import notificationWebhookRoutes from './src/routes/notificationWebhook.js';
import emailRoutes from './src/routes/email.js';
import tataTeleRoutes from './src/routes/tataTele.js';
import { FacebookLeadsService } from './src/services/facebookLeadsService.js';
import { FacebookScheduledService } from './src/services/facebookScheduledService.js';
import websiteManagementRoutes from './src/routes/websiteManagement.js';
import toolsRoutes from './src/routes/tools.js';

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO with CORS configuration
const io = new SocketIOServer(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  // Production-ready connection settings
  pingTimeout: 60000,        // 60 seconds
  pingInterval: 25000,       // 25 seconds
  transports: ['websocket', 'polling'], // Fallback to polling if websocket fails
  allowEIO3: true           // Backward compatibility
});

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
app.use('/api/website-management', websiteManagementRoutes);
app.use('/api/tools', toolsRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/fcm', fcmPushRoutes);
app.use('/api/facebook-leadads', facebookLeadAdsRoutes);
app.use('/api/meta-forms', metaFormsRoutes);
app.use('/webhook/notification', notificationWebhookRoutes);
app.use('/api/email', emailRoutes);
app.use('/', tataTeleRoutes);

// Meta Configuration Routes
app.post('/api/meta/set-organization', async (req, res) => {
  try {
    const { organization_id } = req.body;
    
    console.log('\n' + '='.repeat(80));
    console.log('📋 SETTING META ORGANIZATION');
    console.log('='.repeat(80));
    console.log('Organization ID:', organization_id);
    
    if (!organization_id) {
      console.log('❌ No organization_id provided');
      return res.status(400).json({
        success: false,
        message: 'organization_id is required'
      });
    }

    // Set organization for leads service only (scheduler disabled)
    await facebookLeads.setOrganization(organization_id, { autoStartPolling: false });
    // After forms load, fetch leads once after 2 seconds
    setTimeout(() => {
      facebookLeads.fetchAllLeads().catch((e:any) => console.error('❌ Error in delayed fetchAllLeads:', e));
    }, 2000);
    // await facebookScheduler.setOrganization(organization_id);  // Scheduler disabled

    console.log('✅ Meta configuration completed');
    console.log('='.repeat(80) + '\n');
    
    return res.json({
      success: true,
      message: `Meta configuration loaded for organization ${organization_id}`,
      leadsStatus: facebookLeads.getStatus()
      // schedulerStatus: facebookScheduler.getStatus()  // Scheduler disabled
    } as any);
  } catch (error) {
    console.error('❌ Error setting organization:', error);
    return res.status(500).json({
      success: false,
      message: 'Error setting organization',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Meta Leads Control Routes
app.get('/api/leads/start', (req, res) => {
  console.log('\n' + '='.repeat(80));
  console.log('🚀 STARTING META LEADS FETCHING');
  console.log('='.repeat(80));
  
  if (facebookLeads.isRunning) {
    console.log('⚠️  Leads fetching is already running!');
    console.log('='.repeat(80) + '\n');
    res.json({
      success: false,
      message: 'Leads fetching is already running!',
      status: facebookLeads.getStatus()
    });
    return;
  }
  
  facebookLeads.startCountdown();
  console.log('✅ Countdown started (5 seconds)');
  console.log('='.repeat(80) + '\n');
  
  res.json({
    success: true,
    message: 'Leads fetching countdown started (5 seconds)',
    status: facebookLeads.getStatus()
  });
});

app.get('/api/leads/stop', (req, res) => {
  facebookLeads.stopCountdown();
  res.json({
    success: true,
    message: 'Leads fetching stopped',
    status: facebookLeads.getStatus()
  });
});

app.get('/api/leads/status', (req, res) => {
  res.json({
    success: true,
    status: facebookLeads.getStatus()
  });
});

app.get('/api/leads/fetch-now', async (req, res) => {
  console.log('\n' + '='.repeat(80));
  console.log('⚡ FETCHING LEADS IMMEDIATELY (NO COUNTDOWN)');
  console.log('='.repeat(80));
  
  try {
    const results = await facebookLeads.fetchAllLeads();
    console.log('✅ Leads fetching completed');
    console.log('='.repeat(80) + '\n');
    
    res.json({
      success: true,
      message: 'Leads fetched immediately',
      results: results
    });
  } catch (error) {
    console.error('❌ Error fetching leads:', error);
    console.log('='.repeat(80) + '\n');
    
    res.status(500).json({
      success: false,
      message: 'Error fetching leads',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// API: Configure Polling Interval for Production
app.post('/api/leads/set-polling-interval', (req, res) => {
  try {
    const { intervalMs, preset } = req.body;
    
    let newInterval = intervalMs || 300000; // Default to 5 minutes
    
    // If preset is provided, use recommended intervals
    if (preset) {
      const intervals = {
        development: 2000,      // 2 seconds - for testing
        low_volume: 300000,     // 5 minutes - for low-volume forms
        medium_volume: 120000,  // 2 minutes - for medium-volume forms  
        high_volume: 60000,     // 1 minute - for high-volume forms
        production_safe: 180000 // 3 minutes - safe for production
      };
      
      newInterval = intervals[preset as keyof typeof intervals];
      
      if (!newInterval) {
        return res.status(400).json({
          success: false,
          error: 'Invalid preset',
          available_presets: Object.keys(intervals),
          message: 'Use one of the available presets or provide intervalMs directly'
        });
      }
    }
    
    if (!newInterval || newInterval < 1000) {
      return res.status(400).json({
        success: false,
        error: 'Invalid interval',
        message: 'Interval must be at least 1000ms (1 second)'
      });
    }
    
    facebookLeads.setPollingInterval(newInterval);
    
    return res.json({
      success: true,
      message: `Polling interval set to ${newInterval}ms (${newInterval/1000} seconds)`,
      intervalMs: newInterval,
      intervalSeconds: newInterval/1000,
      preset: preset || 'custom',
      status: facebookLeads.getStatus()
    });
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// API: Get Recommended Polling Intervals
app.get('/api/leads/polling-intervals', (req, res) => {
  // Import the class method (can't use static method directly)
  const intervals = {
    development: { ms: 2000, seconds: 2, description: 'For testing only' },
    low_volume: { ms: 300000, seconds: 300, description: '5 minutes - for forms with few leads per day' },
    medium_volume: { ms: 120000, seconds: 120, description: '2 minutes - for moderate lead volume' },
    high_volume: { ms: 60000, seconds: 60, description: '1 minute - for high-volume forms' },
    production_safe: { ms: 180000, seconds: 180, description: '3 minutes - recommended for production' }
  };
  
  res.json({
    success: true,
    message: 'Recommended polling intervals for different use cases',
    intervals,
    current_interval: facebookLeads.getStatus().pollingInterval || 'Not set',
    recommendations: {
      production: 'Use production_safe (3 minutes) or longer',
      development: 'Use development (2 seconds) for testing only',
      api_limits: 'Meta Graph API allows 600 calls per 10 minutes per user'
    }
  });
});

// API: Get Real-Time Webhook Configuration Guide
app.get('/api/webhooks/meta/config-guide', (req, res) => {
  const baseUrl = req.headers.host || 'your-domain.com';
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  const webhookUrl = `${protocol}://${baseUrl}/webhook/facebook-leadgen`;
  
  const isWebhooksEnabled = process.env.USE_WEBHOOKS === 'true' || process.env.NODE_ENV === 'production';
  
  res.json({
    success: true,
    message: 'Meta Webhook Configuration Guide',
    current_mode: isWebhooksEnabled ? 'Real-time webhooks' : 'Polling mode',
    webhook_status: isWebhooksEnabled ? 'ENABLED ⚡' : 'DISABLED (using polling)',
    
    webhook_configuration: {
      webhook_url: webhookUrl,
      webhook_method: 'POST',
      events_to_subscribe: ['leadgen'],
      verify_token: process.env.FACEBOOK_VERIFY_TOKEN || 'your-verify-token',
    },
    
    setup_instructions: {
      step_1: {
        title: 'Enable Webhooks in Your App',
        action: 'Add USE_WEBHOOKS=true to your .env file'
      },
      step_2: {
        title: 'Configure Meta Developer Console',
        url: 'https://developers.facebook.com/apps',
        steps: [
          'Go to your Facebook App → Products → Webhooks',
          'Click "Add Subscription" for Page',
          `Add Callback URL: ${webhookUrl}`,
          'Add Verify Token (from your .env file)',
          'Subscribe to "leadgen" events',
          'Click "Verify and Save"'
        ]
      },
      step_3: {
        title: 'Test Real-Time Delivery',
        action: 'Submit a test lead in your form and see instant delivery!'
      }
    },
    
    benefits: {
      real_time: 'Leads delivered in 0.1-2 seconds instead of 0-180 seconds',
      api_efficient: 'No continuous polling - only when leads arrive',
      cost_effective: 'Reduces server load and API calls by 99.9%',
      production_ready: 'Industry standard for real-time lead capture'
    },
    
    endpoints: {
      general_webhook: '/webhook/facebook-leadgen',
      org_specific_webhook: '/webhook/facebook-leadgen/:organizationToken',
      test_webhook: '/api/webhooks/test',
      webhook_logs: '/api/webhooks/logs'
    }
  });
});

// API: Enable/Disable Real-Time Webhooks
app.post('/api/webhooks/meta/toggle', (req, res) => {
  try {
    const { enable } = req.body;
    
    if (typeof enable !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'Missing or invalid "enable" parameter',
        message: 'Provide { "enable": true } or { "enable": false }'
      });
    }
    
    // Note: This would typically update an environment variable or database setting
    // For now, we'll just show the instruction
    
    return res.json({
      success: true,
      message: enable ? 'Webhooks enabled for real-time delivery' : 'Webhooks disabled, using polling mode',
      action_required: enable ? 
        'Set USE_WEBHOOKS=true in your .env file and restart the server' :
        'Set USE_WEBHOOKS=false in your .env file and restart the server',
      current_env_setting: `USE_WEBHOOKS=${process.env.USE_WEBHOOKS || 'false'}`,
      restart_command: 'npm run backend:dev or npm run backend:prod'
    });
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// API: Configure Duplicate Prevention Policy
app.post('/api/leads/duplicate-policy', (req, res) => {
  try {
    const { policy, organizationId } = req.body;
    
    const validPolicies = ['reject', 'allow', 'update'];
    
    if (!policy || !validPolicies.includes(policy)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid policy',
        message: 'Policy must be one of: reject, allow, update',
        valid_policies: validPolicies
      });
    }
    
    // Note: In a real implementation, you'd save this to database
    // For now, we'll just return the configuration
    
    return res.json({
      success: true,
      message: `Duplicate prevention policy set to: ${policy}`,
      policy: policy,
      organization_id: organizationId || 'all',
      policy_descriptions: {
        reject: 'Prevent duplicate leads from being saved (recommended)',
        allow: 'Allow duplicate leads to be saved',
        update: 'Update existing lead with new information (not yet implemented)'
      },
      current_implementation: 'Currently hardcoded to "reject" in facebookLeadsService.ts'
    });
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// API: Get Duplicate Prevention Statistics
app.get('/api/leads/duplicate-stats/:organizationId', async (req, res) => {
  try {
    const { organizationId } = req.params;
    
    // Import DuplicateLeadService
    const { DuplicateLeadService } = await import('./src/services/duplicateLeadService.js');
    
    const stats = await DuplicateLeadService.getDuplicateStats(organizationId);
    
    res.json({
      success: true,
      message: 'Duplicate prevention statistics',
      organization_id: organizationId,
      statistics: stats,
      duplicate_prevention: {
        enabled: true,
        policy: 'reject',
        cooldown_period: '90 days',
        detection_methods: ['email', 'phone', 'mobile']
      }
    });
    
  } catch (error) {
    console.error('❌ Error getting duplicate stats:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// API: Test Duplicate Detection
app.post('/api/leads/test-duplicate', async (req, res) => {
  try {
    const { email, phone, organizationId } = req.body;
    
    if (!email && !phone) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields',
        message: 'Provide at least email or phone for duplicate checking'
      });
    }
    
    // Import DuplicateLeadService
    const { DuplicateLeadService } = await import('./src/services/duplicateLeadService.js');
    
    const testData = {
      email: email || null,
      phone: phone || null,
      mobile: phone || null,
      organization_id: organizationId
    };
    
    const duplicateCheck = await DuplicateLeadService.checkForDuplicates(testData);
    const shouldCreate = await DuplicateLeadService.shouldCreateLead(testData, 'reject');
    
    return res.json({
      success: true,
      message: 'Duplicate detection test completed',
      test_data: {
        email: email || null,
        phone: phone || null,
        organization_id: organizationId
      },
      duplicate_check_result: duplicateCheck,
      should_create_lead: shouldCreate,
      conclusion: shouldCreate.shouldCreate ? 
        '✅ Lead would be CREATED (no duplicates found)' : 
        '🚫 Lead would be REJECTED (duplicate detected)'
    });
    
  } catch (error) {
    console.error('❌ Error testing duplicate detection:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Debug API: Show Meta Config Retrieval Process
app.get('/api/debug/meta-config/:organizationId', async (req, res) => {
  const { organizationId } = req.params;
  
  console.log('\n' + '='.repeat(80));
  console.log('🔍 DEBUG: META CONFIG RETRIEVAL FROM DATABASE');
  console.log('='.repeat(80));
  console.log(`📋 Organization ID: ${organizationId}`);
  
  try {
    // Import MetaConfigService
    const { MetaConfigService } = await import('./src/services/metaConfigService.js');
    
    console.log(`\n📡 Querying meta_webhook_config table...`);
    console.log(`🔍 SELECT * FROM meta_webhook_config WHERE organization_id = '${organizationId}'`);
    
    // Get config from database
    const config = await MetaConfigService.getConfigByOrganization(organizationId);
    
    if (!config) {
      console.log('❌ No configuration found in database');
      res.json({
        success: false,
        message: 'No Meta configuration found in database',
        organizationId,
        query: `SELECT * FROM meta_webhook_config WHERE organization_id = '${organizationId}'`,
        result: null
      });
      return;
    }
    
    console.log('✅ Configuration found in database!');
    console.log('📊 Database Query Result:');
    console.log(`   Config ID: ${config.id}`);
    console.log(`   App ID: ${config.app_id}`);
    console.log(`   Page ID: ${config.page_id}`);
    console.log(`   Page Token: ${config.page_token.substring(0, 15)}...${config.page_token.substring(config.page_token.length - 5)} (${config.page_token.length} chars)`);
    console.log(`   Platform: ${config.platform || 'facebook'}`);
    console.log(`   Created: ${config.created_at}`);
    console.log(`   Updated: ${config.updated_at}`);
    
    console.log('='.repeat(80) + '\n');
    
    // Return config (mask sensitive data)
    res.json({
      success: true,
      message: 'Meta configuration retrieved from database',
      organizationId,
      query: `SELECT * FROM meta_webhook_config WHERE organization_id = '${organizationId}'`,
      config: {
        id: config.id,
        organization_id: config.organization_id,
        app_id: config.app_id,
        app_secret: '***MASKED***',
        page_id: config.page_id,
        page_token: `${config.page_token.substring(0, 15)}...${config.page_token.substring(config.page_token.length - 5)}`,
        page_token_length: config.page_token.length,
        platform: config.platform || 'facebook',
        created_at: config.created_at,
        updated_at: config.updated_at
      }
    });
    
  } catch (error) {
    console.error('❌ Error retrieving Meta configuration:', error);
    console.log('='.repeat(80) + '\n');
    
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      organizationId,
      query: `SELECT * FROM meta_webhook_config WHERE organization_id = '${organizationId}'`
    });
  }
});

// Meta Scheduler Control Routes - DISABLED (using webhook + manual fetch only)
// app.get('/api/scheduler/start', (req, res) => {
//   facebookScheduler.startScheduledCalls();
//   res.json({
//     success: true,
//     message: 'Scheduled Facebook API calls started',
//     status: facebookScheduler.getStatus()
//   });
// });

// app.get('/api/scheduler/stop', (req, res) => {
//   facebookScheduler.stopScheduledCalls();
//   res.json({
//     success: true,
//     message: 'Scheduled Facebook API calls stopped',
//     status: facebookScheduler.getStatus()
//   });
// });

// app.get('/api/scheduler/status', (req, res) => {
//   res.json({
//     success: true,
//     status: facebookScheduler.getStatus()
//   });
// });

// Start server
server.listen(SERVER_CONFIG.PORT, () => {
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
  console.log(`Meta Forms API: http://localhost:${SERVER_CONFIG.PORT}/api/meta-forms/health`);
  console.log(`Meta Leads API: http://localhost:${SERVER_CONFIG.PORT}/api/leads/status`);
  console.log(`Meta Scheduler API: http://localhost:${SERVER_CONFIG.PORT}/api/scheduler/status`);
  console.log('=====================================');
  console.log('✅ Server is ready to receive webhooks!');
  console.log('🔌 Socket.IO enabled for real-time updates');
  console.log(`🔌 Socket.IO listening on: http://localhost:${SERVER_CONFIG.PORT}`);
  console.log(`🔌 Socket.IO CORS enabled for all origins`);
  
  // Start keep-alive service for Render free tier (with delay to avoid 502 errors)
  if (process.env.NODE_ENV === 'production') {
    // Wait 30 seconds before starting keep-alive to ensure service is fully ready
    setTimeout(() => {
      KeepAliveService.start();
    }, 30000);
  }
});

// Initialize Facebook Services
const facebookLeads = new FacebookLeadsService();
// Scheduler disabled - removed auto-refreshing every minute
// const facebookScheduler = new FacebookScheduledService();

// Connect services to avoid conflicts (commented out since scheduler is disabled)
// facebookScheduler.setLeadsService(facebookLeads);

// Pass Socket.IO instance to services for real-time updates
// facebookScheduler.setSocketIO(io);  // Disabled scheduler
facebookLeads.setSocketIO(io);

// Auto-load configuration from database
(async () => {
  console.log('\n📋 Auto-loading Meta configuration from database...');
  
  try {
    const { MetaConfigService } = await import('./src/services/metaConfigService.js');
    const configs = await MetaConfigService.getAllConfigs();
    
    if (configs.length === 0) {
      console.log('⚠️  No Meta webhook configurations found in database');
      console.log('💡 Add configuration in meta_webhook_config table to enable Meta forms');
    } else {
      console.log(`✅ Found ${configs.length} Meta webhook configuration(s)`);
      
      // Use the first configuration (you can enhance this to support multiple orgs)
      const config = configs[0];
      if (config) {
        console.log(`📋 Auto-loading configuration for organization: ${config.organization_id}`);
        
        try {
          await facebookLeads.setOrganization(config.organization_id, { autoStartPolling: false });
          setTimeout(() => {
            facebookLeads.fetchAllLeads().catch((e:any) => console.error('❌ Error in delayed fetchAllLeads:', e));
          }, 2000);
          // Scheduler disabled - removed auto-refreshing
          // await facebookScheduler.setOrganization(config.organization_id);
          
          const status = facebookLeads.getStatus();
          console.log('✅ Meta configuration auto-loaded successfully!');
          console.log(`📊 Active forms: ${status.forms.length}`);
          console.log(`📋 Using Page ID: ${status.pageId}`);
          
          if (status.forms.length > 0) {
            console.log('📋 Active Forms:');
            status.forms.forEach((form: any, index: number) => {
              console.log(`   ${index + 1}. ${form.name} (${form.platform}) - ID: ${form.id}`);
            });
          }
        } catch (error) {
          console.error('❌ Failed to auto-load Meta configuration:', error);
        }
      }
    }
  } catch (error) {
    console.error('❌ Error loading Meta configurations from database:', error);
  }
  
  console.log('');
})();

// Socket.IO connection handling
io.on('connection', async (socket: any) => {
  console.log(`\n${'='.repeat(80)}`);
  console.log(`🔌 NEW CLIENT CONNECTED`);
  console.log(`${'='.repeat(80)}`);
  console.log(`Client ID: ${socket.id}`);
  console.log(`Total connected clients: ${io.engine.clientsCount}`);
  console.log(`Client IP: ${socket.handshake.address}`);
  console.log(`Connection time: ${new Date().toLocaleString()}`);
  
  // Try to load Meta configuration from database
  try {
    const { MetaConfigService } = await import('./src/services/metaConfigService.js');
    const configs = await MetaConfigService.getAllConfigs();
    
    if (configs && configs.length > 0 && configs[0]) {
      const config = configs[0]; // Use first config
      console.log(`\n📋 Loading Meta config from database for organization: ${config.organization_id}`);
      await facebookLeads.setOrganization(config.organization_id, { autoStartPolling: false });
      setTimeout(() => {
        facebookLeads.fetchAllLeads().catch((e:any) => console.error('❌ Error in delayed fetchAllLeads:', e));
      }, 2000);
    } else {
      console.log('\n⚠️  No Meta configurations found in database');
    }
  } catch (error) {
    console.error('❌ Error loading Meta configuration:', error);
  }
  
  // Get and display Meta service status
  const leadsStatus = facebookLeads.getStatus();
  console.log(`\n📊 META SERVICE STATUS:`);
  console.log(`   Organization ID: ${leadsStatus.organizationId || 'Not set'}`);
  console.log(`   Has Config: ${leadsStatus.hasConfig ? 'Yes' : 'No'}`);
  console.log(`   Page ID: ${leadsStatus.pageId || 'Not configured'}`);
  console.log(`   Page Token: ${leadsStatus.pageToken || 'Not configured'}`);
  console.log(`   Forms Loaded: ${leadsStatus.forms.length}`);
  console.log(`   Form IDs: ${leadsStatus.formIds.length > 0 ? leadsStatus.formIds.join(', ') : 'None'}`);
  
  if (leadsStatus.forms.length > 0) {
    console.log(`\n📋 ACTIVE META FORMS:`);
    leadsStatus.forms.forEach((form: any, index: number) => {
      console.log(`   ${index + 1}. ${form.name} (${form.platform})`);
      console.log(`      Form ID: ${form.id}`);
    });
  } else {
    console.log(`\n⚠️  NO FORMS CONFIGURED`);
    console.log(`💡 Call POST /api/meta/set-organization to load forms`);
  }
  
  console.log(`${'='.repeat(80)}\n`);
  
  // Send initial connection confirmation
  socket.emit('connected', {
    message: 'Connected to RushClick CRM Socket.IO server',
    clientId: socket.id,
    timestamp: new Date().toISOString(),
    serverInfo: {
      version: '1.0.0',
      features: ['meta-forms', 'real-time-updates', 'webhooks', 'meta-leads', 'scheduler']
    }
  });
  
  // Send initial status to newly connected client
  socket.emit('leads-status', facebookLeads.getStatus());
  
  // Handle client requests for status updates
  socket.on('get-leads-status', () => {
    socket.emit('leads-status', facebookLeads.getStatus());
  });
  
  // Scheduler disabled
  // socket.on('get-scheduler-status', () => {
  //   socket.emit('scheduler-status', facebookScheduler.getStatus());
  // });
  
  // Handle leads control commands
  socket.on('start-leads', () => {
    if (!facebookLeads.isRunning) {
      facebookLeads.startCountdown();
      socket.emit('leads-started', facebookLeads.getStatus());
    } else {
      socket.emit('leads-error', 'Leads fetching is already running!');
    }
  });
  
  socket.on('stop-leads', () => {
    facebookLeads.stopCountdown();
    socket.emit('leads-stopped', facebookLeads.getStatus());
  });
  
  socket.on('fetch-leads-now', async () => {
    try {
      const results = await facebookLeads.fetchAllLeads();
      socket.emit('leads-fetched', results);
    } catch (error) {
      socket.emit('leads-error', error instanceof Error ? error.message : 'Unknown error');
    }
  });
  
  // Handle scheduler control commands - DISABLED (using webhook + manual fetch only)
  // socket.on('start-scheduler', () => {
  //   facebookScheduler.startScheduledCalls();
  //   socket.emit('scheduler-started', facebookScheduler.getStatus());
  // });
  
  // socket.on('stop-scheduler', () => {
  //   facebookScheduler.stopScheduledCalls();
  //   socket.emit('scheduler-stopped', facebookScheduler.getStatus());
  // });
  
  // Handle organization setup
  socket.on('set-organization', async (data: any) => {
    try {
      const { organization_id } = data;
      if (!organization_id) {
        socket.emit('organization-error', { error: 'organization_id is required' });
        return;
      }

      // Set organization for leads service only (scheduler disabled)
      await facebookLeads.setOrganization(organization_id, { autoStartPolling: false });
      setTimeout(() => {
        facebookLeads.fetchAllLeads().catch((e:any) => console.error('❌ Error in delayed fetchAllLeads:', e));
      }, 2000);
      // await facebookScheduler.setOrganization(organization_id);  // Scheduler disabled

      socket.emit('organization-set', {
        organization_id,
        message: `Meta configuration loaded for organization ${organization_id}`,
        leadsStatus: facebookLeads.getStatus()
        // schedulerStatus: facebookScheduler.getStatus()  // Scheduler disabled
      });
    } catch (error) {
      socket.emit('organization-error', { 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  // Handle Meta Forms events (existing)
  socket.on('get-meta-forms', async (data: any) => {
    try {
      const { organization_id } = data;
      if (!organization_id) {
        socket.emit('meta-forms-error', { error: 'organization_id is required' });
        return;
      }
      
      // Import MetaFormsService dynamically to avoid circular dependencies
      const { MetaFormsService } = await import('./src/services/metaFormsService.js');
      const forms = await MetaFormsService.getFormsWithConfig(organization_id);
      
      socket.emit('meta-forms-data', {
        organization_id,
        forms,
        count: forms.length,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      socket.emit('meta-forms-error', { 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });
  
  socket.on('disconnect', (reason: any) => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
    console.log(`📊 Remaining clients: ${io.engine.clientsCount}`);
    console.log(`🕐 Disconnection time: ${new Date().toLocaleString()}`);
    console.log(`🔍 Disconnect reason: ${reason}`);
    
    // Log different disconnect reasons for production monitoring
    if (reason === 'client namespace disconnect') {
      console.log('💡 Client intentionally disconnected');
    } else if (reason === 'server namespace disconnect') {
      console.log('💡 Server forced disconnect');
    } else if (reason === 'ping timeout') {
      console.log('⚠️  Client ping timeout - network issue');
    } else if (reason === 'transport close') {
      console.log('⚠️  Transport closed - connection lost');
    } else if (reason === 'transport error') {
      console.log('❌ Transport error - connection failed');
    }
  });
});

// Handle Socket.IO connection errors
io.on('connection_error', (err: any) => {
  console.log('❌ Socket.IO Connection Error:', err.message);
  console.log('🔍 Error details:', err);
});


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
