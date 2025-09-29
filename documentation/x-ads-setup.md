# X (Twitter) Ads API Setup Guide

## Prerequisites

1. **X Developer Account**
2. **X Ads Account** with active campaigns
3. **X App** with Ads API access

## Step 1: Create X App

1. Go to [X Developer Portal](https://developer.twitter.com/)
2. Click "Create App" or "New Project"
3. Fill in app details:
   - **App Name:** RushClick CRM Integration
   - **App Description:** CRM integration for lead import from X Ads
   - **Website URL:** Your website URL
   - **Callback URL:** `http://localhost:5173/integrations/x-ads/callback`

## Step 2: Configure App Settings

1. **Go to "App Settings"**
2. **Enable OAuth 2.0:**
   - Check "OAuth 2.0" checkbox
   - Set **Callback URL:** `http://localhost:5173/integrations/x-ads/callback`
   - Set **Website URL:** Your website URL

3. **Request Elevated Access:**
   - Go to "App permissions" tab
   - Click "Request Elevated Access"
   - Fill out the application form
   - Wait for approval (can take several days)

## Step 3: Get App Credentials

1. **Go to "Keys and Tokens" tab**
2. **Copy your "API Key"** (this is your `VITE_X_ADS_CLIENT_ID`)
3. **Copy your "API Key Secret"** (this is your `VITE_X_ADS_CLIENT_SECRET`)

## Step 4: Configure Environment Variables

Add to your `.env` file:

```env
# X Ads API Configuration
VITE_X_ADS_CLIENT_ID=your_x_api_key_here
VITE_X_ADS_CLIENT_SECRET=your_x_api_key_secret_here

# Existing Google Ads, Meta Ads, LinkedIn Ads and Supabase config...
VITE_GOOGLE_ADS_CLIENT_ID=your_google_ads_client_id
VITE_GOOGLE_ADS_CLIENT_SECRET=your_google_ads_client_secret
VITE_GOOGLE_ADS_DEVELOPER_TOKEN=your_google_ads_developer_token
VITE_META_ADS_CLIENT_ID=your_facebook_app_id
VITE_META_ADS_CLIENT_SECRET=your_facebook_app_secret
VITE_LINKEDIN_ADS_CLIENT_ID=your_linkedin_client_id
VITE_LINKEDIN_ADS_CLIENT_SECRET=your_linkedin_client_secret
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Step 5: Test the Integration

1. **Start your development server:**
   ```bash
   npm run dev
   ```

2. **Go to `/integrations`**
3. **Click "Connect X Ads"**
4. **Complete OAuth flow**
5. **Test lead syncing**

## Important Notes

### **API Access Requirements:**
- **Elevated Access** is required for Ads API
- **Application review** can take several days
- **Business justification** is required for approval

### **OAuth Scopes:**
- `tweet.read` - Read tweets
- `users.read` - Read user information
- `ads.read` - Read ads data
- `ads.write` - Write ads data

### **Rate Limits:**
- X API has strict rate limits
- Monitor usage in X Developer Portal
- Implement proper error handling

## Troubleshooting

### **Common Issues:**

1. **"Invalid Client" Error:**
   - Check API Key and Secret
   - Verify callback URI matches exactly

2. **"Insufficient Permissions" Error:**
   - Ensure Elevated Access is approved
   - Check OAuth scopes in your request

3. **"No Ad Accounts Found" Error:**
   - User needs access to X Ads Manager
   - Check business account permissions

4. **"API Access Denied" Error:**
   - Elevated Access not approved
   - Submit application for review

### **Debug Mode:**

Enable debug logging by adding to your `.env`:
```env
VITE_DEBUG_X_ADS=true
```

## Production Deployment

1. **Update OAuth Settings:**
   - Change callback URI to production domain
   - Update app settings

2. **Complete API Review:**
   - Ensure Elevated Access is approved
   - Complete any additional verification steps

3. **Update Environment Variables:**
   - Use production API Key and Secret
   - Update callback URIs

## Next Steps

1. **Set up lead generation cards** in X Ads Manager
2. **Configure conversion tracking**
3. **Test with real lead data**
4. **Monitor API usage and performance**
5. **Implement error handling and retry logic**

## API Endpoints Used

- **OAuth:** `https://twitter.com/i/oauth2/authorize`
- **Token Exchange:** `https://api.twitter.com/2/oauth2/token`
- **Ad Accounts:** `https://ads-api.twitter.com/11/accounts`
- **Campaigns:** `https://ads-api.twitter.com/11/accounts/{account_id}/campaigns`
- **Lead Generation Cards:** `https://ads-api.twitter.com/11/accounts/{account_id}/cards/lead_gen`
- **User Profile:** `https://api.twitter.com/2/users/me`

## X-Specific Features

### **Real-time Engagement:**
- Live tweet engagement metrics
- Real-time campaign performance
- Instant lead notifications

### **Lead Generation Cards:**
- Customizable lead forms
- Direct lead capture
- Mobile-optimized experience

### **Campaign Types:**
- Promoted Tweets
- Promoted Accounts
- Promoted Trends
- Video Ads
- Carousel Ads

### **Audience Targeting:**
- Interest-based targeting
- Keyword targeting
- Follower targeting
- Lookalike audiences
- Custom audiences

## X Ads Manager Setup

1. **Create Lead Generation Card:**
   - Go to X Ads Manager
   - Create new campaign
   - Select "Lead generation" objective
   - Design your lead card

2. **Configure Lead Form:**
   - Add form fields (name, email, phone, etc.)
   - Set up thank you message
   - Configure privacy policy

3. **Launch Campaign:**
   - Set targeting parameters
   - Set budget and schedule
   - Launch and monitor performance

## Best Practices

1. **Lead Quality:**
   - Use clear, compelling ad copy
   - Optimize for mobile experience
   - A/B test different lead cards

2. **Campaign Optimization:**
   - Monitor conversion rates
   - Adjust targeting based on performance
   - Use retargeting for better results

3. **Data Management:**
   - Regularly sync lead data
   - Clean up duplicate leads
   - Track lead source attribution
