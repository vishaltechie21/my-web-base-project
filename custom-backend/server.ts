import dotenv from "dotenv";
dotenv.config({ path: '../.env' }); 

// Temporary check for CallerDesk environment variables
console.log("🔍 CallerDesk Environment Variables Check:");
console.log("Callerdesk Key:", process.env.CALLERDESK_API_KEY ? "Loaded ✅" : "Missing ❌");
console.log("Callerdesk Secret:", process.env.CALLERDESK_API_SECRET ? "Loaded ✅" : "Missing ❌");
console.log("Callerdesk Integration Key:", process.env.CALLERDESK_INTEGRATION_KEY ? "Loaded ✅" : "Missing ❌");
console.log("Callerdesk Login ID:", process.env.CALLERDESK_LOGIN_ID ? "Loaded ✅" : "Missing ❌");
console.log("Env mode:", process.env.NODE_ENV || "development");

import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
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
import callerdeskRoutes from './src/routes/callerdesk.js';
import { CallerDeskService } from './src/services/callerdeskService.js';
import { supabase } from './src/config/database.js';
import { FacebookLeadsService } from './src/services/facebookLeadsService.js';
import websiteManagementRoutes from './src/routes/websiteManagement.js';
import toolsRoutes from './src/routes/tools.js';
import userRoutes from './src/routes/users.js';
import payrollRoutes from './src/routes/payroll.js';
import biometricRoutes from './src/routes/biometric.js';
import hrRoutes from './src/routes/hr.js';
import hrmsDashboardRoutes from './src/routes/hrmsDashboard.js';
import performanceRoutes from './src/routes/performance.js';
import onboardingRoutes from './src/routes/onboarding.js';
import offboardingRoutes from './src/routes/offboarding.js';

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

// Middleware
app.use(cors());

// Debug middleware for CallerDesk webhook (only log for specific route)
app.use('/callerdesk/webhook', (req, res, next) => {
  console.log('🔍 [Server] CallerDesk webhook request received');
  console.log('🔍 [Server] Method:', req.method);
  console.log('🔍 [Server] URL:', req.url);
  console.log('🔍 [Server] Content-Type:', req.headers['content-type']);
  next();
});

// JSON body parser - MUST be before routes to parse CallerDesk webhook payloads
// This enables Express to automatically parse JSON payloads from POST requests
app.use(express.json({
  limit: '10mb' // Set reasonable limit for webhook payloads
}));
app.use(express.urlencoded({ extended: true })); 


