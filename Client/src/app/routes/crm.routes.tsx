import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AuthorizedRoute } from './guards/AuthorizedRoute';
import { CRMLeadGuard } from './guards/CRMLeadGuard';
import { CRMTaskGuard } from './guards/CRMTaskGuard';
import { CRMCallGuard } from './guards/CRMCallGuard';
import { CRMDealGuard } from './guards/CRMDealGuard';
import { RoleBasedRedirect } from './guards/RoleBasedRedirect';
import { RoleOnlyRoute } from './guards/RoleOnlyRoute';
import UnitReleaseRequestsRouter from '@app/layout/UnitReleaseRequestsRouter';

const CrmReportsPage = lazy(() => import('@crm/reports/CrmReportsPage'));
const Dashboard = lazy(() => import('@crm/dashboard/pages/Dashboard'));
const Leads = lazy(() => import('@crm/leads/pages/Leads'));
const LeadProfile = lazy(() => import('@crm/lead-profile/pages/lead_profile'));
const LeadWhatsapp = lazy(() => import('@crm/lead-profile/pages/lead_whatsapp'));
const Deals = lazy(() => import('@crm/deals/pages/Deals'));
const DealStageSettings = lazy(() => import('@crm/deals/pages/DealStageSettings'));
const AgentUnitReleaseRequests = lazy(() => import('@crm/deals/pages/AgentUnitReleaseRequests'));
const LeadManagement = lazy(() => import('@crm/lead-management/pages/LeadManagement'));
const CreateAssignmentRule = lazy(() => import('@crm/lead-management/pages/CreateAssignmentRule'));
const LeadForm = lazy(() => import('@crm/leads/pages/CreateLeads'));
const ImportLeads = lazy(() => import('@crm/leads/pages/ImportLeads'));
const CreateSampleFilePage = lazy(() => import('@crm/leads/pages/CreateSampleFilePage'));
const GoogleAdsCallback = lazy(() => import('@crm/integrations/pages/GoogleAdsCallback'));
const GoogleAdsDashboard = lazy(() => import('@crm/google-ads/pages/Dashboard'));
const GoogleAdsCampaigns = lazy(() => import('@crm/google-ads/pages/Campaigns'));
const GoogleAdsCampaignDetails = lazy(() => import('@crm/google-ads/pages/CampaignDetails'));
const GoogleAdsAdGroups = lazy(() => import('@crm/google-ads/pages/AdGroups'));
const GoogleAdsAdGroupDetails = lazy(() => import('@crm/google-ads/pages/AdGroupDetails'));
const GoogleAdsKeywords = lazy(() => import('@crm/google-ads/pages/Keywords'));
const GoogleAdsKeywordDetails = lazy(() => import('@crm/google-ads/pages/KeywordDetails'));
const GoogleAdsAds = lazy(() => import('@crm/google-ads/pages/Ads'));
const GoogleAdsAdDetails = lazy(() => import('@crm/google-ads/pages/AdDetails'));
const GoogleAdsReports = lazy(() => import('@crm/google-ads/pages/Reports'));
const GoogleAdsConversions = lazy(() => import('@crm/google-ads/pages/Conversions'));
const GoogleAdsConversionDetails = lazy(() => import('@crm/google-ads/pages/ConversionDetails'));
const GoogleAdsAudiences = lazy(() => import('@crm/google-ads/pages/Audiences'));
const GoogleAdsBiddingStrategies = lazy(() => import('@crm/google-ads/pages/BiddingStrategies'));
const GoogleAdsSearchTerms = lazy(() => import('@crm/google-ads/pages/SearchTerms'));
const GoogleAdsOptimization = lazy(() => import('@crm/google-ads/pages/Optimization'));
const MetaAdsCallback = lazy(() => import('@crm/integrations/pages/MetaAdsCallback'));
const LinkedInAdsCallback = lazy(() => import('@crm/integrations/pages/LinkedInAdsCallback'));
const XAdsCallback = lazy(() => import('@crm/integrations/pages/XAdsCallback'));
const TataTeleConfig = lazy(() => import('@crm/integrations/pages/TataTeleConfig'));
const CallerDeskConfig = lazy(() => import('@crm/integrations/pages/Callerdeskconfig'));
const IvrWaleConfig = lazy(() => import('@crm/integrations/pages/IvrWaleConfig'));
const MetaWebhookConfig = lazy(() => import('@crm/integrations/pages/MetaWebhookConfig'));
const CallingPlatforms = lazy(() => import('@crm/integrations/pages/CallingPlatforms'));
const AdPlatforms = lazy(() => import('@crm/integrations/pages/AdPlatforms'));
const MetaManualLinkPage = lazy(() => import('@crm/integrations/pages/MetaManualLinkPage'));
const WebsiteIntegrations = lazy(() => import('@crm/integrations/pages/WebsiteIntegrations'));
const WebhookIntegrations = lazy(() => import('@crm/integrations/pages/WebhookIntegrations'));
const WhatsAppTemplates = lazy(() => import('@crm/integrations/pages/WhatsAppTemplates'));
const WhatsAppConversations = lazy(() => import('@crm/integrations/pages/WhatsAppConversations'));
const WhatsAppHistory = lazy(() => import('@crm/integrations/pages/WhatsAppHistory'));
const WhatsAppWorkflow = lazy(() => import('@crm/integrations/pages/WhatsAppWorkflow'));
const WhatsAppWorkflowBuilder = lazy(() => import('@crm/integrations/pages/WhatsAppWorkflowBuilder'));
const WhatsAppDemoChat = lazy(() => import('@crm/integrations/pages/WhatsAppDemoChat'));
const LiveMessages = lazy(() => import('@crm/messages/pages/LiveMessages'));
const CallDetails = lazy(() => import('@crm/calls/pages/CallDetails'));
const MissedCalls = lazy(() => import('@crm/calls/pages/MissedCalls'));
const CompletedCalls = lazy(() => import('@crm/calls/pages/CompletedCalls'));
const TataTelePage = lazy(() => import('@crm/calls/pages/TataTele'));
const CallerDeskPage = lazy(() => import('@crm/calls/pages/CallerDesk'));
const IvrWalePage = lazy(() => import('@crm/calls/pages/IvrWale'));
const CallHistoryPage = lazy(() => import('@crm/calls/pages/CallHistory'));
const CallerLivePage = lazy(() => import('@crm/calls/pages/CallerLive'));
const Activities = lazy(() => import('@crm/activities/pages/Activities'));
const SupportTickets = lazy(() => import('@crm/support/pages/SupportTickets'));
const SupportTicketDetail = lazy(() => import('@crm/support/pages/SupportTicketDetail'));
const Projects = lazy(() => import('@crm/projects/pages/Projects'));
const CreateProject = lazy(() => import('@crm/projects/pages/CreateProject'));
const EditProject = lazy(() => import('@crm/projects/pages/EditProject'));
const ProjectDetail = lazy(() => import('@crm/projects/pages/ProjectDetail'));
const OverdueUnits = lazy(() => import('@crm/inventory/pages/OverdueUnits'));
const OverduePriceUnits = lazy(() => import('@crm/inventory/pages/OverduePriceUnits'));
const InventoryDashboard = lazy(() => import('@crm/inventory/pages/InventoryDashboard'));
const InventoryStatusDetails = lazy(() => import('@crm/inventory/pages/InventoryStatusDetails'));
const PerformanceDashboard = lazy(() => import('@crm/dashboard/pages/PerformanceDashboard'));
const AgentPerformanceReport = lazy(() => import('@crm/dashboard/pages/AgentPerformanceReport'));

