# Ad Accounts Integration Documentation

## Overview

This document describes the database schema and integration approach for connecting multiple ad platforms (Google Ads, Meta Ads, LinkedIn Ads, etc.) to the RushClick CRM system for lead import functionality.

## Database Schema

### 1. `ad_accounts` Table

Stores linked ad platform accounts for each user.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | Primary key |
| `user_id` | uuid | References `users.id` |
| `platform` | text | Ad platform identifier ('google_ads', 'meta_ads', 'linkedin_ads', etc.) |
| `account_id` | text | Platform-specific account ID |
| `account_name` | text | Display name of the ad account |
| `platform_data` | jsonb | Platform-specific data (currency, timezone, etc.) |
| `refresh_token` | text | OAuth2 refresh token for API access |
| `access_token` | text | OAuth2 access token (temporary) |
| `token_expires_at` | timestamptz | When the access token expires |
| `is_active` | boolean | Whether the account is active |
| `last_sync_at` | timestamptz | Last successful sync timestamp |
| `created_at` | timestamptz | Record creation time |
| `updated_at` | timestamptz | Record last update time |

**Constraints:**
- Unique constraint on `(user_id, platform, account_id)`
- Platform must be one of: 'google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads', 'snapchat_ads'

### 2. `ad_sync_logs` Table

Tracks sync operations and provides audit trail for ad platform integrations.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | Primary key |
| `ad_account_id` | uuid | References `ad_accounts.id` |
| `platform` | text | Ad platform identifier |
| `sync_type` | text | Type of sync ('leads', 'campaigns', 'both') |
| `status` | text | Sync status ('success', 'error', 'partial') |
| `records_processed` | integer | Number of records processed |
| `records_imported` | integer | Number of records imported |
| `records_updated` | integer | Number of records updated |
| `error_message` | text | Error message if sync failed |
| `sync_started_at` | timestamptz | When sync started |
| `sync_completed_at` | timestamptz | When sync completed |
| `created_at` | timestamptz | Record creation time |

**Constraints:**
- Platform must be one of the supported platforms
- Sync type must be 'leads', 'campaigns', or 'both'
- Status must be 'success', 'error', or 'partial'

### 3. Enhanced `leads` Table

Added ad platform specific fields to the existing leads table.

| New Column | Type | Description |
|------------|------|-------------|
| `ad_platform` | text | Source ad platform ('google_ads', 'meta_ads', etc.) |
| `ad_campaign_id` | text | Campaign ID from the ad platform |
| `ad_lead_id` | text | Lead ID from the ad platform |
| `ad_keyword` | text | Keyword that triggered the ad |
| `ad_network` | text | Ad network (GOOGLE_SEARCH, FACEBOOK_FEED, etc.) |
| `ad_device` | text | Device type (MOBILE, DESKTOP, TABLET) |
| `ad_click_id` | text | Platform click ID (GCLID, FBID, etc.) |

**Constraints:**
- `ad_platform` must be one of the supported platforms or NULL

## Supported Platforms

The system is designed to support multiple ad platforms:

1. **Google Ads** - `google_ads`
2. **Meta Ads (Facebook/Instagram)** - `meta_ads`
3. **LinkedIn Ads** - `linkedin_ads`
4. **Twitter Ads** - `twitter_ads`
5. **TikTok Ads** - `tiktok_ads`
6. **Pinterest Ads** - `pinterest_ads`
7. **Snapchat Ads** - `snapchat_ads`

## Data Flow

### 1. Account Linking Process

```
User clicks "Connect [Platform] Account"
    ↓
OAuth2 authentication flow
    ↓
Platform returns access_token and refresh_token
    ↓
Store in ad_accounts table
    ↓
Account linked successfully
```

### 2. Lead Import Process

```
User clicks "Import Leads from [Platform]"
    ↓
Retrieve stored tokens from ad_accounts table
    ↓
Make API call to platform
    ↓
Fetch lead data
    ↓
Map platform data to CRM lead fields
    ↓
Insert into leads table with ad_platform = '[platform]'
    ↓
Log sync operation in ad_sync_logs table
```

