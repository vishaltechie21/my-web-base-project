import './src/config/env.js';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import compression from 'compression';
import http from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { SERVER_CONFIG } from './src/config/constants.js';

// Debug logger - use instead of console.log for consistent output
const debugLog = (...args: unknown[]): void => {
  if (process.env.NODE_ENV !== 'production') {
    console.log('[DEBUG]', ...args);
  }
};
import { KeepAliveService } from './src/services/keepAliveService.js';
import { SessionExpiryService } from './src/services/sessionExpiryService.js';
import googleAdsRoutes from './src/routes/googleAds.js';
import googleAdsManagementRoutes from './src/routes/googleAdsManagement.js';
import googleAdsOptimizationRoutes from './src/routes/googleAdsOptimization.js';
import webhookRoutes from './src/routes/webhooks.js';
import notificationRoutes from './src/routes/notifications.js';
import xAdsRoutes from './src/routes/xAds.js';
import websiteLeadRoutes from './src/routes/websiteLead.js';
import whatsappRoutes from './src/routes/whatsapp.js';
import whatsappWebRoutes from './src/routes/whatsappWeb.js';
import { WhatsAppWebManager } from './src/services/whatsappWebManager.js';
import fcmPushRoutes from './src/routes/fcmPush.js';
import facebookLeadAdsRoutes from './src/routes/facebookLeadAds.js';
import metaFormsRoutes from './src/routes/metaForms.js';
import metaOAuthRoutes from './src/routes/metaOAuth.js';
import googleAuthRoutes from './src/routes/googleAuth.js';
import { FacebookLeadAdsWebhook } from './src/webhook/facebookLeadAdsWebhook.js';
import { WhatsAppWebhook } from './src/webhook/whatsappWebhook.js';
import notificationWebhookRoutes from './src/routes/notificationWebhook.js';
import emailRoutes from './src/routes/email.js';
import tataTeleRoutes from './src/routes/tataTele.js';
import aiCallingRoutes from './src/routes/aiCalling.js';
import callerdeskRoutes from './src/routes/callerdesk.js';
import ivrWaleRoutes from './src/routes/ivrwale.js';
import { sipService } from './src/services/sipService.js';
import { aiCallingService } from './src/services/aiCallingService.js';
import { ActivityLogController } from './src/controllers/activityLogController.js';
import { AnalyticsService } from './src/services/AnalyticsService.js';
import { loadAuthContext } from './src/authorization/authContextLoader.js';
import {
  canViewPerformanceReports,
  assertPerformanceReportUserInScope,
} from './src/authorization/sessionScopeAuthorization.js';
import { ControllerAuthError } from './src/authorization/controllerAuthorization.js';
import { CallerDeskService } from './src/services/callerdeskService.js';
import { supabase } from './src/config/database.js';
import { FacebookLeadsService } from './src/services/facebookLeadsService.js';
import path from 'path';
import websiteManagementRoutes from './src/routes/websiteManagement.js';
import toolsRoutes from './src/routes/tools.js';
import allUserRoutes from './src/routes/users.js';
import databaseStudioRoutes from './src/routes/databaseStudio.js';
import sessionContextRoutes from './src/routes/sessionContext.js';
import biometricRoutes from './src/routes/biometric.js';
import hrRoutes from './src/routes/hr.js';
import hrmsDashboardRoutes from './src/routes/hrmsDashboard.js';
import performanceRoutes from './src/routes/performance.js';
import onboardingRoutes from './src/routes/onboarding.js';
import offboardingRoutes from './src/routes/offboarding.js';
import appraisalRoutes from './src/routes/appraisal.js';
import { QuotationExpiryService } from './src/services/quotationExpiryService.js';
import { TataTeleService } from './src/services/tataTeleService.js';
import { aiLeadAssignmentWatcher } from './src/services/aiLeadAssignmentWatcher.js';
import housingRoutes from './src/routes/housing.js';
import otpRoutes from './src/routes/otp.js';
import feedbackRoutes from './src/routes/feedback.js';
import uploadRoutes from './src/routes/upload.js';
import propertiesRoutes from './src/routes/properties.js';
import adminAnalyticsRoutes from './src/routes/adminAnalytics.js';
import leadsRoutes from './src/routes/leads.js';
import filterOptionsRoutes from './src/routes/filterOptions.js';
import organizationLeadStatusRoutes from './src/routes/organizationLeadStatus.js';
import dealStageRoutes from './src/routes/dealStages.js';
import crmDashboardRoutes from './src/routes/crmDashboard.js';
import crmReportRoutes from './src/routes/crmReports.js';
import inventoryDashboardRoutes from './src/routes/inventoryDashboard.js';
import projectsRoutes from './src/routes/projects.js';
import leavesRoutes from './src/routes/leaves.js';
import attendanceRoutes from './src/routes/attendance.js';
import authRoutes from './src/routes/auth.js';
import authV2Routes from './src/routes/authV2.js';
import migrationAdminRoutes from './src/routes/migrationAdmin.js';
import dealsBoardRoutes from './src/routes/dealsBoard.js';
import timelineRoutes from './src/routes/timeline.js';
import quotationsRoutes from './src/routes/quotations.js';
import crmSalesRoutes from './src/routes/crmSales.js';
import dealInventoryReadRoutes from './src/routes/dealInventoryRead.js';
import callingReadRoutes from './src/routes/callingRead.js';
import unitReleaseRequestRoutes from './src/routes/unitReleaseRequest.js';
import unitTimelineRoutes from './src/routes/unitTimeline.js';
import hrmsDocumentRoutes from './src/routes/hrmsDocument.js';
import employeeTimelineRoutes from './src/routes/employeeTimeline.js';
import noticeRoutes from './src/routes/notice.js';
import hrmsTaskRoutes from './src/routes/hrmsTask.js';
import singularUserRoutes from './src/routes/user.js';
import departmentRoutes from './src/routes/departments.js';
import plotRoutes from './src/routes/plots.js';
import callLogRoutes from './src/routes/callLogs.js';
import paymentRoutes from './src/routes/payments.js';
import { initializeSubscriptionJobs } from './src/jobs/subscriptionJobs.js';
import { initializeIvrWaleSyncJob } from './src/jobs/ivrwaleSyncJob.js';
import { NotificationSocketService } from './src/services/notificationSocketService.js';
import workingDayPlanRoutes from './src/routes/workingDayPlan.js';
import workingShiftRoutes from './src/routes/workingShift.js';
import assignmentRuleRoutes from './src/routes/assignmentRule.js';
import taskRoutes from './src/routes/task.js';
import userNotificationRoutes from './src/routes/userNotifications.js';
import projectAgentRoutes from './src/routes/projectAgents.js';
import managerRoutes from './src/routes/manager.js';
import jobApplicationRoutes from './src/routes/jobApplication.js';
import recruitmentRoutes from './src/routes/recruitment.js';
import sessionManagementRoutes from './src/routes/sessionManagement.js';
import supportTicketRoutes from './src/routes/supportTicket.js';
import portalSettingsRoutes from './src/routes/portalSettings.js';
import printFormatRoutes from './src/routes/printFormats.js';
import form16Routes from './src/routes/form16.js';
import essRoutes from './src/routes/ess.js';
import hrmsAssetRoutes from './src/routes/hrmsAssets.js';
import orgSubscriptionRoutes from './src/routes/orgSubscription.js';
// Hospital Management (HMS)
import hospitalDashboardRoutes from './src/routes/hospitalDashboard.js';
import hospitalPatientRoutes from './src/routes/hospitalPatients.js';
import hospitalAppointmentRoutes from './src/routes/hospitalAppointments.js';
import hospitalDoctorRoutes from './src/routes/hospitalDoctors.js';
import publicHospitalDoctorRoutes from './src/routes/publicHospitalDoctors.js';
import publicHospitalReportRoutes from './src/routes/publicHospitalReports.js';
import hospitalStaffRoutes from './src/routes/hospitalStaff.js';
import hospitalDepartmentRoutes from './src/routes/hospitalDepartments.js';
import hospitalPrescriptionRoutes from './src/routes/hospitalPrescriptions.js';
import hospitalLabRoutes from './src/routes/hospitalLab.js';
import hospitalPharmacyRoutes from './src/routes/hospitalPharmacy.js';
import hospitalBillingRoutes from './src/routes/hospitalBilling.js';
import hospitalIpdRoutes from './src/routes/hospitalIpd.js';
import factoryRoutes from './src/routes/factory.js';
import accountsRoutes from './src/routes/accounts.js';
import { OrgSubscriptionService } from './src/services/orgSubscriptionService.js';




