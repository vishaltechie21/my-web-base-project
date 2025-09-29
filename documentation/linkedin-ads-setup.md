# LinkedIn Ads API Setup Guide

## Prerequisites

1. **LinkedIn Developer Account**
2. **LinkedIn Business Account** with ads access
3. **LinkedIn App** with Marketing Developer Platform access

## Step 1: Create LinkedIn App

1. Go to [LinkedIn Developers](https://developer.linkedin.com/)
2. Click "My Apps" → "Create App"
3. Fill in app details:
   - **App Name:** RushClick CRM Integration
   - **LinkedIn Page:** Select your business page
   - **Privacy Policy URL:** Your privacy policy URL
   - **App Logo:** Upload your app logo

## Step 2: Configure App Settings

1. **Go to "Auth" tab**
2. **Add Redirect URLs:**
   - `http://localhost:5173/integrations/linkedin-ads/callback`
3. **Select Products:**
   - **Marketing Developer Platform** (required for ads API)
   - **Sign In with LinkedIn** (for OAuth)

## Step 3: Request API Access

1. **Go to "Products" tab**
2. **Find "Marketing Developer Platform"**
3. **Click "Request Access"**
4. **Fill out the application form:**
   - Describe your use case (CRM lead import)
   - Provide business justification
   - Submit for review

## Step 4: Get App Credentials

1. **Go to "Auth" tab**
2. **Copy your "Client ID"** (this is your `VITE_LINKEDIN_ADS_CLIENT_ID`)
3. **Copy your "Client Secret"** (this is your `VITE_LINKEDIN_ADS_CLIENT_SECRET`)

## Step 5: Configure Environment Variables

Add to your `.env` file:

```env
# LinkedIn Ads API Configuration
VITE_LINKEDIN_ADS_CLIENT_ID=your_linkedin_client_id_here
VITE_LINKEDIN_ADS_CLIENT_SECRET=your_linkedin_client_secret_here

# Existing Google Ads, Meta Ads and Supabase config...
VITE_GOOGLE_ADS_CLIENT_ID=your_google_ads_client_id
VITE_GOOGLE_ADS_CLIENT_SECRET=your_google_ads_client_secret
VITE_GOOGLE_ADS_DEVELOPER_TOKEN=your_google_ads_developer_token
VITE_META_ADS_CLIENT_ID=your_facebook_app_id
VITE_META_ADS_CLIENT_SECRET=your_facebook_app_secret
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Step 6: Test the Integration

1. **Start your development server:**
   ```bash
   npm run dev
   ```

2. **Go to `/integrations`**
3. **Click "Connect LinkedIn Ads"**
4. **Complete OAuth flow**
5. **Test lead syncing**

## Important Notes

### **API Access Requirements:**
- **Marketing Developer Platform** access is required
- **Application review** can take several days
- **Business justification** is required for approval

### **OAuth Scopes:**
- `r_ads` - Read ads data
- `r_ads_reporting` - Access reporting data
- `r_organization_social` - Access organization data

### **Rate Limits:**
- LinkedIn API has strict rate limits
- Monitor usage in LinkedIn Developer Console
- Implement proper error handling

## Troubleshooting

### **Common Issues:**

1. **"Invalid Client" Error:**
   - Check Client ID and Secret
   - Verify redirect URI matches exactly

2. **"Insufficient Permissions" Error:**
   - Ensure Marketing Developer Platform access is approved
   - Check OAuth scopes in your request

3. **"No Ad Accounts Found" Error:**
   - User needs access to LinkedIn Campaign Manager
   - Check business account permissions

4. **"API Access Denied" Error:**
   - Marketing Developer Platform access not approved
   - Submit application for review

### **Debug Mode:**

Enable debug logging by adding to your `.env`:
```env
VITE_DEBUG_LINKEDIN_ADS=true
```

## Production Deployment

1. **Update OAuth Settings:**
   - Change redirect URI to production domain
   - Update app settings

2. **Complete API Review:**
   - Ensure Marketing Developer Platform access is approved
   - Complete any additional verification steps

3. **Update Environment Variables:**
   - Use production Client ID and Secret
   - Update redirect URIs

## Next Steps

1. **Set up lead forms** in LinkedIn Campaign Manager
2. **Configure conversion tracking**
3. **Test with real lead data**
4. **Monitor API usage and performance**
5. **Implement error handling and retry logic**

## API Endpoints Used

- **OAuth:** `https://www.linkedin.com/oauth/v2/authorization`
- **Token Exchange:** `https://www.linkedin.com/oauth/v2/accessToken`
- **Ad Accounts:** `https://api.linkedin.com/v2/adAccountsV2`
- **Campaigns:** `https://api.linkedin.com/v2/adCampaignsV2`
- **Lead Forms:** `https://api.linkedin.com/v2/leadGenForms`

## LinkedIn-Specific Features

### **Professional Audience Targeting:**
- Job titles and seniority levels
- Company size and industry
- Skills and education
- Professional interests

### **B2B Lead Generation:**
- High-quality professional leads
- Company information
- Job title and seniority data
- Professional contact information

### **Campaign Types:**
- Sponsored Content
- Sponsored Messaging
- Dynamic Ads
- Text Ads


