# Backend API Structure & Route Organization

## Overview

The Maxpine CRM backend uses a **domain-based routing structure** that organizes routes into logical business domains. This replaces the previous flat structure of 35+ individual route files and makes it easier to understand, maintain, and extend the API.

---

## Domain Architecture

```
/api
├── /crm                      # Core CRM operations
│   ├── /users                # User management
│   ├── /website-leads        # Website lead creation
│   ├── /websites             # Website management
│   ├── /properties           # Property management
│   ├── /housing              # Housing.com integration
│   └── /feedback             # Customer feedback
│
├── /integrations             # Third-party platform integrations
│   ├── /ads                  # Ad platform integrations
│   │   ├── /google           # Google Ads
│   │   ├── /google/management  # Google Ads Management
│   │   ├── /google/optimization # Google Ads Optimization
│   │   ├── /meta             # Meta/Facebook OAuth & config
│   │   ├── /meta/forms       # Meta/Facebook Forms
│   │   ├── /facebook-leads   # Facebook Lead Ads
│   │   └── /x                # X (Twitter) Ads
│   │
│   └── /communication        # Communication & messaging platforms
│       ├── /whatsapp         # WhatsApp Business API
│       ├── /email            # SendGrid email integration
│       ├── /tata-tele        # Tata Teleservices voice
│       ├── /ai-calling       # AI-powered calling (Twilio)
│       ├── /callerdesk       # CallerDesk integration
│       └── /fcm              # Firebase Cloud Messaging
│
├── /webhooks                 # Incoming webhook handlers
│   ├── /integrations         # Platform webhooks (Google Ads, Facebook, etc.)
│   └── /notifications        # Notification delivery webhooks
│
├── /notifications            # Push notification services
│   └── /push                 # FCM push notifications
│
├── /hrms                      # Human Resource Management System
│   ├── /employees            # Employee management
│   ├── /payroll              # Payroll processing
│   ├── /biometric            # Biometric/attendance tracking
│   ├── /performance          #Performance management
│   ├── /onboarding           # Employee onboarding
│   ├── /offboarding          # Employee offboarding
│   └── /dashboard            # HRMS dashboards
│
└── /admin                     # Admin & system routes
    ├── /analytics            # Platform analytics & reporting
    ├── /payments             # Payment processing (Stripe)
    ├── /otp                  # OTP generation & verification
    ├── /tools                # Utility tools (web scraping, etc.)
    └── /upload               # File upload handling
```

---

## Key Endpoints by Domain

### CRM Domain (`/api/crm`)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/users` | POST | Create user (org, manager, agent) |
| `/users` | GET | List agents |
| `/users/check-email` | GET | Check email availability |
| `/website-leads` | POST | Create website lead |
| `/websites` | GET/POST/PUT/DELETE | Manage website configurations |
| `/properties` | GET/POST/PATCH/DELETE | Property CRUD operations |
| `/housing/sync` | POST | Sync leads from Housing.com |
| `/feedback` | POST/GET/PATCH | Feedback management |

### Integrations - Ads Domain (`/api/integrations/ads`)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/google` | POST | Google Ads operations |
| `/google/management` | POST | Manage Google Ads accounts |
| `/google/optimization` | POST | Optimize Google Ads campaigns |
| `/meta` | POST/GET | Meta OAuth & configuration |
| `/facebook-leads` | GET/POST | Facebook Lead Ads |
| `/x` | POST | X/Twitter Ads |

### Integrations - Communication (`/api/integrations/communication`)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/whatsapp/send` | POST | Send WhatsApp message |
| `/whatsapp/templates` | GET | List available templates |
| `/email/send` | POST | Send email via SendGrid |
| `/tata-tele` | POST/GET | Tata Teleservices voice calls |
| `/ai-calling` | POST | AI-powered calling |
| `/callerdesk` | POST/GET | CallerDesk call management |
| `/fcm` | POST | Firebase Cloud Messaging |

### HRMS Domain (`/api/hrms`)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/employees` | GET/POST/PATCH | Employee management |
| `/payroll/sync` | POST | Sync payroll data |
| `/biometric` | GET/POST | Biometric attendance |
| `/performance` | POST/GET | Performance reviews |
| `/onboarding` | POST | Employee onboarding |
| `/dashboard` | GET | HRMS dashboard metrics |

### Admin Domain (`/api/admin`)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/analytics/overview` | GET | Platform metrics |
| `/analytics/cities` | GET | City-level activity |
| `/payments/create-order` | POST | Create payment order |
| `/payments/verify` | POST | Verify payment |
| `/otp/generate` | POST | Generate OTP |
| `/tools` | POST | Utility operations |
| `/upload` | POST | File uploads |

---

## Webhook Routes

Webhooks use the `/api/webhooks` prefix:

| Endpoint | Method | Source |
|----------|--------|--------|
| `/api/webhooks/integrations` | POST | All platform webhooks (Google Ads, Facebook, etc.) |
| `/api/webhooks/notifications` | POST | Notification delivery triggers |