const app = express();
app.set('trust proxy', true);
const server = http.createServer(app);
aiCallingService.initializeVobizStreamServer(server);

server.on('upgrade', (request, _socket) => {
  try {
    const rawUrl = request.url || '/';
    const url = new URL(rawUrl, 'http://localhost');
    if (url.pathname === '/api/ai-calling/vobiz-stream') {
    }
  } catch (error) {
    console.error('[AI Call] Failed to inspect upgrade request:', error);
  }
});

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

// Configure Socket.IO rooms for targeted notifications
io.on('connection', (socket: Socket) => {
  const userId = socket.handshake.query.userId || socket.handshake.auth.userId;

  if (userId && typeof userId === 'string') {
    socket.join(`user:${userId}`);
  }

  // ✅ OPTIMIZED: Support Ticket Real-time Handlers
  socket.on('support-ticket:join', (ticketId: string) => {
    socket.join(`ticket:${ticketId}`);
    console.log(`🎫 [Socket] User ${userId} joined ticket room: ${ticketId}`);
  });

  socket.on('support-ticket:leave', (ticketId: string) => {
    socket.leave(`ticket:${ticketId}`);
    console.log(`🎫 [Socket] User ${userId} left ticket room: ${ticketId}`);
  });

  socket.on('support-ticket:message-sent', (data: { ticketId: string; message: any }) => {
    console.log(`📨 [Socket] Broadcasting new message to ticket:${data.ticketId}`);
    // Broadcast to all users in the ticket room EXCEPT the sender
    socket.to(`ticket:${data.ticketId}`).emit('support-ticket:new-message', data.message);
  });

  socket.on('disconnect', () => {
    if (userId) {
      socket.leave(`user:${userId}`);
    }
  });
});

