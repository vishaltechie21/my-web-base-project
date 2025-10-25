# WhatsApp Business Management API Configuration

## Environment Variables Setup

Add these environment variables to your `.env` file or environment configuration:

```env
# WhatsApp Business Management API Configuration
# Permanent System User Access Token (long-lived)
WHATSAPP_ACCESS_TOKEN=EAALpTDvTlugBPsTZCycZC2V6xCHACQOxMEWc4IaspsFYcUtcC3GZA7r5YPK1LUKJg2iEVVhSezJv9Gc9GII0xGqkUG7sU3uqhchQEbwDZAGknoyzzuhgE3fVcCOhMbgTGvZA7GYWanQYcYdmr34gG0UClPkqBN8ArcQTEivvtdDxZAmOiUWcnqNZAHCs1uKnwZDZD

# WhatsApp Business Account (WABA) Configuration
# You'll need to get these from your WhatsApp Business Account
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id_here
WHATSAPP_BUSINESS_ACCOUNT_ID=your_waba_id_here

# Default country code for phone number validation
DEFAULT_COUNTRY_CODE=91

# API Version
WHATSAPP_API_VERSION=v18.0
```

## Environment Variables Explanation

- **WHATSAPP_ACCESS_TOKEN**: Your permanent System User access token (long-lived, doesn't expire frequently)
- **WHATSAPP_PHONE_NUMBER_ID**: Your WhatsApp Business phone number ID (get from WhatsApp Business Manager)
- **WHATSAPP_BUSINESS_ACCOUNT_ID**: Your WhatsApp Business Account (WABA) ID
- **DEFAULT_COUNTRY_CODE**: Default country code for phone number validation (91 for India)
- **WHATSAPP_API_VERSION**: Facebook Graph API version (v18.0 is current)

## How to Get Missing IDs

### 1. Get WhatsApp Business Account ID (WABA ID)
- Go to [Meta Business Suite](https://business.facebook.com)
- Navigate to **Settings** > **Accounts** > **WhatsApp Accounts**
- Copy the Account ID from your WhatsApp Business Account

### 2. Get Phone Number ID
- In the same WhatsApp Accounts section
- Click on your WhatsApp Business Account
- Go to **Phone numbers** tab
- Copy the Phone Number ID

## Security Notes

- Store the access token securely (environment variables, not in code)
- Never expose the token in client-side code
- Consider rotating the token periodically for security
- Monitor token usage and permissions

## API Capabilities

With this permanent token, you can:
- Send WhatsApp messages
- Manage message templates
- Access WhatsApp Business Account information
- Manage phone numbers
- Handle webhooks
- Make automated API calls without user interaction
