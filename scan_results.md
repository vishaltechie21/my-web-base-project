# Application Data Flow Map

## Summary
- Total Direct DB Calls (Supabase): **75**
- Total Network API Calls: **107**

## Risk Level Assessment
Due to the heavy usage of direct `supabase.from()` calls in the frontend codebase alongside some backend `fetch` requests, the risk level is **Medium to High**.
Frontend clients generally should not execute direct DML (inserts/updates/deletes) without strict RLS, but the project rules indicate RLS is **false**. This represents a significant security risk if malicious users inspect the bundled code.

## Module-wise Breakdown

### Module: Leads
- DB Calls: 23
- API Calls: 28

#### Database Calls (Supabase)
| File | Line | Function | Query Type |
|---|---|---|---|
| `Client/src/pages/leads/CreateLeads.tsx` | 987 | `now` | select |
| `Client/src/pages/leads/ImportLeads.tsx` | 910 | `buildAgentParts` | insert |
| `Client/src/services/dealSourceStatsService.ts` | 43 | `buildCountQuery` | select |
| `Client/src/services/dealSourceStatsService.ts` | 93 | `buildImportLeadQuery` | select |
| `Client/src/services/dealSourceStatsService.ts` | 112 | `buildGoogleQuery` | select |
| `Client/src/services/dealSourceStatsService.ts` | 128 | `buildMetaQuery` | select |
| `Client/src/services/dealSourceStatsService.ts` | 141 | `buildManualQuery` | select |
| `Client/src/services/dealSourceStatsService.ts` | 154 | `buildIVRQuery` | select |
| `Client/src/services/dealSourceStatsService.ts` | 169 | `buildHousingQuery` | select |
| `Client/src/services/dealSourceStatsService.ts` | 185 | `buildWebsiteQuery` | select |
| `Client/src/services/leadSourceStatsService.ts` | 37 | `buildCountQuery` | select |
| `Client/src/services/leadSourceStatsService.ts` | 79 | `buildImportLeadQuery` | select |
| `Client/src/services/leadSourceStatsService.ts` | 98 | `buildHousingQuery` | select |
| `Client/src/services/leadSourceStatsService.ts` | 117 | `buildManualCountQuery` | select |
| `Client/src/services/leadSourceStatsService.ts` | 182 | `buildTataTaleQuery` | select |
| `Client/src/services/leadSourceStatsService.ts` | 214 | `buildCallerDeskQuery` | select |
| `Client/src/services/leadSourceStatsService.ts` | 234 | `buildWebsiteQuery` | select |
| `Client/src/services/quotationService.ts` | 195 | `createQuotation` | delete |
| `Client/src/services/saleService.ts` | 131 | `createSale` | delete |
| `Client/src/services/saleService.ts` | 159 | `createSale` | delete |
| `Client/src/services/saleService.ts` | 160 | `createSale` | delete |
| `Client/src/services/saleService.ts` | 192 | `createSale` | delete |
| `Client/src/services/saleService.ts` | 193 | `createSale` | delete |

#### API Calls
| File | Line | Function | API Type |
|---|---|---|---|
| `Client/src/components/DealClosedWonModal.tsx` | 590 | `handleVerifyOtp` | Internal backend API |
| `Client/src/components/DealClosedWonModal.tsx` | 795 | `handleSave` | Internal backend API |
| `Client/src/components/DealNegotiationPlotModal.tsx` | 659 | `handleSave` | Internal backend API |
| `Client/src/components/DealNegotiationPlotModal.tsx` | 696 | `handleVerifyOtp` | Internal backend API |
| `Client/src/components/DealNegotiationPlotModal.tsx` | 1397 | `executeSave` | Internal backend API |
| `Client/src/pages/integrations/GoogleAdsCallback.tsx` | 110 | `handleOAuthCallback` | Internal backend API |
| `Client/src/pages/integrations/GoogleAdsCallback.tsx` | 195 | `handleAccountSelection` | Internal backend API |
| `Client/src/pages/leads/Leads.tsx` | 1381 | `handleRefreshHousingLeads` | Internal backend API |
| `Client/src/pages/lead_profile/lead_whatsapp.tsx` | 196 | `handleSendTemplate` | Internal backend API |
| `Client/src/pages/lead_profile/lead_whatsapp.tsx` | 235 | `handleSendTemplate` | External service |
| `Client/src/pages/lead_profile/lead_whatsapp.tsx` | 251 | `handleSendSessionMessage` | Internal backend API |
| `Client/src/pages/lead_profile/lead_whatsapp.tsx` | 288 | `handleSendSessionMessage` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 16 | `syncAllData` | Internal backend API |
| `Client/src/services/GoogleAdsManagementService.ts` | 34 | `getCampaigns` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 48 | `getCampaignById` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 69 | `getCampaignById` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 81 | `getAdGroupById` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 109 | `getAdGroupById` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 121 | `getKeywordById` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 149 | `getKeywordById` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 161 | `getAdById` | Internal backend API |
| `Client/src/services/GoogleAdsManagementService.ts` | 173 | `getConversions` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 192 | `getConversions` | External service |
| `Client/src/services/GoogleAdsManagementService.ts` | 241 | `calculateCostPerConversion` | Internal backend API |
| `Client/src/services/GoogleAdsManagementService.ts` | 271 | `calculateCostPerConversion` | Internal backend API |
| `Client/src/services/GoogleAdsManagementService.ts` | 292 | `calculateCostPerConversion` | Internal backend API |
| `Client/src/services/GoogleAdsManagementService.ts` | 302 | `calculateCostPerConversion` | Internal backend API |
| `Client/src/services/GoogleAdsManagementService.ts` | 314 | `calculateCostPerConversion` | Internal backend API |

