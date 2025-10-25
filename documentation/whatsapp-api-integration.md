# WhatsApp Business Management API Integration

## Overview

This integration provides access to WhatsApp Business Management API using a permanent System User access token. The implementation includes both messaging capabilities and business management features.

## Environment Variables Required

Add these to your `.env` file:

```env
# WhatsApp Business Management API Configuration
WHATSAPP_ACCESS_TOKEN=EAALpTDvTlugBPsTZCycZC2V6xCHACQOxMEWc4IaspsFYcUtcC3GZA7r5YPK1LUKJg2iEVVhSezJv9Gc9GII0xGqkUG7sU3uqhchQEbwDZAGknoyzzuhgE3fVcCOhMbgTGvZA7GYWanQYcYdmr34gG0UClPkqBN8ArcQTEivvtdDxZAmOiUWcnqNZAHCs1uKnwZDZD
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id_here
WHATSAPP_BUSINESS_ACCOUNT_ID=your_waba_id_here
DEFAULT_COUNTRY_CODE=91
WHATSAPP_API_VERSION=v18.0
```

## API Endpoints

### 1. Send Text Message
**POST** `/api/whatsapp/send`

Send a simple text message via WhatsApp.

**Request Body:**
```json
{
  "phoneNumber": "919876543210",
  "message": "Hello! This is a test message."
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "messageId": "wamid.xxx",
    "recipientId": "919876543210",
    "phoneNumber": "919876543210",
    "countryCode": "91"
  }
}
```

### 2. Send Template Message
**POST** `/api/whatsapp/send-template`

Send a WhatsApp template message with parameters.

**Request Body:**
```json
{
  "phoneNumber": "919876543210",
  "templateName": "hello_world",
  "templateParams": ["John", "RushClick"]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "messageId": "wamid.xxx",
    "recipientId": "919876543210",
    "phoneNumber": "919876543210",
    "templateName": "hello_world",
    "templateParams": ["John", "RushClick"]
  }
}
```

### 3. Get Service Status
**GET** `/api/whatsapp/status`

Check WhatsApp service configuration status.

**Response:**
```json
{
  "success": true,
  "data": {
    "configured": true,
    "businessApiConfigured": true,
    "serviceMode": "real",
    "message": "WhatsApp service is ready with real API"
  }
}
```

### 4. Get Business Account Info
**GET** `/api/whatsapp/business-account`

Get information about your WhatsApp Business Account.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "123456789012345",
    "name": "Your Business Name",
    "timezone_id": "1",
    "message_template_namespace": "05155c78_261e_4b2f_82b3_d7958d4cf75f"
  }
}
```

### 5. Get Message Templates
**GET** `/api/whatsapp/templates`

Get all approved message templates for your WhatsApp Business Account.

**Response:**
```json
{
  "success": true,
  "data": {
    "data": [
      {
        "name": "hello_world",
        "components": [
          {
            "type": "HEADER",
            "format": "TEXT",
            "text": "Hello World"
          },
          {
            "type": "BODY",
            "text": "Welcome {{1}}! This is from {{2}}."
          }
        ],
        "language": "en_US",
        "status": "APPROVED",
        "category": "ACCOUNT_UPDATE",
        "id": "307191531401674"
      }
    ]
  }
}
```

### 6. Get Phone Numbers
**GET** `/api/whatsapp/phone-numbers`

Get all phone numbers associated with your WhatsApp Business Account.

**Response:**
```json
{
  "success": true,
  "data": {
    "data": [
      {
        "id": "123456789012345",
        "display_phone_number": "+91 98765 43210",
        "verified_name": "Your Business Name",
        "quality_rating": "GREEN",
        "status": "CONNECTED"
      }
    ]
  }
}
```

## How to Get Missing IDs

### WhatsApp Business Account ID (WABA ID)
1. Go to [Meta Business Suite](https://business.facebook.com)
2. Navigate to **Settings** > **Accounts** > **WhatsApp Accounts**
3. Copy the Account ID from your WhatsApp Business Account

### Phone Number ID
1. In the same WhatsApp Accounts section
2. Click on your WhatsApp Business Account
3. Go to **Phone numbers** tab
4. Copy the Phone Number ID

## Features Implemented

### ✅ Messaging
- Send text messages
- Send template messages with parameters
- Phone number validation
- Error handling and logging

### ✅ Business Management
- Get Business Account information
- List message templates
- List phone numbers
- Service status checking

### ✅ Security
- Permanent token support (long-lived)
- Environment variable configuration
- Proper error handling
- Request validation

## Usage Examples

### Send a Text Message
```bash
curl -X POST http://localhost:3000/api/whatsapp/send \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "919876543210",
    "message": "Hello from RushClick CRM!"
  }'
```

### Send a Template Message
```bash
curl -X POST http://localhost:3000/api/whatsapp/send-template \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "919876543210",
    "templateName": "hello_world",
    "templateParams": ["John", "RushClick"]
  }'
```

### Get Business Account Info
```bash
curl -X GET http://localhost:3000/api/whatsapp/business-account
```

## Error Handling

All endpoints return consistent error responses:

```json
{
  "success": false,
  "error": "Error message description"
}
```

Common error scenarios:
- Missing environment variables
- Invalid phone numbers
- Template not found
- API rate limits
- Network timeouts

## Rate Limits

- **Messaging API**: 1000 messages per day per phone number
- **Business Management API**: 200 calls per hour per WABA (5000 for active WABAs)

## Security Notes

- Store the access token securely in environment variables
- Never expose the token in client-side code
- Monitor token usage and permissions
- Consider rotating the token periodically for security
- Use HTTPS for all API calls in production
