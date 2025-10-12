# Facebook Lead Ads Integration - Environment Variables

Add these environment variables to your `.env` file or environment configuration:

```env
# Facebook Lead Ads Configuration
FACEBOOK_VERIFY_TOKEN=test_webhook_token_123
FACEBOOK_APP_SECRET=a063aebddeed769471415e07859e0702
FACEBOOK_PAGE_ACCESS_TOKEN=EAALpTDvTlugBPm1HZAzt9ii0hBg3lmQ13AZBbQDe9xkYYl0xHggjAei8CZCVFKc3OOecPmk2NWkaUMKqfvmhdrj2gU2ZCKgwvdRJbDSZA8ZAmQnB4CvMKbgJwOooi9ssvTKPRvhMJJkmEeJjk7wdZC45dTMZBSDTS183aPqPocxCRoVWZBQMOCmXTHkjuaAhTNUyDxKq8m4f2
FACEBOOK_PAGE_ID=849032321617972
FACEBOOK_BUSINESS_MANAGER_ID=3742628306040446
FACEBOOK_LEADGEN_FORM_ID=2930627593993454

# Facebook Leads Test Organization ID
# Update this with your actual organization ID from the users table
FACEBOOK_LEADS_TEST_ORG_ID=6f4cf041-de38-4d78-b022-d5521910556c
```

## Environment Variables Explanation

- **FACEBOOK_VERIFY_TOKEN**: Token used for webhook verification (set this in Facebook Developer Console)
- **FACEBOOK_APP_SECRET**: Your Facebook App Secret from Developer Console
- **FACEBOOK_PAGE_ACCESS_TOKEN**: Page Access Token with leadgen permissions
- **FACEBOOK_PAGE_ID**: Your Facebook Page ID
- **FACEBOOK_BUSINESS_MANAGER_ID**: Your Business Manager ID
- **FACEBOOK_LEADGEN_FORM_ID**: The specific Leadgen Form ID you want to sync
- **FACEBOOK_LEADS_TEST_ORG_ID**: Organization ID where Facebook leads will be assigned

## Setup Instructions

1. **Create Facebook Leads Test Organization** (if not exists):
   - Go to your CRM admin panel
   - Create a new organization named "Facebook Leads Test"
   - Copy the organization ID and update `FACEBOOK_LEADS_TEST_ORG_ID`

2. **Configure Facebook Webhook**:
   - Set webhook URL to: `https://your-domain.com/webhook/facebook-leadgen`
   - Use the verify token from `FACEBOOK_VERIFY_TOKEN`

3. **Test the Integration**:
   - Create a test lead in Facebook Lead Ads
   - Check your CRM to see if the lead appears in the Facebook Leads Test organization

4. **Add these variables to your environment configuration**
5. **Update the values with your actual Facebook App credentials**
6. **Restart your custom backend server**
