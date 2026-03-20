# Google Ads Management System - Deployment Guide

## Overview
Your complete Google Ads management system is now ready! This system pulls **real production data** from your connected Google Ads account and displays it in the CRM.

## What Was Built

### Backend (Server)
1. **Database Migration**: `supabase/migrations/090_google_ads_management_schema.sql`
   - 6 new tables: campaigns, ad_groups, keywords, ads, conversions, sync_history
   - Comprehensive indexes for performance

2. **Extended Services**: `Server/src/services/googleAdsService.ts`
   - `getCampaignsWithMetrics()` - Fetch campaigns with performance data
   - `getAdGroups()` - Fetch ad groups
   - `getKeywordsWithMetrics()` - Fetch keywords with quality scores
   - `getAds()` - Fetch ad creatives
   - `getConversionActionsWithMetrics()` - Fetch conversion tracking
   - `getSearchTerms()` - Fetch search terms report

3. **New Controller**: `Server/src/controllers/googleAdsManagementController.ts`
   - Sync operations (syncAllData, syncCampaigns, etc.)
   - Data retrieval from cache (getCampaigns, getKeywords, etc.)
   - Helper methods to save data to Supabase

4. **New Routes**: `Server/src/routes/googleAdsManagement.ts`
   - `/api/google-ads-management/sync/all` - Trigger full sync
   - `/api/google-ads-management/campaigns/:adAccountId` - Get campaigns
   - `/api/google-ads-management/keywords/:adAccountId` - Get keywords
   - `/api/google-ads-management/reports/search-terms` - Get search terms

5. **Hourly Auto-Sync Job**: `Server/src/jobs/googleAdsSyncJob.ts`
   - Runs every hour at the top of the hour
   - Automatically refreshes access tokens
   - Syncs campaigns, ad groups, keywords for all active accounts
   - Logs sync history and errors

### Frontend (React)
1. **10 Google Ads Pages** (all in `client/src/pages/google-ads/`):
   - `Dashboard.tsx` - Account overview with key metrics, top campaigns
   - `Campaigns.tsx` - Full campaign list with filters, search, performance metrics
   - `AdGroups.tsx` - Ad group list with bid management
   - `Keywords.tsx` - Keyword list with quality scores
   - `Ads.tsx` - Ad list with ad copy preview
   - `Conversions.tsx` - Conversion action tracking
   - `Reports.tsx` - Performance reports (placeholder)
   - `SearchTerms.tsx` - Search term report (placeholder)
   - `Audiences.tsx` - Audience management (placeholder)
   - `BiddingStrategies.tsx` - Bidding strategy overview (placeholder)

2. **Services & Hooks**:
   - `src/services/GoogleAdsManagementService.ts` - Frontend API client
   - `src/hooks/useGoogleAdsData.ts` - Custom React hooks for data fetching

3. **Shared Components** (`src/components/google-ads/`):
   - `GoogleAdsStatusBadge.tsx` - Color-coded status badges
   - `GoogleAdsMetricCard.tsx` - Metric display cards
   - `GoogleAdsCampaignTypeIcon.tsx` - Icons for campaign types
   - `GoogleAdsSyncIndicator.tsx` - Shows last sync time + refresh button
   - `GoogleAdsDateRangePicker.tsx` - Date range selector
   - `GoogleAdsEmptyState.tsx` - Empty state component

4. **Navigation**:
   - Added Google Ads submenu to sidebar under Integrations
   - Added all 10 routes to App.tsx with proper role guards
   - Only visible to Organization role users with integrations feature

## Deployment Steps

### 1. Run Database Migration

**For Development**:
```bash
npm run db:push:dev
```

**For Production**:
```bash
npm run db:push:prod
```

This will create:
- `google_ads_campaigns` table
- `google_ads_ad_groups` table
- `google_ads_keywords` table
- `google_ads_ads` table
- `google_ads_conversions` table
- `google_ads_sync_history` table
- All necessary indexes

### 2. Verify Environment Variables

Ensure these are set in your production environment:
```bash
GOOGLE_ADS_DEVELOPER_TOKEN=your_developer_token
GOOGLE_ADS_CLIENT_ID=your_client_id
GOOGLE_ADS_CLIENT_SECRET=your_client_secret
```

### 3. Deploy Backend

The backend is already configured with:
- New routes registered in `server.ts`
- Hourly sync job that auto-starts when server boots
- Token refresh logic for OAuth2

**Restart backend** to enable the new routes and cron job:
```bash
# If using PM2
pm2 restart <your-server-process-name>

# If using Docker Compose (service name: webhook)
docker-compose restart webhook

# If running directly
npm run dev
```

### 4. Deploy Frontend

Build and deploy the frontend:
```bash
npm run build
```

Then deploy the `dist` folder to your hosting provider.

### 5. Initial Data Sync