### Module: Projects
- DB Calls: 12
- API Calls: 2

#### Database Calls (Supabase)
| File | Line | Function | Query Type |
|---|---|---|---|
| `Client/src/services/inventoryDashboardService.ts` | 137 | `basePlotRangeQuery` | select |
| `Client/src/services/projectService.ts` | 1700 | `releaseUnitFromHold` | select |
| `Client/src/services/projectService.ts` | 1725 | `releaseUnitFromHold` | select |
| `Client/src/services/projectService.ts` | 2124 | `reorderGrids` | select |
| `Client/src/services/projectService.ts` | 2126 | `reorderGrids` | update |
| `Client/src/services/projectService.ts` | 2134 | `reorderGrids` | select |
| `Client/src/services/projectService.ts` | 2139 | `reorderGrids` | update |
| `Client/src/services/projectService.ts` | 2152 | `reorderGrids` | select |
| `Client/src/services/projectService.ts` | 2175 | `reorderGrids` | update |
| `Client/src/services/projectService.ts` | 2640 | `cleanupExpiredHolds` | update |
| `Client/src/services/projectService.ts` | 2752 | `removePlotFromLeadInternal` | update |
| `Client/src/utils/inventoryImportExport.ts` | 829 | `getRowValue` | select |

#### API Calls
| File | Line | Function | API Type |
|---|---|---|---|
| `Client/src/components/PlotDetailsModal.tsx` | 889 | `handleVerifyOtp` | Internal backend API |
| `Client/src/components/PlotDetailsModal.tsx` | 976 | `handleSubmit` | Internal backend API |

### Module: Users
- DB Calls: 3
- API Calls: 8

#### Database Calls (Supabase)
| File | Line | Function | Query Type |
|---|---|---|---|
| `Client/src/pages/hrms/Leaves.tsx` | 232 | `loadData` | insert |
| `Client/src/services/leaveService.ts` | 352 | `requestLeave` | insert |
| `Client/src/services/onboardingManagementService.ts` | 244 | `createOnboarding` | delete |

#### API Calls
| File | Line | Function | API Type |
|---|---|---|---|
| `Client/src/services/attendanceService.ts` | 281 | `syncBiometricAttendance` | Internal backend API |
| `Client/src/services/hrManagementService.ts` | 198 | `mapUserRow` | Internal backend API |
| `Client/src/services/hrmsDashboardService.ts` | 113 | `buildHeaders` | External service |
| `Client/src/services/payrollService.ts` | 134 | `getPayrollConfig` | Internal backend API |
| `Client/src/services/payrollService.ts` | 217 | `testPayrollConnection` | Internal backend API |
| `Client/src/services/userService.ts` | 110 | `createOrganization` | Internal backend API |
| `Client/src/services/userService.ts` | 134 | `createManager` | Internal backend API |
| `Client/src/services/userService.ts` | 158 | `createAgent` | Internal backend API |

### Module: Dashboard
- DB Calls: 17
- API Calls: 0

#### Database Calls (Supabase)
| File | Line | Function | Query Type |
|---|---|---|---|
| `Client/src/services/dashboardService.ts` | 204 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 207 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 209 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 210 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 211 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 223 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 229 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 234 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 239 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 244 | `getAdministratorMetrics` | select |
| `Client/src/services/dashboardService.ts` | 284 | `getOrganizationMetrics` | select |
| `Client/src/services/dashboardService.ts` | 358 | `getOrganizationMetrics` | select |
| `Client/src/services/dashboardService.ts` | 394 | `getOrganizationMetrics` | select |
| `Client/src/services/dashboardService.ts` | 532 | `getManagerMetrics` | select |
| `Client/src/services/dashboardService.ts` | 958 | `getTeamMembers` | select |
| `Client/src/services/dashboardService.ts` | 996 | `buildBaseLeadsQuery` | select |
| `Client/src/services/dashboardService.ts` | 1044 | `buildUsersQuery` | select |