// Middleware

app.use(compression());

app.use(cors({
  // Every API call carries Authorization, so without this the browser keeps
  // sending an extra OPTIONS request before the real one.
  maxAge: 86400,
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'x-organization-id',
    'x-user-role',
    'x-user-id',
    'X-Organization-Id',
    'X-User-Role',
    'X-User-Id',
    'Accept',
    'Cache-Control',
    'Pragma',
    'X-Requested-With',
    'x-client-version'
  ]
}));

app.use((req, res, next) => {
  next();
});

// JSON body parser - MUST be before routes
app.use(express.json({
  limit: '10mb',
  verify: (req: Request, _res: Response, buf: Buffer) => {
    (req as { rawBody?: Buffer }).rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve generated VOBIZ TTS audio files
app.use('/audio', express.static(path.join(process.cwd(), 'public/audio')));

// Debug middleware for CallerDesk webhook (only log for specific route)
app.use('/callerdesk/webhook', (req, res, next) => {
  debugLog('🔍 [Server] CallerDesk webhook request received');
  debugLog('🔍 [Server] Method:', req.method);
  debugLog('🔍 [Server] URL:', req.url);
  debugLog('🔍 [Server] Content-Type:', req.headers['content-type']);
  // Log body availability
  if (req.body && Object.keys(req.body).length > 0) {
    debugLog('🔍 [Server] Body parsed successfully:', JSON.stringify(req.body).substring(0, 500));
  } else {
    debugLog('🔍 [Server] Body is empty or not parsed. Check Content-Type header.');
  }
  next();
});

// Debug middleware for all webhook requests
app.use((req, res, next) => {
  if (req.path.includes('webhook')) {
  }
  next();
});

// Direct Facebook webhook routes (Facebook expects /webhook, not /webhook/facebook-leadgen)
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Vishray CRM Backend',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get('/api/public-config', (_req, res) => {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.ERP_SUPABASE_URL || null;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || null;

  return res.status(200).json({
    success: true,
    data: {
      supabaseUrl,
      supabaseAnonKey,
      firebase: {
        apiKey: process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || null,
        authDomain: process.env.FIREBASE_AUTH_DOMAIN || process.env.VITE_FIREBASE_AUTH_DOMAIN || null,
        projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || null,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || null,
        messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || null,
        appId: process.env.FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID || null,
      }
    }
  });
});

// server test 
app.get("/", (req, res) => {
  res.send("Server runninng!")
})

app.get('/api/ai-calling/vobiz-stream', (req, res) => {
  console.warn('[AI Call] Plain HTTP request reached VOBIZ stream endpoint without websocket upgrade', {
    host: req.headers.host,
    upgrade: req.headers.upgrade,
    connection: req.headers.connection,
    forwardedProto: req.headers['x-forwarded-proto'],
    userAgent: req.headers['user-agent'],
  });
  res.status(426).json({
    success: false,
    message: 'WebSocket upgrade required for /api/ai-calling/vobiz-stream',
  });
});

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
  const VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || 'test_webhook_token_123';

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

app.post('/webhook', (req, res) => {
  FacebookLeadAdsWebhook.handleWebhook(req, res);
});

// Dedicated WhatsApp webhook routes
app.get('/whatsapp-webhook', WhatsAppWebhook.verifyWebhook);
app.post('/whatsapp-webhook', WhatsAppWebhook.handleWebhook);

// CallerDesk Tokenized Webhook Route
// POST /api/callerdesk/webhook/:token
// Secure webhook endpoint that validates token before processing
const handleCallerDeskWebhook = async (req: express.Request, res: express.Response) => {
  try {
    const { token } = req.params;

    // Validate that we have a body (express.json may leave body empty for some requests)
    if (req.body === undefined || req.body === null) {
      req.body = {};
    }

    debugLog(`📞 [Server] CallerDesk Webhook: ${req.body.CallSid || req.body.call_id || 'no-id'} (${req.body.Status || req.body.status || 'no-status'})`);

    // 1. Resolve Organization ID
    // Check if token matches integration_key in config table OR organization_token in users table
    let organizationId: string | null = null;

    // Try integration_key first
    const { data: config } = await supabase
      .from('organization_tata_tele_config')
      .select('organization_id')
      .eq('integration_key', token)
      .eq('is_active', true)
      .eq('calling_platform', 'callerdesk')
      .maybeSingle();

    if (config) {
      organizationId = config.organization_id;
    } else {
      // Try organization_token or callerdesk_token second
      // match organization_token OR callerdesk_token
      const { data: userOrg } = await supabase
        .from('users')
        .select('id')
        .or(`organization_token.eq.${token},callerdesk_token.eq.${token}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (userOrg) {
        organizationId = userOrg.id;
        debugLog('✅ [Server] Matched Organization via Organization/CallerDesk Token');
      }
    }

    if (!organizationId) {
      console.error('❌ [Server] No active CallerDesk configuration found for token');
      return res.status(404).send('Error processing webhook: Organization configuration not found');
    }

    // 2. Normalize Payload
    // Check if it's the custom/legacy format (UpperCamelCase keys)
    let payload = req.body;

    if (payload.CallSid || payload.SourceNumber) {
      debugLog('🔄 [Server] Detected Custom/Legacy Payload format. Normalizing...');

      const cleanTime = (t: string | undefined) => {
        if (!t) return null;
        // Replace 'n' or ' ' with 'T' for ISO format
        let iso = t.replace('n', 'T').replace(' ', 'T');
        // If no timezone specified (no Z and no +), assume IST (+05:30)
        if (!iso.includes('Z') && !iso.includes('+') && !iso.endsWith('Z')) {
          iso += '+05:30';
        }
        return iso;
      };

      let direction: 'inbound' | 'outbound' = 'outbound';
      const rawDirection = (payload.Direction || '').toUpperCase();
      if (rawDirection.includes('INBOUND') || rawDirection === 'IVR') direction = 'inbound';
      else if (rawDirection.includes('OBD') || rawDirection.includes('OUTBOUND') || rawDirection === 'WEBOBD') direction = 'outbound';

      let status = (payload.Status || '').toLowerCase();
      if (status === 'answer') status = 'answered';

      payload = {
        ...payload,
        call_id: payload.CallSid || payload.call_id,
        from_number: payload.SourceNumber || payload.from_number || '',
        to_number: payload.DestinationNumber || payload.to_number || '',
        dial_whom_number: payload.DialWhomNumber,
        start_time: cleanTime(payload.StartTime) || new Date().toISOString(),
        end_time: cleanTime(payload.EndTime),
        duration: parseInt(payload.CallDuration || '0', 10),
        status: status,
        direction: direction,
        recording_url: payload.CallRecordingUrl || payload.recording_url,
        event_type: 'call_report',
      };
    }

    // NEW: Fire real-time status updates for transitions (ringing, answered, etc.)
    await CallerDeskService.emitRealtimeCallStatus(payload, organizationId, io);

    // Process with CallerDeskService
    await CallerDeskService.processWebhook(payload, organizationId);

    return res.status(200).send('Webhook received successfully');

  } catch (error) {
    console.error('❌ [Server] Error processing webhook:', error);
    console.error('❌ [Server] Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    return res.status(500).send('Error processing webhook');
  }
};

// Register for both paths
app.post('/callerdesk/webhook/:token', handleCallerDeskWebhook);
app.post('/api/callerdesk/webhook/:token', handleCallerDeskWebhook);

// Public (unauthenticated) doctor profiles and lab report checks — MUST be mounted before any
// `app.use('/', ...)` router that runs `extractUserFromHeaders` globally.
app.use('/api/public/hospital/doctors', publicHospitalDoctorRoutes);
app.use('/api/public/hospital/reports', publicHospitalReportRoutes);

// Routes
app.use('/api/google-ads', googleAdsRoutes);
app.use('/api/google-ads-management', googleAdsManagementRoutes);
app.use('/api/google-ads-optimization', googleAdsOptimizationRoutes);
app.use('/webhook', webhookRoutes);
app.use('/webhooks', notificationRoutes);

//  routes
app.use('/api/x-ads', xAdsRoutes);
app.use('/api/website-lead', websiteLeadRoutes);
app.use('/api/website-management', websiteManagementRoutes);
app.use('/api/tools', toolsRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/whatsapp-web', whatsappWebRoutes);
app.use('/api/fcm', fcmPushRoutes);
app.use('/api/facebook-leads', facebookLeadAdsRoutes);
app.use('/api/meta-forms', metaFormsRoutes);
app.use('/api/integrations/meta', metaOAuthRoutes); // Meta OAuth callback route
app.use('/api/auth/google', googleAuthRoutes); // Google Authentication routes
app.use('/webhook/notification', notificationWebhookRoutes);
app.use('/api/email', emailRoutes);
app.use('/api/users', allUserRoutes);
app.use('/api/database-studio', databaseStudioRoutes);
app.use('/api/users', singularUserRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/session-context', sessionContextRoutes);
app.use('/api/hr', hrRoutes);
app.use('/api/hrms/dashboard', hrmsDashboardRoutes);
app.use('/api/performance', performanceRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/offboarding', offboardingRoutes);
app.use('/api/job-applications', jobApplicationRoutes);
app.use('/api/recruitment', recruitmentRoutes);
app.use('/api/admin/analytics', adminAnalyticsRoutes);
app.use('/api/appraisal', appraisalRoutes);
app.use('/api/housing', housingRoutes);
app.use('/api/otp', otpRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/properties', propertiesRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/deals', dealsBoardRoutes);
app.use('/api/timeline', timelineRoutes);
app.use('/api/quotations', quotationsRoutes);
app.use('/api/crm-sales', crmSalesRoutes);
app.use('/api/deal-inventory', dealInventoryReadRoutes);
app.use('/api/calling', callingReadRoutes);
app.use('/api/unit-release-requests', unitReleaseRequestRoutes);
app.use('/api/filter-options', filterOptionsRoutes);
app.use('/api/organization-lead-statuses', organizationLeadStatusRoutes);
app.use('/api/deal-stages', dealStageRoutes);
app.use('/api/crm/dashboard', crmDashboardRoutes);
app.use('/api/crm/reports', crmReportRoutes);
app.use('/api/crm/inventory', inventoryDashboardRoutes);
app.use('/api/unit-timeline', unitTimelineRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/leaves', leavesRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/v2/auth', authV2Routes);
app.use('/api/v2/admin/migration', migrationAdminRoutes);
app.use('/api/session-management', sessionManagementRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/subscriptions', orgSubscriptionRoutes);

// Register ai-calling routes BEFORE tataTeleRoutes to avoid route conflicts
app.use('/api/ai-calling', aiCallingRoutes);
app.use('/', tataTeleRoutes);
app.use('/', callerdeskRoutes);
app.use('/', ivrWaleRoutes);
app.use('/', biometricRoutes);
app.use('/', hrmsDocumentRoutes);
app.use('/', employeeTimelineRoutes);
app.use('/', noticeRoutes);
app.use('/', hrmsTaskRoutes);
app.use('/', workingDayPlanRoutes);
app.use('/', workingShiftRoutes);
app.use('/api/assignment-rules', assignmentRuleRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/notifications', userNotificationRoutes);
app.use('/api/project-agents', projectAgentRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/call-logs', callLogRoutes);
app.use('/api/support-tickets', supportTicketRoutes);
app.use('/api/portal-settings', portalSettingsRoutes);
app.use('/api/print-formats', printFormatRoutes);
app.use('/api/form16', form16Routes);
app.use('/api/ess', essRoutes);
app.use('/api/hrms/assets', hrmsAssetRoutes);

// ── Hospital Management (HMS) ──
// Each router calls authenticateJWT itself and gates every route with an
// authz.hospital.* middleware, so there is no blanket module guard here.
app.use('/api/hospital/dashboard', hospitalDashboardRoutes);
app.use('/api/hospital/patients', hospitalPatientRoutes);
app.use('/api/hospital/appointments', hospitalAppointmentRoutes);
app.use('/api/hospital/doctors', hospitalDoctorRoutes);
app.use('/api/hospital/departments', hospitalDepartmentRoutes);
app.use('/api/hospital/prescriptions', hospitalPrescriptionRoutes);
app.use('/api/hospital/lab', hospitalLabRoutes);
app.use('/api/hospital/pharmacy', hospitalPharmacyRoutes);
app.use('/api/hospital/billing', hospitalBillingRoutes);
app.use('/api/hospital/ipd', hospitalIpdRoutes);
app.use('/api/hospital/staff', hospitalStaffRoutes);

// ── Factory ──
app.use('/api/factory', factoryRoutes);

// ── Unified Accounts & Ledger ──
app.use('/api/accounts', accountsRoutes);

// WhatsApp Integration Webhook (Tokenized)
// This matches the format: /api/integrations/whatsapp/webhook/:token
app.get('/api/integrations/whatsapp/webhook/:token', WhatsAppWebhook.verifyWebhook);
app.post('/api/integrations/whatsapp/webhook/:token', WhatsAppWebhook.handleWebhook);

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

    await facebookLeads.setOrganization(organization_id);

    const response: Record<string, unknown> = {
      success: true,
      message: `Meta configuration loaded for organization ${organization_id}`,
      leadsStatus: facebookLeads.getStatus()
    };
    return res.json(response);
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

// API: Get Real-Time Webhook Configuration Guide
app.get('/api/webhooks/meta/config-guide', (req, res) => {
  const baseUrl = req.headers.host || 'your-domain.com';
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  const webhookUrl = `${protocol}://${baseUrl}/webhook/facebook-leadgen`;

  // Webhooks are always enabled (polling removed - webhooks are the only delivery method)
  res.json({
    success: true,
    message: 'Meta Webhook Configuration Guide',
    current_mode: 'Real-time webhooks',
    webhook_status: 'ENABLED ⚡',

    webhook_configuration: {
      webhook_url: webhookUrl,
      webhook_method: 'POST',
      events_to_subscribe: ['leadgen'],
      verify_token: process.env.FACEBOOK_VERIFY_TOKEN || 'your-verify-token',
    },

    setup_instructions: {
      step_1: {
        title: 'Enable Webhooks in Your App',
        action: 'Webhooks are always enabled - configure webhook URL in Meta Developer Console'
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
      api_efficient: 'Only API calls when leads arrive - no polling needed',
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

// API: Webhook Status (Webhooks are always enabled - no toggle needed)
app.post('/api/webhooks/meta/toggle', (req, res) => {
  try {
    // Webhooks are always enabled - polling removed
    return res.json({
      success: true,
      message: 'Webhooks are always enabled for real-time lead delivery',
      webhook_status: 'ENABLED ⚡',
      note: 'Polling has been removed - webhooks are the only delivery method'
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
app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction): void => {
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
  const INTEGRATION_KEY = process.env.CALLERDESK_INTEGRATION_KEY || '';

  console.log(`🚀 Vishray CRM Backend Server Started on port ${SERVER_CONFIG.PORT}`);
  console.log(`� Server Version: ${new Date().toISOString()} (CallerDesk Content-Type Fix Applied)`);
  console.log(`�📊 Health Check: http://localhost:${SERVER_CONFIG.PORT}/api/google-ads/health`);


  // Set Socket.IO instance for quotation expiry service
  QuotationExpiryService.setSocketIO(io);

  // Initialize TataTeleService with Socket.IO for real-time call events
  TataTeleService.setSocketIO(io);
  CallerDeskService.setSocketIO(io);
  NotificationSocketService.setSocketIO(io);

  // Initialize SIP service for AI calling
  if (sipService.isConfigured()) {
    sipService.register().then(() => {
      sipService.onIncomingCall((session) => {
        aiCallingService.handleSipCall(session).catch((err) => {
          console.error('[SIP] Error handling incoming SIP call:', err);
        });
      });
      sipService.onCallEnd((callId) => {
        aiCallingService.handleSipCallEnd(callId).catch((err) => {
          console.error('[SIP] Error handling SIP call end:', err);
        });
      });
    }).catch((err) => {
      console.error('[SIP] Failed to register SIP service:', err);
    });
  } else {
    console.warn('[SIP] SIP not configured. Set SIP_SERVER_HOST, SIP_USERNAME, SIP_PASSWORD to enable AI calling.');
  }

  // Initialize WhatsAppWebhook with Socket.IO
  WhatsAppWebhook.setSocketIO(io);
  WhatsAppWebManager.setSocketIO(io);

  // Auto-start AI calls when a lead gets assigned to an AI agent
  if (process.env.ENABLE_AI_WATCHER === 'true') {
    aiLeadAssignmentWatcher.start();
  } else {
    console.log('ℹ️ AI Lead Assignment Watcher is disabled via environment configuration');
  }

  // Start quotation expiry scheduled check
  if (process.env.ENABLE_QUOTATION_EXPIRY_CHECK === 'true') {
    QuotationExpiryService.startScheduledCheck();
  } else {
    console.log('ℹ️ Quotation Expiry Check is disabled via environment configuration');
  }

  // Start session expiry service (auto-logout after 1 hour of inactivity)
  SessionExpiryService.start();

  // Start Google Ads hourly sync job
  if (process.env.ENABLE_GOOGLE_ADS_SYNC === 'true') {
    import('./src/jobs/googleAdsSyncJob.js').then(({ initializeGoogleAdsSyncJob }) => {
      initializeGoogleAdsSyncJob();
    }).catch((error) => {
      console.error('❌ Failed to initialize Google Ads sync job:', error);
    });
  } else {
    console.log('ℹ️ Google Ads Sync Job is disabled via environment configuration');
  }

  // Start keep-alive service only if explicitly enabled (for Render.com free tier)
  if (process.env.ENABLE_KEEP_ALIVE === 'true' || process.env.RENDER_EXTERNAL_URL) {
    setTimeout(() => {
      KeepAliveService.start();
    }, 10000);
  }

  // Start Biometric Sync Scheduler
  if (process.env.ENABLE_BIOMETRIC_SYNC === 'true') {
    import('./src/services/soapBiometricService.js').then(({ SoapBiometricService }) => {
      SoapBiometricService.startScheduler();
    }).catch(err => console.error('Failed to start Biometric Service:', err));
  } else {
    console.log('ℹ️ Biometric Sync Scheduler is disabled via environment configuration');
  }

  // Sync code-owned subscription catalog & initialize jobs — only when subscriptions are enabled.
  if (process.env.ENABLE_SUBSCRIPTIONS === 'true' || process.env.ENABLE_SUBSCRIPTION_JOBS === 'true') {
    void (async () => {
      try {
        const result = await OrgSubscriptionService.syncDefaultCatalog();
        console.log(
          `[Subscription] Catalog synced: ${result.insertedPlans} plans inserted, ${result.insertedAddons} add-ons inserted, ${result.updatedAddonMetadata} add-on metadata rows refreshed`
        );
      } catch (error) {
        console.error('[Subscription] Failed to sync default catalog:', error);
      }

      if (process.env.ENABLE_SUBSCRIPTION_JOBS === 'true') {
        initializeSubscriptionJobs();
      }
    })();
  } else {
    console.log('ℹ️ Subscriptions are disabled via environment configuration; skipping catalog sync and jobs.');
  }

  // Initialize IVRWale Fallback Sync Jobs
  if (process.env.ENABLE_IVRWALE_SYNC === 'true') {
    initializeIvrWaleSyncJob();
  } else {
    console.log('ℹ️ IVRWale Fallback Sync Jobs are disabled via environment configuration');
  }
});

// Initialize Facebook Services
const facebookLeads = new FacebookLeadsService();
facebookLeads.setSocketIO(io as unknown as Record<string, unknown>);

// Auto-load configuration from database
(async () => {
  try {
    const { MetaConfigService } = await import('./src/services/metaConfigService.js');
    const configs = await MetaConfigService.getAllConfigs();

    if (configs.length > 0) {
      const config = configs[0];
      if (config) {
        await facebookLeads.setOrganization(config.organization_id);
      }
    } else {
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

  // Try to load Meta configuration from database (only if not already loaded)
  // Skip loading on every connection to avoid repeated errors
  if (!facebookLeads.getStatus().organizationId) {
    try {
      const { MetaConfigService } = await import('./src/services/metaConfigService.js');
      const configs = await MetaConfigService.getAllConfigs();

      if (configs && configs.length > 0 && configs[0]) {
        const config = configs[0];
        await facebookLeads.setOrganization(config.organization_id);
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
    message: 'Connected to Vishray CRM Socket.IO server',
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
  socket.on('set-organization', async (data: Record<string, unknown>) => {
    try {
      const organization_id = data.organization_id as string | undefined;
      if (!organization_id) {
        socket.emit('organization-error', { error: 'organization_id is required' });
        return;
      }

      await facebookLeads.setOrganization(organization_id);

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
  socket.on('get-meta-forms', async (data: Record<string, unknown>) => {
    try {
      const organization_id = data.organization_id as string | undefined;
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

  // ─── Activity Logging via WebSocket ───
  // WRITE: Log a single activity or a batch
  socket.on('log-activity', async (data: any) => {
    try {
      const userId = socket.handshake.query.userId || socket.handshake.auth.userId;
      if (!userId) return;

      const userAgent = socket.handshake.headers['user-agent'] || '';
      const ipAddress = socket.handshake.address || 'Unknown';

      // Handle Batch
      if (data.batch && Array.isArray(data.activities)) {
        const logsToInsert = data.activities.map((activity: any) => ({
          user_id: userId,
          session_id: data.session_id || null,
          activity_type: activity.activity_type || 'action',
          activity_name: activity.activity_name,
          details: activity.details || {},
          ip_address: ipAddress,
          user_agent: userAgent,
          created_at: activity.timestamp || new Date().toISOString()
        }));
        await supabase.from('user_activity_logs').insert(logsToInsert);
        return;
      }

      // Handle Single
      const { activity_type, activity_name, details, timestamp } = data;
      if (!activity_type || !activity_name) return;

      await supabase.from('user_activity_logs').insert({
        user_id: userId,
        session_id: data.session_id || null,
        activity_type,
        activity_name,
        details: details || {},
        ip_address: ipAddress,
        user_agent: userAgent,
        created_at: timestamp || new Date().toISOString()
      });
    } catch (error) {
      console.error('❌ [Socket] Error logging activity:', error);
    }
  });

  // READ: Fetch activity logs (admin only - enforced by client-side route guards)
  socket.on('get-activity-logs', async (params: any, callback: Function) => {
    try {
      const userId = socket.handshake.query.userId || socket.handshake.auth.userId;
      if (!userId) { callback?.({ success: false, error: 'Not authenticated' }); return; }

      const { user_id, session_id, limit = 50, offset = 0 } = params || {};

      let query = supabase
        .from('user_activity_logs')
        .select(`*, profiles:user_id ( id, name, email, role )`, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(Number(offset), Number(offset) + Number(limit) - 1);

      if (user_id) query = query.eq('user_id', user_id);
      if (session_id) query = query.eq('session_id', session_id);

      const { data, error, count } = await query;

      if (error) {
        callback?.({ success: false, error: 'Failed to fetch activity logs' });
        return;
      }

      callback?.({ success: true, data: data || [], total: count });
    } catch (error) {
      console.error('❌ [Socket] Error fetching activity logs:', error);
      callback?.({ success: false, error: 'Internal server error' });
    }
  });

  // READ: Fetch activity logs for a specific session
  socket.on('get-session-activity-logs', async (params: any, callback: Function) => {
    try {
      const userId = socket.handshake.query.userId || socket.handshake.auth.userId;
      if (!userId) { callback?.({ success: false, error: 'Not authenticated' }); return; }

      const { sessionId } = params || {};
      if (!sessionId) { callback?.({ success: false, error: 'Session ID required' }); return; }

      const { data, error } = await supabase
        .from('user_activity_logs')
        .select(`*, profiles:user_id ( id, name, email, role )`)
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true });

      if (error) {
        callback?.({ success: false, error: 'Failed to fetch session activity logs' });
        return;
      }

      callback?.({ success: true, data: data || [] });
    } catch (error) {
      console.error('❌ [Socket] Error fetching session activity logs:', error);
      callback?.({ success: false, error: 'Internal server error' });
    }
  });

  // ANALYTICS: Generate performance and activity reports
  socket.on('get-performance-report', async (params: any, callback: Function) => {
    try {
      const userId = socket.handshake.query.userId || socket.handshake.auth.userId;
      if (!userId) { callback?.({ success: false, error: 'Not authenticated' }); return; }

      const ctx = await loadAuthContext(String(userId));
      if (!ctx) { callback?.({ success: false, error: 'Not authenticated' }); return; }

      if (!(await canViewPerformanceReports(ctx))) {
        callback?.({ success: false, error: 'Forbidden: Insufficient permissions' });
        return;
      }

      const { targetUserId, startDate, endDate } = params || {};
      if (!startDate || !endDate) { callback?.({ success: false, error: 'Start and End dates required' }); return; }

      const resolvedTargetUserId = targetUserId || String(userId);
      try {
        await assertPerformanceReportUserInScope(ctx, resolvedTargetUserId);
      } catch (scopeError) {
        const message =
          scopeError instanceof ControllerAuthError
            ? scopeError.message
            : 'Forbidden: Insufficient permissions';
        callback?.({ success: false, error: message });
        return;
      }

      const report = await AnalyticsService.generatePerformanceReport({
        userId: resolvedTargetUserId,
        startDate,
        endDate
      });

      if (!report) {
        callback?.({ success: false, error: 'No activity data found for the selected period' });
        return;
      }

      callback?.({ success: true, data: report });
    } catch (error) {
      console.error('❌ [Socket] Error generating performance report:', error);
      callback?.({ success: false, error: 'Internal server error' });
    }
  });

  socket.on('disconnect', (reason: string) => {
  });
});

// Handle Socket.IO connection errors
io.on('connection_error', (err: Error) => {
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  sipService.unregister();
  KeepAliveService.stop();
  SessionExpiryService.stop();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  sipService.unregister();
  KeepAliveService.stop();
  SessionExpiryService.stop();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

// Handle uncaught exceptions with recovery
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err.message);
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
});

