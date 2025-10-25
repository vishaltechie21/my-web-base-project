# RushClick CRM Backend Server

This is a TypeScript Express.js backend server for RushClick CRM with Google Ads integration, webhook handling, and API endpoints.

## Project Structure

```
webhook-server/
├── src/
│   ├── controllers/
│   │   └── googleAdsController.ts    # API endpoints (fetch accounts, leads)
│   ├── routes/
│   │   ├── googleAds.ts             # /api/google-ads/* routes
│   │   └── webhooks.ts               # /webhook/* routes
│   ├── webhook/
│   │   └── googleAdsWebhook.ts      # Webhook handlers
│   ├── services/
│   │   └── googleAdsService.ts      # Google Ads API logic
│   ├── utils/
│   │   └── leadUtils.ts             # LeadValidator & LeadTransformer
│   ├── types/
│   │   ├── googleAds.ts             # Google Ads API types
│   │   ├── database.ts              # Database types
│   │   └── webhook.ts               # Webhook types
│   └── config/
│       ├── database.ts              # Supabase config
│       └── constants.ts             # API constants
├── server.ts                        # Main server file
├── tsconfig.json                    # TypeScript config
├── package.json                     # Dependencies and scripts
└── README.md                        # This file
```

## Quick Start

### Local Development
```bash
cd webhook-server
npm install
npm run dev
```

### Production Build
```bash
npm run build
npm start
```

### Testing
```bash
# Health check
curl http://localhost:3002/api/google-ads/health

# Debug config
curl http://localhost:3002/api/google-ads/debug/google-ads-config

# Test webhook
curl -X POST http://localhost:3002/webhook/test
```

## API Endpoints

### Google Ads API
- `POST /api/google-ads/fetch-accounts` - Fetch Google Ads accounts
- `POST /api/google-ads/fetch-leads` - Fetch Google Ads leads
- `GET /api/google-ads/health` - Health check
- `GET /api/google-ads/debug/google-ads-config` - Debug configuration

### Webhooks
- `POST /webhook/google-ads` - Google Ads webhook endpoint
- `POST /webhook/test` - Test webhook endpoint

## Environment Variables

- `SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key
- `GOOGLE_ADS_DEVELOPER_TOKEN` - Google Ads API developer token
- `PORT` - Server port (default: 3002)
- `NODE_ENV` - Environment (production/development)

## Features

- ✅ **TypeScript** - Full type safety with strict configuration
- ✅ **Google Ads API Integration** - Fetch accounts and leads
- ✅ **Webhook Handling** - Process Google Ads lead forms
- ✅ **Database Integration** - Supabase for data storage
- ✅ **Error Handling** - Comprehensive error management
- ✅ **Lead Validation** - Data validation and transformation
- ✅ **Modular Architecture** - Controllers, services, routes separation# Force rebuild Sat Oct 25 00:08:50 PDT 2025
# Force rebuild Sat Oct 25 00:25:22 PDT 2025