### Module: Others
- DB Calls: 20
- API Calls: 69

#### Database Calls (Supabase)
| File | Line | Function | Query Type |
|---|---|---|---|
| `Client/src/context/CallContext.tsx` | 257 | `handleCallCompleted` | update |
| `Client/src/pages/calls/CallerDesk.tsx` | 373 | `handlePlayAudio` | select |
| `Client/src/pages/calls/CallerDesk.tsx` | 374 | `handlePlayAudio` | select |
| `Client/src/pages/calls/CallerDesk.tsx` | 375 | `handlePlayAudio` | select |
| `Client/src/pages/calls/CompletedCalls.tsx` | 392 | `handlePlayAudio` | select |
| `Client/src/pages/calls/CompletedCalls.tsx` | 393 | `handlePlayAudio` | select |
| `Client/src/pages/calls/MissedCalls.tsx` | 319 | `MissedCalls` | select |
| `Client/src/pages/calls/MissedCalls.tsx` | 320 | `MissedCalls` | select |
| `Client/src/pages/calls/TataTele.tsx` | 373 | `handlePlayAudio` | select |
| `Client/src/pages/calls/TataTele.tsx` | 374 | `handlePlayAudio` | select |
| `Client/src/pages/calls/TataTele.tsx` | 375 | `handlePlayAudio` | select |
| `Client/src/services/documentService.ts` | 253 | `deleteDocument` | auth/storage/other |
| `Client/src/services/documentService.ts` | 312 | `getDocumentDataUrl` | auth/storage/other |
| `Client/src/services/feedbackService.ts` | 19 | `getHeaders` | auth/storage/other |
| `Client/src/services/holidayService.ts` | 221 | `deleteHoliday` | delete |
| `Client/src/services/timelineService.ts` | 151 | `createTimelineEvent` | auth/storage/other |
| `Client/src/services/timelineService.ts` | 250 | `addTimelineNote` | auth/storage/other |
| `Client/src/services/unitReleaseRequestService.ts` | 654 | `releaseUnitForLead` | update |
| `Client/src/utils/timelineUtils.ts` | 37 | `createAutoTimelineEvent` | auth/storage/other |
| `Client/src/utils/timelineUtils.ts` | 318 | `createLeadUpdateTimelineEvent` | auth/storage/other |