### 3. Data Mapping

**Google Ads Example:**
```json
{
  "lead_source": "Google Ads",
  "ad_platform": "google_ads",
  "ad_campaign_id": "1234567890",
  "ad_lead_id": "ga_lead_123",
  "ad_keyword": "crm software",
  "ad_network": "GOOGLE_SEARCH",
  "ad_device": "MOBILE",
  "ad_click_id": "Cj0KCQiA...",
  "first_name": "John",
  "last_name": "Doe",
  "email": "john@example.com",
  "company": "ABC Corp"
}
```

**Meta Ads Example:**
```json
{
  "lead_source": "Meta Ads",
  "ad_platform": "meta_ads",
  "ad_campaign_id": "act_123456789",
  "ad_lead_id": "fb_lead_456",
  "ad_keyword": "business software",
  "ad_network": "FACEBOOK_FEED",
  "ad_device": "DESKTOP",
  "ad_click_id": "fb.1.123456789...",
  "first_name": "Jane",
  "last_name": "Smith",
  "email": "jane@example.com",
  "company": "XYZ Inc"
}
```

## Platform-Specific Data Storage

The `platform_data` JSONB column stores platform-specific information:

### Google Ads
```json
{
  "customer_id": "123-456-7890",
  "currency": "USD",
  "timezone": "America/New_York",
  "manager_account": false
}
```

### Meta Ads
```json
{
  "business_id": "123456789",
  "currency": "USD",
  "timezone": "America/New_York",
  "account_type": "BUSINESS"
}
```

### LinkedIn Ads
```json
{
  "account_id": "123456789",
  "currency": "USD",
  "timezone": "America/New_York",
  "account_type": "BUSINESS"
}
```

## Indexes

The following indexes are created for optimal performance:

- `idx_ad_accounts_user_id` - Fast lookup by user
- `idx_ad_accounts_platform` - Fast lookup by platform
- `idx_ad_accounts_account_id` - Fast lookup by account ID
- `idx_ad_accounts_is_active` - Fast lookup of active accounts
- `idx_ad_sync_logs_account_id` - Fast lookup by account
- `idx_ad_sync_logs_platform` - Fast lookup by platform
- `idx_ad_sync_logs_created_at` - Fast lookup by sync date
- `idx_leads_ad_platform` - Fast lookup of leads by platform
- `idx_leads_ad_campaign_id` - Fast lookup by campaign
- `idx_leads_ad_lead_id` - Fast lookup by lead ID

## Security Considerations

1. **Token Storage**: OAuth2 tokens are stored securely in the database
2. **Token Refresh**: Access tokens are automatically refreshed using refresh tokens
3. **Access Control**: Only the account owner can access their linked ad accounts
4. **Data Privacy**: Platform-specific data is stored in encrypted JSONB format

## Future Extensibility

This schema is designed to be easily extensible:

1. **New Platforms**: Add new platform to the CHECK constraints
2. **New Fields**: Add new columns to the leads table as needed
3. **New Data Types**: Store additional platform data in the JSONB column
4. **New Sync Types**: Add new sync types to the sync_logs table

## Migration Notes

- The migration adds new tables and columns without affecting existing data
- Existing leads remain unchanged
- New ad platform fields are nullable to maintain backward compatibility
- All constraints are added to ensure data integrity

## Usage Examples

### Query all Google Ads accounts for a user
```sql
SELECT * FROM ad_accounts 
WHERE user_id = 'user-uuid' AND platform = 'google_ads';
```

### Query leads from Google Ads campaigns
```sql
SELECT * FROM leads 
WHERE ad_platform = 'google_ads' 
AND ad_campaign_id = '1234567890';
```

### Query sync logs for debugging
```sql
SELECT * FROM ad_sync_logs 
WHERE ad_account_id = 'account-uuid' 
ORDER BY created_at DESC;
```

### Query platform-specific data
```sql
SELECT account_name, platform_data->>'currency' as currency
FROM ad_accounts 
WHERE platform = 'google_ads';
```