**Special webhook handlers** (kept for backward compatibility):
- `/webhook` - Direct Facebook webhook
- `/whatsapp-webhook` - Direct WhatsApp webhook
- `/callerdesk/webhook/:token` - CallerDesk webhook with token validation

---

## File Structure

```
Server/src/routes/
├── crm/
│   └── index.ts              # CRM domain entry point
├── integrations/
│   ├── index.ts              # Integrations domain entry point
│   ├── ads/
│   │   └── index.ts          # Ad platforms sub-domain
│   └── communication/
│       └── index.ts          # Communication sub-domain
├── webhooks/
│   └── index.ts              # Webhook handlers
├── notifications/
│   └── index.ts              # Push notifications
├── hrms/
│   └── index.ts              # HRMS operations
├── admin/
│   └── index.ts              # Admin/system routes
│
├── googleAds.ts              # (Route files - gradually migrating)
├── xAds.ts
├── whatsapp.ts
├── email.ts
├── users.ts
├── properties.ts
├── ... (other route files)
│
└── index.ts                  # Main routes entry point (to be deprecated)
```

---

## How to Add a New Endpoint

### Step 1: Choose the Right Domain
Determine which business domain your endpoint belongs to:
- Lead generation, users, properties → **CRM**
- External platform integrations → **Integrations**
- Incoming webhooks → **Webhooks**
- Employee management → **HRMS**
- System admin, payments → **Admin**

### Step 2: Create or Update Route File
If adding to an existing route (e.g., updating `/api/crm/users`), edit:
```typescript
// Server/src/routes/users.ts
router.post('/new-action', UserController.newAction);
```

If creating a new route within a domain:
```typescript
// Server/src/routes/crm/newResource.ts
import { Router } from 'express';
import { NewResourceController } from '../controllers/newResourceController.js';

const router = Router();
router.get('/', NewResourceController.list);
router.post('/', NewResourceController.create);

export default router;
```

### Step 3: Register in Domain Index
Update the domain's index file:
```typescript
// Server/src/routes/crm/index.ts
import newResourceRouter from '../newResource.js';

router.use('/new-resources', newResourceRouter);
```

### Step 4: Create Controller & Service
- Add controller method in `Server/src/controllers/newResourceController.ts`
- Add business logic in `Server/src/services/newResourceService.ts`
- Use proper error handling (see Error Response Standards)

### Step 5: Test & Deploy
```bash
# Test the build
npm run build

# Run the server
npm run dev
```

---

## Error Response Standards

All endpoints should follow this error response format:

```json
{
  "status": "error",
  "code": "ERROR_CODE",
  "message": "Human-readable error message",
  "data": null,
  "timestamp": "2024-03-21T10:30:00Z"
}
```

**Common error codes:**
- `VALIDATION_ERROR` - Request validation failed
- `UNAUTHORIZED` - Missing or invalid auth
- `RESOURCE_NOT_FOUND` - Resource doesn't exist
- `CONFLICT` - Duplicate resource or business logic violation
- `INTERNAL_SERVER_ERROR` - Unexpected server error
- `INTEGRATION_ERROR` - Third-party platform error

---

## Authentication & Middleware

Apply auth middleware to protected routes:

```typescript
router.use(extractUserFromHeaders); // Validates authorization header
```

The middleware extracts:
- User ID
- Organization ID
- User role (admin, manager, agent, etc.)
- Permissions

---

## Migration Status

### ✅ Complete
- CRM domain (users, properties, websites, etc.)
- Integrations domain (ads, communication)
- HRMS domain (employees, payroll, biometric, etc.)
- Admin domain (analytics, payments, etc.)
- Webhook routing

### 🔄 In Progress (Backward Compatibility)
Some legacy routes still use old paths, gracefully migrated:
- `/api/ai-calling` (will move to `/api/integrations/communication/ai-calling`)
- Direct webhook routes (kept alongside new ones)

### 📅 Future Improvements
- Consolidate all routes under domain structure
- Generate OpenAPI/Swagger documentation automatically
- Add request/response schema validation
- Implement rate limiting per domain

---

## Performance Notes

- **Route grouping**: 35 individual files consolidated to 6 domains reduces import overhead
- **Lazy loading potential**: Domains can be lazily loaded per request context in future
- **Caching**: Webhook route indices cached at startup

---

## Developer Tips

1. **Finding endpoints**: Check domain folder in `/src/routes/{domain}/`
2. **Adding new feature**: Pick the domain, add to `/index.ts`, create controller
3. **Testing webhooks**: Use the test endpoints in each webhook handler
4. **Understanding flow**: Route → Controller → Service → Database

---

## Questions & Support

For questions about route organization or adding endpoints, refer to:
1. The domain index files (`/api/{domain}/index.ts`)
2. Example controller in that domain
3. The service layer implementation