#### API Calls
| File | Line | Function | API Type |
|---|---|---|---|
| `Client/src/components/integrations/PlatformConfigModal.tsx` | 156 | `handleCheckFields` | Internal backend API |
| `Client/src/components/integrations/PlatformConfigModal.tsx` | 428 | `handleSubmit` | Internal backend API |
| `Client/src/components/integrations/WebsiteConfigModal.tsx` | 140 | `handleCheckFields` | Internal backend API |
| `Client/src/lib/ai-calling-api.ts` | 44 | `fetchWithAuth` | Internal backend API |
| `Client/src/lib/callerdesk-api.ts` | 79 | `initiateCall` | Internal backend API |
| `Client/src/lib/callerdesk-api.ts` | 117 | `getMembers` | External service |
| `Client/src/lib/google-ads-api.ts` | 138 | `getAccounts` | External service |
| `Client/src/lib/google-ads-api.ts` | 187 | `getAccountDetails` | External service |
| `Client/src/lib/google-ads-api.ts` | 239 | `getCampaigns` | External service |
| `Client/src/lib/linkedin-ads-api.ts` | 139 | `getCampaigns` | External service |
| `Client/src/lib/linkedin-ads-api.ts` | 239 | `getLeadForms` | External service |
| `Client/src/lib/meta-ads-api.ts` | 101 | `generateAuthUrl` | External service |
| `Client/src/lib/meta-ads-api.ts` | 127 | `generateAuthUrl` | External service |
| `Client/src/lib/tata-tele-api.ts` | 84 | `fetchWithAuth` | Internal backend API |
| `Client/src/lib/x-ads-api.ts` | 111 | `exchangeCodeForTokens` | External service |
| `Client/src/lib/x-ads-api.ts` | 144 | `getAccounts` | External service |
| `Client/src/lib/x-ads-api.ts` | 174 | `getCampaigns` | External service |
| `Client/src/lib/x-ads-api.ts` | 274 | `getLeadGenerationCards` | External service |
| `Client/src/lib/x-ads-api.ts` | 297 | `getUserProfile` | External service |
| `Client/src/pages/integrations/AdPlatforms.tsx` | 249 | `handleSyncAccount` | External service |
| `Client/src/pages/integrations/AdPlatforms.tsx` | 289 | `handleSyncAccount` | External service |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 78 | `MetaManualLinkPage` | External service |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 88 | `MetaManualLinkPage` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 115 | `MetaManualLinkPage` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 146 | `MetaManualLinkPage` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 178 | `MetaManualLinkPage` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 212 | `handleSaveCredentials` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 294 | `handleSyncForm` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 319 | `handleSyncForm` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 335 | `handleSyncForm` | Internal backend API |
| `Client/src/pages/integrations/MetaManualLinkPage.tsx` | 377 | `handleConfigureWebhook` | External service |
| `Client/src/pages/integrations/MetaWebhookConfig.tsx` | 185 | `handleUpdateFormRule` | External service |
| `Client/src/pages/integrations/MetaWebhookConfig.tsx` | 237 | `handleSyncForms` | Internal backend API |
| `Client/src/pages/integrations/MetaWebhookConfig.tsx` | 289 | `handleSyncLeads` | Internal backend API |
| `Client/src/pages/integrations/MetaWebhookConfig.tsx` | 329 | `handleSyncFormLeads` | Internal backend API |
| `Client/src/pages/integrations/MetaWebhookConfig.tsx` | 361 | `handleSubscribePage` | Internal backend API |
| `Client/src/pages/integrations/MetaWebhookConfig.tsx` | 680 | `handleTestConnection` | Internal backend API |
| `Client/src/pages/integrations/WebhookIntegrations.tsx` | 188 | `WebhookIntegrations` | External service |
| `Client/src/pages/integrations/WebhookIntegrations.tsx` | 267 | `WebhookIntegrations` | Internal backend API |
| `Client/src/pages/integrations/WebsiteFormInspector.tsx` | 43 | `handleInspect` | Internal backend API |
| `Client/src/pages/integrations/WhatsAppConversations.tsx` | 254 | `handleSendMessage` | Internal backend API |
| `Client/src/pages/messages/LiveMessages.tsx` | 39 | `fetchHistory` | Internal backend API |
| `Client/src/services/adminAnalyticsService.ts` | 43 | `Global/Unknown` | Internal backend API |
| `Client/src/services/biometricService.ts` | 171 | `syncBiometricData` | Internal backend API |
| `Client/src/services/biometricService.ts` | 203 | `syncBiometricDataRange` | Internal backend API |
| `Client/src/services/biometricService.ts` | 270 | `testBiometricConnection` | Internal backend API |
| `Client/src/services/documentService.ts` | 340 | `downloadDocument` | External service |
| `Client/src/services/documentService.ts` | 345 | `downloadDocument` | External service |
| `Client/src/services/feedbackService.ts` | 39 | `createFeedback` | Internal backend API |
| `Client/src/services/feedbackService.ts` | 68 | `getFeedbackList` | Internal backend API |
| `Client/src/services/feedbackService.ts` | 91 | `getFeedbackDetails` | Internal backend API |
| `Client/src/services/feedbackService.ts` | 114 | `sendMessage` | Internal backend API |
| `Client/src/services/feedbackService.ts` | 138 | `updateStatus` | Internal backend API |
| `Client/src/services/notificationService.ts` | 80 | `triggerPushNotification` | External service |
| `Client/src/services/offboardingService.ts` | 44 | `buildHeaders` | Internal backend API |
| `Client/src/services/performanceService.ts` | 51 | `getRequest` | External service |
| `Client/src/services/uploadService.ts` | 21 | `uploadFile` | Internal backend API |
| `Client/src/services/uploadService.ts` | 33 | `uploadFile` | External service |
| `Client/src/services/websiteManagementService.ts` | 49 | `getWebsites` | Internal backend API |
| `Client/src/services/websiteManagementService.ts` | 73 | `getWebsites` | Internal backend API |
| `Client/src/services/websiteManagementService.ts` | 105 | `getWebsites` | External service |
| `Client/src/services/websiteManagementService.ts` | 139 | `getWebsites` | External service |
| `Client/src/services/whatsappService.ts` | 58 | `getStatus` | Internal backend API |
| `Client/src/services/whatsappService.ts` | 63 | `getTemplates` | Internal backend API |
| `Client/src/services/whatsappService.ts` | 68 | `getBusinessAccount` | Internal backend API |
| `Client/src/services/whatsappService.ts` | 73 | `getPhoneNumbers` | Internal backend API |
| `Client/src/services/whatsappService.ts` | 78 | `sendMessage` | Internal backend API |
| `Client/src/services/whatsappService.ts` | 86 | `sendTemplateMessage` | Internal backend API |
| `Client/src/services/whatsappService.ts` | 95 | `getWhatsAppData` | Internal backend API |

