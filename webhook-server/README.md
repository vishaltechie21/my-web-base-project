# Google Ads Webhook Server

This is a dedicated Express.js webhook server for handling Google Ads lead data and storing it in the RushClick CRM database.

## Project Structure

```
webhook-server/
├── webhook.js            # Main server file
├── package.json           # Dependencies and scripts
├── render.yaml           # Render deployment config
├── test-webhook.js       # Test script
└── README.md             # This file
```

## Quick Start

### Local Development
```bash
cd webhook-server
npm install
npm start
```

### Testing
```bash
# Health check
curl http://localhost:3001/health

# Test webhook
curl -X POST http://localhost:3001/webhook/test
```

## Deployment

See `WEBHOOK_DEPLOYMENT.md` for detailed deployment instructions.

## API Endpoints

- `GET /health` - Health check
- `POST /webhook/google-ads` - Google Ads webhook endpoint
- `POST /webhook/test` - Test endpoint

## Environment Variables

- `SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key
- `PORT` - Server port (default: 3001)
- `NODE_ENV` - Environment (production/development)
