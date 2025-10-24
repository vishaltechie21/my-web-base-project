import dotenv from "dotenv";
// Load environment variables from root directory
dotenv.config({ path: '../.env' }); 
// console.log('🔧 Environment Variables Check:');
// console.log('SMTP_USER:', process.env.SMTP_USER);
// console.log('SMTP_PASS:', process.env.SMTP_PASS ? 'SET' : 'NOT SET');
// console.log('EMAIL_FROM:', process.env.EMAIL_FROM);

import express from 'express';
import cors from 'cors';
import { SERVER_CONFIG } from './src/config/constants.js';
import { KeepAliveService } from './src/services/keepAliveService.js';
import googleAdsRoutes from './src/routes/googleAds.js';
import webhookRoutes from './src/routes/webhooks.js';
import notificationRoutes from './src/routes/notifications.js';
import xAdsRoutes from './src/routes/xAds.js';
import websiteLeadRoutes from './src/routes/websiteLead.js';
import whatsappRoutes from './src/routes/whatsapp.js';
import fcmPushRoutes from './src/routes/fcmPush.js';
import notificationWebhookRoutes from './src/routes/notificationWebhook.js';
import emailRoutes from './src/routes/email.js';
import tataTeleRoutes from './src/routes/tataTele.js';

const app = express();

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
app.get("/",(req,res)=>{
  res.send("Server runninng!")
})

// Routes
app.use('/api/google-ads', googleAdsRoutes);
app.use('/webhook', webhookRoutes);
app.use('/webhooks', notificationRoutes);

//  routes
app.use('/api/x-ads', xAdsRoutes);
app.use('/api/website-lead', websiteLeadRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/fcm', fcmPushRoutes);
app.use('/webhook/notification', notificationWebhookRoutes);
app.use('/api/email', emailRoutes);
app.use('/', tataTeleRoutes);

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