// General health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    service: 'Maxpine CRM Backend',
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

  if (mode === 'subscribe' && token === 'test_webhook_token_123') {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

app.post('/webhook', (req, res) => {
  FacebookLeadAdsWebhook.handleWebhook(req, res);
});

// CallerDesk Tokenized Webhook Route
// POST /callerdesk/webhook/:token
// Secure webhook endpoint that validates token before processing
// Webhook URL: https://rushclick-crm-cymc.onrender.com/callerdesk/webhook/249785e1feb2e24ce12d58d46cb63a608dda
app.post('/callerdesk/webhook/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const expectedToken = '249785e1feb2e24ce12d58d46cb63a608dda';

    // Enhanced logging for debugging
    console.log('\n📞 ========== CALLERDESK WEBHOOK RECEIVED ==========');
    console.log('📅 Timestamp:', new Date().toISOString());
    console.log('🔑 Token:', token);
    console.log('📦 Request Method:', req.method);
    console.log('🌐 Request URL:', req.url);
    console.log('📋 Content-Type:', req.headers['content-type']);
    console.log('📊 Request Body Type:', typeof req.body);
    console.log('📊 Request Body:', JSON.stringify(req.body, null, 2));

    // ✅ Token validation for security
    if (token !== expectedToken) {
      console.warn('🚫 [Server] Invalid webhook token:', token);
      return res.status(403).send('Forbidden: Invalid webhook token');
    }

    console.log('✅ [Server] Token validated successfully');

    // Log the entire request body as formatted JSON
    console.log('📨 [Server] Payload:', JSON.stringify(req.body, null, 2));

    // Validate that we have a body (should be parsed by express.json() middleware)
    // Allow empty body or object
    if (req.body === undefined || req.body === null) {
      console.warn('⚠️ [Server] Request body is undefined or null');
      // Some webhooks might send empty bodies, so we'll allow it but log it
      req.body = {};
    }

    if (typeof req.body !== 'object' || Array.isArray(req.body)) {
      console.error('❌ [Server] Invalid request body type:', typeof req.body);
      return res.status(400).send('Bad Request: Invalid JSON payload');
    }

    // Find organization by integration key (token) to get the actual organization ID
    const { data: config, error: configError } = await supabase
      .from('organization_tata_tele_config')
      .select('organization_id')
      .eq('integration_key', token)
      .eq('is_active', true)
      .eq('calling_platform', 'callerdesk')
      .maybeSingle();

    if (configError) {
      console.error('❌ [Server] Error finding organization config:', configError);
      return res.status(500).send('Error processing webhook: Failed to find organization');
    }

    // Use the organization ID from config
    const organizationId = config?.organization_id || null;

    if (!organizationId) {
      console.error('❌ [Server] No active CallerDesk configuration found for integration key');
      return res.status(404).send('Error processing webhook: Organization configuration not found');
    }

    console.log('🏢 [Server] Processing webhook for organization ID:', organizationId);

    // Process with CallerDeskService
    await CallerDeskService.processWebhook(req.body, organizationId);

    console.log('✅ [Server] Webhook processed successfully');
    console.log('==========================================\n');
    return res.status(200).send('Webhook received successfully');

  } catch (error) {
    console.error('❌ [Server] Error processing webhook:', error);
    console.error('❌ [Server] Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    console.log('==========================================\n');
    return res.status(500).send('Error processing webhook');
  }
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
app.use('/api/users', userRoutes);
app.use('/api/hr', hrRoutes);
app.use('/api/hrms/dashboard', hrmsDashboardRoutes);
app.use('/api/performance', performanceRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/offboarding', offboardingRoutes);
app.use('/', tataTeleRoutes);
app.use('/', callerdeskRoutes);
app.use('/', payrollRoutes);
app.use('/', biometricRoutes);

// Meta Configuration Routes
app.post('/api/meta/set-organization', async (req, res) => {
  try {
    const { organization_id } = req.body;
    
    if (!organization_id) {
      return res.status(400).json({
        success: false,
        message: 'organization_id is required'
      });
    }

    await facebookLeads.setOrganization(organization_id, { autoStartPolling: true });
    
    return res.json({
      success: true,
      message: `Meta configuration loaded for organization ${organization_id}`,
      leadsStatus: facebookLeads.getStatus()
    } as any);
  } catch (error) {
    console.error('Error setting organization:', error);
    return res.status(500).json({
      success: false,
      message: 'Error setting organization',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Meta Leads Control Routes
app.get('/api/leads/start', (req, res) => {
  if (facebookLeads.isRunning) {
    res.json({
      success: false,
      message: 'Leads fetching is already running!',
      status: facebookLeads.getStatus()
    });
    return;
  }
  
  facebookLeads.startCountdown();
  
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
  try {
    const results = await facebookLeads.fetchAllLeads();
    
    res.json({
      success: true,
      message: 'Leads fetched immediately',
      results: results
    });
  } catch (error) {
    console.error('Error fetching leads:', error);
    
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
        production_safe: 300000 // 5 minutes - recommended for production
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
    production_safe: { ms: 300000, seconds: 300, description: '5 minutes - recommended for production' }
  };
  
  res.json({
    success: true,
    message: 'Recommended polling intervals for different use cases',
    intervals,
    current_interval: facebookLeads.getStatus().pollingInterval || 'Not set',
    recommendations: {
      production: 'Use production_safe (5 minutes) or longer',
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
  
  try {
    const { MetaConfigService } = await import('./src/services/metaConfigService.js');
    const config = await MetaConfigService.getConfigByOrganization(organizationId);
    
    if (!config) {
      return res.json({
        success: false,
        message: 'No Meta configuration found in database',
        organizationId,
        result: null
      });
    }
    
    return res.json({
      success: true,
      message: 'Meta configuration retrieved from database',
      organizationId,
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
    console.error('Error retrieving Meta configuration:', error);
    
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      organizationId
    });
  }
});

// Global error handler for JSON parsing and other errors (must be after all routes)
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction): void => {
  // Handle JSON parsing errors
  if (err instanceof SyntaxError && 'body' in err) {
    console.error('❌ [Server] JSON parsing error:', err.message);
    console.error('❌ [Server] Request URL:', req.url);
    console.error('❌ [Server] Content-Type:', req.headers['content-type']);
    res.status(400).send('Bad Request: Invalid JSON payload');
    return;
  }
  
  // Handle other errors
  console.error('❌ [Server] Unhandled error:', err);
  res.status(500).send('Internal server error');
});

// Start server
server.listen(SERVER_CONFIG.PORT, () => {
  // Get production URL from environment or use default
  const PRODUCTION_URL = process.env.PRODUCTION_URL || 'https://rushclick-crm-cymc.onrender.com';
  const INTEGRATION_KEY = process.env.CALLERDESK_INTEGRATION_KEY || '249785e1feb2e24ce12d58d46cb63a608dda';
  
  console.log(`🚀 RushClick CRM Backend Server Started on port ${SERVER_CONFIG.PORT}`);
  console.log(`📊 Health Check: http://localhost:${SERVER_CONFIG.PORT}/api/google-ads/health`);
  console.log(`🔌 Socket.IO: http://localhost:${SERVER_CONFIG.PORT}`);
  console.log(`📞 CallerDesk Webhook (Local): http://localhost:${SERVER_CONFIG.PORT}/callerdesk/webhook/${INTEGRATION_KEY}`);
  console.log(`📞 CallerDesk Webhook (Integration Key): http://localhost:${SERVER_CONFIG.PORT}/webhooks/callerdesk/${INTEGRATION_KEY}`);
  console.log(`🌐 Production Webhook URL: ${PRODUCTION_URL}/callerdesk/webhook/${INTEGRATION_KEY}`);
  console.log(`🌐 Production Webhook URL (Integration Key): ${PRODUCTION_URL}/webhooks/callerdesk/${INTEGRATION_KEY}`);
  console.log(`Maxpine CRM Backend Server Started on port ${SERVER_CONFIG.PORT}`);
  console.log(`Health Check: http://localhost:${SERVER_CONFIG.PORT}/api/google-ads/health`);
  console.log(`Socket.IO: http://localhost:${SERVER_CONFIG.PORT}`);
  
  // Start keep-alive service for Render free tier (with delay to avoid 502 errors)
  if (process.env.NODE_ENV === 'production') {
    setTimeout(() => {
      KeepAliveService.start();
    }, 30000);
  }
});

// Initialize Facebook Services
const facebookLeads = new FacebookLeadsService();
facebookLeads.setSocketIO(io);

// Auto-load configuration from database
(async () => {
  try {
    const { MetaConfigService } = await import('./src/services/metaConfigService.js');
    const configs = await MetaConfigService.getAllConfigs();
    
    if (configs.length > 0) {
      const config = configs[0];
      if (config) {
        await facebookLeads.setOrganization(config.organization_id, { autoStartPolling: false });
        const status = facebookLeads.getStatus();
        console.log(`Meta configuration loaded: ${status.forms.length} active forms for org ${config.organization_id}`);
      }
    } else {
      console.log('ℹ️  No Meta webhook configurations found in database');
    }
  } catch (error) {
    // Only log if it's not a connection error (those are handled in the service)
    if (!(error instanceof Error && error.message?.includes('fetch failed'))) {
      console.error('Error loading Meta configurations:', error);
    }
  }
})();

// Socket.IO connection handling
io.on('connection', async (socket: Socket) => {
  console.log(`Client connected: ${socket.id} (Total: ${io.engine.clientsCount})`);
  
  // Try to load Meta configuration from database (only if not already loaded)
  // Skip loading on every connection to avoid repeated errors
  if (!facebookLeads.getStatus().organizationId) {
    try {
      const { MetaConfigService } = await import('./src/services/metaConfigService.js');
      const configs = await MetaConfigService.getAllConfigs();
      
      if (configs && configs.length > 0 && configs[0]) {
        const config = configs[0];
        await facebookLeads.setOrganization(config.organization_id, { autoStartPolling: false });
      }
    } catch (error) {
      // Silently handle connection errors (already logged in service)
      if (!(error instanceof Error && error.message?.includes('fetch failed'))) {
        console.error('Error loading Meta configuration:', error);
      }
    }
  }
  
  // Send initial connection confirmation
  socket.emit('connected', {
    message: 'Connected to Maxpine CRM Socket.IO server',
    clientId: socket.id,
    timestamp: new Date().toISOString(),
    serverInfo: {
      version: '1.0.0',
      features: ['meta-forms', 'real-time-updates', 'webhooks', 'meta-leads']
    }
  });
  
  // Send initial status to newly connected client
  socket.emit('leads-status', facebookLeads.getStatus());
  
  // Handle client requests for status updates
  socket.on('get-leads-status', () => {
    socket.emit('leads-status', facebookLeads.getStatus());
  });
  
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
  
  // Handle organization setup
  socket.on('set-organization', async (data: any) => {
    try {
      const { organization_id } = data;
      if (!organization_id) {
        socket.emit('organization-error', { error: 'organization_id is required' });
        return;
      }

      await facebookLeads.setOrganization(organization_id, { autoStartPolling: true });

      socket.emit('organization-set', {
        organization_id,
        message: `Meta configuration loaded for organization ${organization_id}`,
        leadsStatus: facebookLeads.getStatus()
      });
    } catch (error) {
      socket.emit('organization-error', { 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  // Handle Meta Forms events
  socket.on('get-meta-forms', async (data: any) => {
    try {
      const { organization_id } = data;
      if (!organization_id) {
        socket.emit('meta-forms-error', { error: 'organization_id is required' });
        return;
      }
      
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
    console.log(`Client disconnected: ${socket.id} (Reason: ${reason}, Remaining: ${io.engine.clientsCount})`);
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
  console.error('Uncaught Exception:', err.message);
  errorCount++;
  KeepAliveService.stop();
  
  setTimeout(() => {
    try {
      KeepAliveService.start();
    } catch (restartError) {
      console.error('Failed to restart keep-alive service:', restartError);
    }
  }, 5000);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  errorCount++;
});