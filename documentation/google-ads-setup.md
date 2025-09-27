# Google Ads API Setup Guide

## Prerequisites

1. **Google Cloud Console Account**
2. **Google Ads Account** with API access
3. **Google Ads Developer Token** (requires approval from Google)

## Step 1: Create Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable the Google Ads API:
   - Go to "APIs & Services" > "Library"
   - Search for "Google Ads API"
   - Click "Enable"

## Step 2: Create OAuth2 Credentials

1. Go to "APIs & Services" > "Credentials"
2. Click "Create Credentials" > "OAuth client ID"
3. Choose "Web application"
4. Add authorized redirect URIs:
   - `http://localhost:5173/integrations/google-ads/callback` (development)
   - `https://yourdomain.com/integrations/google-ads/callback` (production)
5. Save the Client ID and Client Secret

## Step 3: Get Google Ads Developer Token

1. Go to [Google Ads API Center](https://ads.google.com/aw/apicenter)
2. Apply for a developer token
3. Wait for approval (can take several days)
4. Once approved, copy the developer token

## Step 4: Configure Environment Variables

Create a `.env` file in your project root with:

```env
# Google Ads API Configuration
VITE_GOOGLE_ADS_CLIENT_ID=your_client_id_here
VITE_GOOGLE_ADS_CLIENT_SECRET=your_client_secret_here
VITE_GOOGLE_ADS_DEVELOPER_TOKEN=your_developer_token_here

# Supabase Configuration (if not already set)
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Step 5: Test the Integration

1. Start your development server: `npm run dev`
2. Go to `/integrations`
3. Click "Connect Google Ads"
4. Complete OAuth2 flow
5. Test lead syncing

## Important Notes

### API Quotas
- Google Ads API has daily quotas
- Monitor usage in Google Cloud Console
- Consider implementing rate limiting

### Security
- Never commit `.env` file to version control
- Use environment variables in production
- Rotate credentials regularly

### Lead Form Setup
- This integration currently uses mock lead data
- To get real leads, you need to:
  1. Set up conversion tracking in Google Ads
  2. Create lead forms in Google Ads
  3. Update the `getLeads()` method to query real conversion data

### Production Deployment
- Update redirect URIs in Google Cloud Console
- Use production environment variables
- Test thoroughly before going live

## Troubleshooting

### Common Issues

1. **"OAuth error: access_denied"**
   - User denied permission
   - Check OAuth consent screen configuration

2. **"No Google Ads accounts found"**
   - User doesn't have access to any Google Ads accounts
   - Check account permissions

3. **"Failed to exchange code for tokens"**
   - Invalid client credentials
   - Check Client ID and Secret

4. **"Failed to refresh access token"**
   - Invalid refresh token
   - User needs to re-authenticate

### Debug Mode

Enable debug logging by adding to your `.env`:
```env
VITE_DEBUG_GOOGLE_ADS=true
```

## Next Steps

1. **Real Lead Data**: Implement actual conversion tracking
2. **Campaign Management**: Add campaign performance metrics
3. **Automated Sync**: Set up scheduled lead imports
4. **Error Handling**: Improve error messages and recovery
5. **Analytics**: Add integration usage analytics