After deployment, visit the Google Ads Dashboard in the CRM:
1. Navigate to **Integrations > Google Ads > Dashboard**
2. Click the **"Refresh Data"** button
3. Wait for the initial sync to complete (may take 1-2 minutes)
4. You should see all your real campaigns, keywords, and metrics!

## How to Verify Data Accuracy

### Step 1: Compare Dashboard Metrics
1. Open Google Ads Portal: https://ads.google.com
2. Open CRM Google Ads Dashboard: `/google-ads/dashboard`
3. Compare:
   - Total Impressions
   - Total Clicks
   - Total Cost
   - Total Conversions
   - Average CTR
   - Average CPC

### Step 2: Compare Campaign List
1. Google Ads Portal: Go to Campaigns page
2. CRM: Go to `/google-ads/campaigns`
3. Verify:
   - Campaign names match
   - Status (Enabled/Paused) matches
   - Budget amounts match
   - Performance metrics are close (may have slight delays)

### Step 3: Compare Keywords
1. Google Ads Portal: Go to Keywords page
2. CRM: Go to `/google-ads/keywords`
3. Verify:
   - Keyword text matches
   - Match types (Exact, Phrase, Broad) match
   - Quality scores match
   - Click data is accurate

## Features Available with Basic Access

### Read Operations (Fully Supported)
✅ View all campaigns, ad groups, keywords, ads
✅ View performance metrics (impressions, clicks, cost, conversions)
✅ View conversion actions
✅ View search terms report
✅ View quality scores
✅ View budget information
✅ View bidding strategies

### Write Operations (May Require Standard Access)
⚠️ Campaign creation (check API permissions)
⚠️ Keyword addition (check API permissions)
⚠️ Budget updates (check API permissions)
⚠️ Status changes (pause/enable) (check API permissions)

**Note**: With Basic Access, you can view all data. Some management operations may require upgrading to Standard Access. Test these features and upgrade if needed.

## Hourly Auto-Sync

The system automatically syncs data every hour:
- Runs at the top of each hour (e.g., 1:00 PM, 2:00 PM, etc.)
- Refreshes campaigns, ad groups, keywords
- Updates performance metrics
- Logs sync history in `google_ads_sync_history` table

**Manual Sync**: Click "Refresh Data" button on any page

## Data Flow

```
Your Google Ads Account (Production)
    ↓ OAuth2 Authentication
Google Ads API v21
    ↓ GAQL Queries (hourly + manual)
Backend Service (Express.js)
    ↓ Saves to Cache
Supabase Database Tables
    ↓ Fast Retrieval
Frontend UI (React Pages)
```

## Troubleshooting

### Issue: "No campaigns found" after sync
**Solution**: 
1. Check that your Google Ads account has active campaigns
2. Verify date range (default: last 30 days)
3. Check backend logs for API errors
4. Verify developer token is approved for production accounts

### Issue: Token expired errors
**Solution**: The system auto-refreshes tokens. If you see persistent errors:
1. Disconnect and reconnect your Google Ads account
2. Check that refresh_token is stored in `ad_accounts` table

### Issue: Sync job not running
**Solution**:
1. Check backend logs for "Google Ads hourly sync job initialized"
2. Verify `node-cron` package is installed
3. Check that server.ts imports and calls `initializeGoogleAdsSyncJob()`

### Issue: Data doesn't match Google Ads portal
**Solution**:
1. Check date ranges - CRM shows last 30 days by default
2. Google Ads may have real-time data; CRM shows cached data (max 1 hour old)
3. Trigger manual sync to get latest data
4. Some metrics may differ due to conversion windows and attribution

## API Usage Monitoring

With Basic Access, you have **15,000 operations per day**. Monitor usage:
- Initial sync: ~50-100 operations (depending on account size)
- Hourly sync: ~30-50 operations per account
- Manual sync: ~30-50 operations
- Page loads: 0 operations (data from cache)

**Estimated daily usage** with 1 account and hourly sync:
- 24 hourly syncs × 40 operations = 960 operations/day
- Well under the 15,000 limit!

## Next Steps

### Immediate
1. ✅ Run database migration
2. ✅ Deploy backend and frontend
3. ✅ Visit `/google-ads/dashboard`
4. ✅ Click "Refresh Data" to trigger initial sync
5. ✅ Compare data with Google Ads portal

### Future Enhancements
- Add campaign creation wizard (if API permits)
- Add budget alert notifications
- Add performance trend charts
- Link Google Ads conversions to CRM leads
- Add automated rules (pause low-performing keywords)
- Add bulk keyword import from CSV

## Support

If you encounter any issues:
1. Check backend logs for detailed error messages
2. Check `google_ads_sync_history` table for sync failures
3. Verify Google Ads API permissions at https://ads.google.com/aw/apicenter
4. Test API access manually using the `/api/google-ads/debug/google-ads-config` endpoint

---

**You're all set!** Navigate to `/google-ads/dashboard` and start managing your Google Ads campaigns from within your CRM.
