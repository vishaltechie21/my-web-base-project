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
    console.log(`Test URLs:`);
    console.log(`  - Google Ads: http://localhost:${SERVER_CONFIG.PORT}/webhook/test`);
    console.log(`  - Facebook Lead Ads: http://localhost:${SERVER_CONFIG.PORT}/webhook/facebook-leadgen/test`);
    console.log(`Notification Webhook URL: http://localhost:${SERVER_CONFIG.PORT}/webhooks/notifications`);
    console.log('==============================================');
    console.log('✅ Server is ready to receive webhooks from all platforms!');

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