export default function CrmRoutes() {
  return (
    <Routes>
      <Route
        path="/leads"
        element={
          <CRMLeadGuard>
            <Leads />
          </CRMLeadGuard>
        }
      />
      <Route
        path="/leads/agent/:agentId"
        element={
          <CRMLeadGuard>
            <Leads />
          </CRMLeadGuard>
        }
      />
      <Route
        path="/leads/profile/:id"
        element={
          <CRMLeadGuard requireProfile={true}>
            <LeadProfile />
          </CRMLeadGuard>
        }
      />
      <Route
        path="/lead_whatsapp/:phoneNumber"
        element={
          <CRMLeadGuard>
            <LeadWhatsapp />
          </CRMLeadGuard>
        }
      />
      <Route
        path="/live-messages"
        element={
          <AuthorizedRoute
            feature="live_messages"
          >
            <LiveMessages />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/deals"
        element={
          <CRMDealGuard type="all">
            <Deals />
          </CRMDealGuard>
        }
      />
      <Route
        path="/deals/profile/:id"
        element={
          <CRMDealGuard type="all">
            <LeadProfile />
          </CRMDealGuard>
        }
      />
      <Route
        path="/deals/won"
        element={
          <CRMDealGuard type="won">
            <Deals />
          </CRMDealGuard>
        }
      />
      <Route
        path="/deals/lost"
        element={
          <CRMDealGuard type="lost">
            <Deals />
          </CRMDealGuard>
        }
      />
      <Route
        path="/deals/reopen"
        element={
          <CRMDealGuard type="reopen">
            <Deals />
          </CRMDealGuard>
        }
      />
      <Route
        path="/deals/stages"
        element={
          <RoleOnlyRoute roles={["administrator", "organization"]}>
            <DealStageSettings />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/deals/unit-release-requests"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <UnitReleaseRequestsRouter />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/performance"
        element={
          <CRMTaskGuard type="performance">
            <PerformanceDashboard />
          </CRMTaskGuard>
        }
      />
      <Route
        path="/performance/agent/:agentId"
        element={
          <CRMTaskGuard type="performance">
            <AgentPerformanceReport />
          </CRMTaskGuard>
        }
      />
      <Route
        path="/inventory/overdue-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverdueUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/inventory/overdue-price-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverduePriceUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/lead-management"
        element={
          <AuthorizedRoute
            feature="assignment_rules"
            permissionBypass={["manage_assignment_rules"]}
          >
            <LeadManagement />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/lead-management/create"
        element={
          <AuthorizedRoute
            feature="assignment_rules"
            permissionBypass={["manage_assignment_rules"]}
          >
            <CreateAssignmentRule />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/lead-management/edit/:ruleId"
        element={
          <AuthorizedRoute
            feature="assignment_rules"
            permissionBypass={["manage_assignment_rules"]}
          >
            <CreateAssignmentRule />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/leads/new"
        element={<RoleBasedRedirect />}
      />
      <Route
        path="/leads/create-leads"
        element={
          <AuthorizedRoute
            feature="leads"
            permissionBypass={["access_leads"]}
          >
            <LeadForm />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/leads/import"
        element={
          <AuthorizedRoute
            feature="leads"
            permissionBypass={["export_leads"]}
          >
            <ImportLeads />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/leads/import/create-sample"
        element={
          <AuthorizedRoute
            feature="leads"
            permissionBypass={["export_leads"]}
          >
            <CreateSampleFilePage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <AdPlatforms />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/google-ads/callback"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <GoogleAdsCallback />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/meta-ads/callback"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <MetaAdsCallback />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/linkedin-ads/callback"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <LinkedInAdsCallback />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/x-ads/callback"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <XAdsCallback />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/tata-tele"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <TataTeleConfig />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/caller-desk"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <CallerDeskConfig />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/ivr-wale"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <IvrWaleConfig />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/meta-webhook-config"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <MetaWebhookConfig />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/setup/ad-platforms"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <AdPlatforms />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/meta-ads/manual"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <MetaManualLinkPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/setup/calling"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <CallingPlatforms />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/setup/website"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WebsiteIntegrations />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/setup/webhook"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WebhookIntegrations />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/whatsapp/templates"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_whatsapp"
            permissionExemptRoles={["organization"]}
          >
            <WhatsAppTemplates />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/whatsapp/conversations"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_whatsapp"
            permissionExemptRoles={["organization"]}
          >
            <WhatsAppConversations />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/whatsapp/data"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_whatsapp"
            permissionExemptRoles={["organization"]}
          >
            <WhatsAppHistory />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/whatsapp/workflow"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_whatsapp"
            permissionExemptRoles={["organization"]}
          >
            <WhatsAppWorkflow />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/whatsapp/workflow/:id"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_whatsapp"
            permissionExemptRoles={["organization"]}
          >
            <WhatsAppWorkflowBuilder />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/integrations/whatsapp/demo-chat"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_whatsapp"
            permissionExemptRoles={["organization"]}
          >
            <WhatsAppDemoChat />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/dashboard"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsDashboard />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/campaigns"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsCampaigns />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/campaigns/:campaignId"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsCampaignDetails />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/ad-groups"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsAdGroups />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/ad-groups/:adGroupId"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsAdGroupDetails />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/keywords"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsKeywords />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/keywords/:criterionId"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsKeywordDetails />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/ads"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsAds />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/ads/:adId"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsAdDetails />
          </AuthorizedRoute>
        }
      />
      <Route path="/crm/reports" element={<CrmReportsPage />} />
      <Route path="/crm/reports/:reportId" element={<CrmReportsPage />} />
      <Route
        path="/google-ads/reports"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsReports />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/conversions"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsConversions />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/conversions/:conversionId"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsConversionDetails />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/audiences"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsAudiences />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/bidding"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsBiddingStrategies />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/optimization"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsOptimization />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/google-ads/search-terms"
        element={
          <AuthorizedRoute
            feature="integrations"
            permissions="access_google_ads"
            permissionExemptRoles={["organization"]}
          >
            <GoogleAdsSearchTerms />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/calls"
        element={
          <CRMCallGuard type="ivrwale">
            <IvrWalePage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/calls/history"
        element={
          <CRMCallGuard type="history">
            <CallHistoryPage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/calls/live"
        element={
          <CRMCallGuard type="live">
            <CallerLivePage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/calls/:callId"
        element={
          <CRMCallGuard type="history">
            <CallDetails />
          </CRMCallGuard>
        }
      />
      <Route
        path="/calls/missed"
        element={
          <CRMCallGuard type="history">
            <MissedCalls />
          </CRMCallGuard>
        }
      />
      <Route
        path="/calls/completed"
        element={
          <CRMCallGuard type="history">
            <CompletedCalls />
          </CRMCallGuard>
        }
      />
      <Route
        path="/calls/caller-desk"
        element={
          <CRMCallGuard type="caller-desk">
            <CallerDeskPage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/calls/ivr-wale"
        element={
          <CRMCallGuard type="ivrwale">
            <IvrWalePage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/organization/calls/tata-tele"
        element={
          <CRMCallGuard type="history">
            <TataTelePage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/organization/calls/history"
        element={
          <CRMCallGuard type="history">
            <CallHistoryPage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/organization/calls/caller-desk"
        element={
          <CRMCallGuard type="caller-desk">
            <CallerDeskPage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/organization/calls/ivr-wale"
        element={
          <CRMCallGuard type="ivrwale">
            <IvrWalePage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/organization/calls/live"
        element={
          <CRMCallGuard type="live">
            <CallerLivePage />
          </CRMCallGuard>
        }
      />
      <Route
        path="/activities"
        element={
          <CRMTaskGuard type="open">
            <Activities />
          </CRMTaskGuard>
        }
      />
      <Route
        path="/activities/closed"
        element={
          <CRMTaskGuard type="closed">
            <Activities />
          </CRMTaskGuard>
        }
      />
      <Route
        path="/activities/:taskId"
        element={
          <CRMTaskGuard type="open">
            <Activities />
          </CRMTaskGuard>
        }
      />
      <Route
        path="/activities/new"
        element={
          <CRMTaskGuard type="open">
            <Activities />
          </CRMTaskGuard>
        }
      />
      <Route
        path="/activities/new/:taskType"
        element={
          <CRMTaskGuard type="open">
            <Activities />
          </CRMTaskGuard>
        }
      />
      <Route
        path="/support-tickets"
        element={
          <AuthorizedRoute
            feature="support_tickets"
          >
            <SupportTickets />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/support-tickets/view/:ticketId"
        element={
          <AuthorizedRoute
            feature="support_tickets"
          >
            <SupportTicketDetail />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/inventory/dashboard"
        element={
          <AuthorizedRoute
            feature="units"
            permissions="access_inventory_dashboard"
            permissionExemptRoles={['organization', 'administrator']}
            module="units"
            action="dashboard"
          >
            <InventoryDashboard />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/inventory/details"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <InventoryStatusDetails />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/projects"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <Projects />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/projects/new"
        element={
          <AuthorizedRoute
            feature="units"
            permissions="can_add_projects"
          >
            <CreateProject />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/projects/:id"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <ProjectDetail />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/projects/:id/edit"
        element={
          <AuthorizedRoute
            feature="units"
            permissions="can_edit_projects"
          >
            <EditProject />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/dashboard"
        element={
          <AuthorizedRoute
          >
            <Dashboard />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/leads"
        element={
          <AuthorizedRoute
            feature="leads"
          >
            <Leads />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/leads/create"
        element={
          <AuthorizedRoute
            feature="leads"
          >
            <LeadForm />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/deals"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/deals/won"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/deals/lost"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/deals/reopen-requests"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/deals/unit-release-requests"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <AgentUnitReleaseRequests />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/inventory/overdue-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverdueUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/inventory/overdue-price-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverduePriceUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/calls/history"
        element={
          <AuthorizedRoute
            feature="calling"
          >
            <IvrWalePage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/calls/completed"
        element={
          <AuthorizedRoute
            feature="calling"
          >
            <CompletedCalls />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/calls/missed"
        element={
          <AuthorizedRoute
            feature="calling"
          >
            <MissedCalls />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/tasks/open"
        element={
          <AuthorizedRoute
            feature="tasks"
          >
            <Activities />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/channel-partner/tasks/closed"
        element={
          <AuthorizedRoute
            feature="tasks"
          >
            <Activities />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/dashboard"
        element={
          <AuthorizedRoute
          >
            <Dashboard />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/leads"
        element={
          <AuthorizedRoute
            feature="leads"
          >
            <Leads />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/leads/create"
        element={
          <AuthorizedRoute
            feature="leads"
          >
            <LeadForm />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/leads/import"
        element={
          <AuthorizedRoute
            feature="leads"
          >
            <ImportLeads />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/leads/import/create-sample"
        element={
          <AuthorizedRoute
            feature="leads"
          >
            <CreateSampleFilePage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/deals"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/deals/won"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/deals/lost"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/deals/reopen"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/calls"
        element={
          <AuthorizedRoute
            feature="calling"
          >
            <IvrWalePage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/calls/completed"
        element={
          <AuthorizedRoute
            feature="calling"
          >
            <CompletedCalls />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/calls/missed"
        element={
          <AuthorizedRoute
            feature="calling"
          >
            <MissedCalls />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/calls/:callId"
        element={
          <AuthorizedRoute
            feature="calling"
          >
            <CallDetails />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/tasks/open"
        element={
          <AuthorizedRoute
            feature="tasks"
          >
            <Activities />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/tasks/closed"
        element={
          <AuthorizedRoute
            feature="tasks"
          >
            <Activities />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/ad-platforms"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <AdPlatforms />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/calling"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <CallingPlatforms />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/website"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WebsiteIntegrations />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/webhook"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WebhookIntegrations />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/whatsapp/templates"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WhatsAppTemplates />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/whatsapp/conversations"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WhatsAppConversations />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/whatsapp/workflow"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WhatsAppWorkflow />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/whatsapp/demo-chat"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WhatsAppDemoChat />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/integrations/whatsapp/data"
        element={
          <AuthorizedRoute
            feature="integrations"
          >
            <WhatsAppHistory />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/rules/lead"
        element={
          <AuthorizedRoute
            feature="assignment_rules"
            permissionBypass={["manage_assignment_rules"]}
          >
            <LeadManagement />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/rules/lead/create"
        element={
          <AuthorizedRoute
            feature="assignment_rules"
            permissionBypass={["manage_assignment_rules"]}
          >
            <CreateAssignmentRule />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/rules/lead/edit/:ruleId"
        element={
          <AuthorizedRoute
            feature="assignment_rules"
            permissionBypass={["manage_assignment_rules"]}
          >
            <CreateAssignmentRule />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/projects"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <Projects />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/inventory/overdue-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverdueUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/inventory/overdue-price-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverduePriceUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/dashboard"
        element={
          <AuthorizedRoute
          >
            <Dashboard />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/leads"
        element={
          <AuthorizedRoute
            feature="leads"
          >
            <Leads />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/deals"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/deals/won"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/deals/lost"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/deals/reopen"
        element={
          <AuthorizedRoute
            feature="deals"
          >
            <Deals />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/inventory/overdue-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverdueUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/inventory/overdue-price-units"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <OverduePriceUnits />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/inventory/dashboard"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <InventoryDashboard />
          </AuthorizedRoute>
        }
      />
    </Routes>
  );
}
