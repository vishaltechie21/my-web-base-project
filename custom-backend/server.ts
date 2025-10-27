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
    await facebookLeads.setOrganization(organization_id);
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
          await facebookLeads.setOrganization(config.organization_id);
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
      await facebookLeads.setOrganization(config.organization_id);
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
      await facebookLeads.setOrganization(organization_id);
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
