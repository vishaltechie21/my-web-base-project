# Meta Ads API Setup Guide

## Prerequisites

1. **Facebook Developer Account**
2. **Meta Business Account** with ads access
3. **Facebook App** with Marketing API access

## Step 1: Create Facebook App

1. Go to [Facebook Developers](https://developers.facebook.com/)
2. Click "My Apps" > "Create App"
3. Choose "Business" as the app type
4. Fill in app details:
   - **App Name:** RushClick CRM Integration
   - **App Contact Email:** your email
   - **Business Account:** Select your business account

## Step 2: Configure App Settings

1. **Add Products:**
   - Go to "App Settings" > "Basic"
   - Add "Marketing API" product
   - Add "Lead Ads" product

2. **Set App Domains:**
   - **App Domains:** `localhost` (for development)
   - **Privacy Policy URL:** Your privacy policy URL
   - **Terms of Service URL:** Your terms URL

## Step 3: Configure OAuth Settings

1. **Go to "App Settings" > "Basic"**
2. **Add Platform:**
   - Click "Add Platform" > "Website"
   - **Site URL:** `http://localhost:5173` (for development)
   - **Valid OAuth Redirect URIs:** `http://localhost:5173/integrations/meta-ads/callback`

## Step 4: Get App Credentials

1. **App ID:** Copy from "App Settings" > "Basic"
2. **App Secret:** Copy from "App Settings" > "Basic" (click "Show")

## Step 5: Request Permissions

1. **Go to "App Review" > "Permissions and Features"**
2. **Request these permissions:**
   - `ads_management` - Manage ads
   - `ads_read` - Read ads data
   - `leads_retrieval` - Access lead data
   - `business_management` - Manage business accounts

## Step 6: Configure Environment Variables

Add to your `.env` file:

```env
# Meta Ads API Configuration
VITE_META_ADS_CLIENT_ID=your_facebook_app_id_here
VITE_META_ADS_CLIENT_SECRET=your_facebook_app_secret_here

# Existing Google Ads and Supabase config...
VITE_GOOGLE_ADS_CLIENT_ID=your_google_ads_client_id
VITE_GOOGLE_ADS_CLIENT_SECRET=your_google_ads_client_secret
VITE_GOOGLE_ADS_DEVELOPER_TOKEN=your_google_ads_developer_token
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Step 7: Test the Integration

1. **Start your development server:**
   ```bash
   npm run dev
   ```

2. **Go to `/integrations`**
3. **Click "Connect Meta Ads"**
4. **Complete OAuth flow**
5. **Test lead syncing**

## Important Notes

### **App Review Process:**
- **Development Mode:** Works with app developers and test users only
- **Live Mode:** Requires Facebook's app review process
- **For production:** Submit your app for review to get live access

### **Lead Forms Setup:**
- Create lead forms in Meta Ads Manager
- Set up conversion tracking
- Configure lead form fields
- Test form submissions

### **Rate Limits:**
- Meta API has rate limits
- Monitor usage in Facebook Developer Console
- Implement proper error handling

## Troubleshooting

### **Common Issues:**

1. **"App Not Setup" Error:**
   - Check App Domains configuration
   - Verify OAuth redirect URI

2. **"Invalid OAuth Access Token" Error:**
   - Check App ID and Secret
   - Verify token exchange process

3. **"Insufficient Permissions" Error:**
   - Request required permissions
   - Complete app review process

4. **"No Ad Accounts Found" Error:**
   - User needs access to ad accounts
   - Check business account permissions

### **Debug Mode:**

Enable debug logging by adding to your `.env`:
```env
VITE_DEBUG_META_ADS=true
```

## Production Deployment

1. **Update OAuth Settings:**
   - Change redirect URI to production domain
   - Update App Domains

2. **Submit for App Review:**
   - Go to "App Review" > "Permissions and Features"
   - Submit required permissions for review
   - Wait for approval (can take several days)

3. **Update Environment Variables:**
   - Use production App ID and Secret
   - Update redirect URIs

## Next Steps

1. **Set up lead forms** in Meta Ads Manager
2. **Configure conversion tracking**
3. **Test with real lead data**
4. **Monitor API usage and performance**
5. **Implement error handling and retry logic**

## API Endpoints Used

- **OAuth:** `https://www.facebook.com/v18.0/dialog/oauth`
- **Token Exchange:** `https://graph.facebook.com/v18.0/oauth/access_token`
- **Ad Accounts:** `https://graph.facebook.com/v18.0/me/adaccounts`
- **Campaigns:** `https://graph.facebook.com/v18.0/{account-id}/campaigns`
- **Lead Forms:** `https://graph.facebook.com/v18.0/{account-id}/leadgen_forms`
