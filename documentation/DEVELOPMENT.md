# Development Guide - Maxpine CRM

This guide helps you quickly understand how to add new features to the Maxpine CRM backend.

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Adding a New API Endpoint](#adding-a-new-api-endpoint)
3. [Creating a New Service](#creating-a-new-service)
4. [Error Handling Standards](#error-handling-standards)
5. [Logging Best Practices](#logging-best-practices)
6. [Testing Your Changes](#testing-your-changes)
7. [Common Patterns](#common-patterns)

---

## Architecture Overview

The backend follows a **domain-based, layered architecture**:

```
Route Handler (Express Router)
    ↓
Controller (Request validation, orchestration)
    ↓
Service (Business logic, database/API calls)
    ↓
Database / External API
```

### Key Components

- **Routes** (`src/routes/{domain}/`): Define HTTP endpoints, mounted by domain
- **Controllers** (`src/controllers/{name}Controller.ts`): Handle requests, validate input, call services
- **Services** (`src/services/{name}Service.ts`): Business logic, call databases/APIs, throw errors
- **Types** (`src/types/{name}.ts`): TypeScript interfaces for type safety
- **Utilities** (`src/utils/`): Shared helpers (error responses, logging, validation)

---

## Adding a New API Endpoint

### Step 1: Determine the Domain

Which business domain does this belong to?
- **CRM**: Users, leads, properties, feedback
- **Integrations**: External platforms (Google Ads, WhatsApp, etc.)
- **HRMS**: Employees, payroll, performance
- **Admin**: Payments, analytics, system tools
- **Webhooks**: Incoming platform webhooks

```typescript
// Example: Adding /api/crm/leads/scoring endpoint
// → Belongs to CRM domain
```

### Step 2: Create Types

Define request/response types first:

```typescript
// src/types/lead.ts
export interface ScoringRequest {
  leadId: string;
  organizationId: string;
}

export interface LeadScore {
  leadId: string;
  score: number;
  factors: Record<string, number>;
  updatedAt: string;
}
```

### Step 3: Create or Update Service

Extend `BaseService` for unified error handling and HTTP requests:

```typescript
// src/services/leadScoringService.ts
import { BaseService } from './base.service.js';
import type { ScoringRequest, LeadScore } from '../types/lead.js';

export class LeadScoringService extends BaseService {
  constructor() {
    super('LeadScoringService');
  }

  async scoreLeads(leadIds: string[]): Promise<LeadScore[]> {
    try {
      this.logInfo(`Scoring ${leadIds.length} leads`);

      // Call your database or API
      const scores: LeadScore[] = [];
      for (const leadId of leadIds) {
        const score = await this.calculateScore(leadId);
        scores.push(score);
      }

      this.logSuccess(`Scored ${leadIds.length} leads`);
      return scores;
    } catch (error) {
      this.logError('Failed to score leads', error);
      throw error;
    }
  }

  private async calculateScore(leadId: string): Promise<LeadScore> {
    // Your scoring logic here
    return {
      leadId,
      score: 85,
      factors: { engagement: 0.4, conversion: 0.35, quality: 0.25 },
      updatedAt: new Date().toISOString(),
    };
  }
}

export const leadScoringService = new LeadScoringService();
```

**Benefits of extending BaseService**:
- ✅ Automatic retry logic for failed requests
- ✅ Consistent logging with `logInfo()`, `logError()`, etc.
- ✅ HTTP methods like `this.post()`, `this.get()` with retry
- ✅ Standard error handling

### Step 4: Create Controller

Controllers handle HTTP requests and call services:

```typescript
// src/controllers/leadController.ts
import { Request, Response } from 'express';
import { leadScoringService } from '../services/leadScoringService.js';
import { ErrorResponse, SuccessResponse } from '../utils/errorResponse.js';

export class LeadController {
  static async scoreLeads(req: Request, res: Response): Promise<void> {
    try {
      const { leadIds } = req.body;

      // Validate input
      if (!Array.isArray(leadIds) || leadIds.length === 0) {
        res.status(400).json(ErrorResponse.validation('leadIds must be a non-empty array'));
        return;
      }

      // Call service
      const scores = await leadScoringService.scoreLeads(leadIds);

      // Return standardized success response
      res.status(200).json(SuccessResponse.ok(scores, 'Leads scored successfully'));
    } catch (error) {
      console.error('Error scoring leads:', error);
      res.status(500).json(ErrorResponse.internal('Failed to score leads'));
    }
  }
}
```

### Step 5: Register Route in Domain

Add the endpoint to the domain's route file:

```typescript
// src/routes/leads.ts (or in src/routes/crm/{domain}/leads.ts for future)
import { Router } from 'express';
import { LeadController } from '../controllers/leadController.js';

const router = Router();

// New endpoint
router.post('/score', LeadController.scoreLeads);

export default router;
```

### Step 6: Check It Works

```bash
# Build to catch TypeScript errors
npm run build

# Test the endpoint
curl -X POST http://localhost:3000/api/crm/leads/score \
  -H "Content-Type: application/json" \
  -d '{"leadIds": ["lead-123", "lead-456"]}'
```

---

## Creating a New Service

Services contain business logic and handle database/API interactions.

### Basic Service Template

```typescript
import { BaseService } from './base.service.js';

export class MyService extends BaseService {
  constructor() {
    super('MyService'); // Used for logging
  }

  // Config check
  isConfigured(): boolean {
    const apiKey = this.getEnvVar('MY_API_KEY');
    return !!apiKey;
  }

  // Health check
  getStatus() {
    return {
      ...super.getStatus(),
      apiEndpoint: this.getEnvVar('MY_API_ENDPOINT'),
      configured: this.isConfigured(),
    };
  }

  // Your business logic
  async doSomething(param: string): Promise<unknown> {
    this.logInfo(`Processing ${param}`);

    if (!this.isConfigured()) {
      throw new Error('Service not configured');
    }

    try {
      // Example API call with built-in retry
      const result = await this.get(
        `https://api.example.com/endpoint?param=${param}`,
        {
          headers: {
            'Authorization': `Bearer ${this.getEnvVar('MY_API_KEY')}`,
          },
          retries: 2, // Auto-retry 2 times on failure
          retryDelay: 1000, // Wait 1 second between retries
        }
      );

      this.logSuccess(`Processed ${param}`);
      return result;
    } catch (error) {
      this.logError(`Failed to process ${param}`, error);
      throw error;
    }
  }
}

export const myService = new MyService();
```

### HTTP Methods Provided by BaseService

```typescript
// All methods support retries and use standardized error handling

await this.get<T>(url, config?);      // GET request
await this.post<T>(url, data?, config?);   // POST request
await this.put<T>(url, data?, config?);    // PUT request
await this.patch<T>(url, data?, config?);  // PATCH request
await this.delete<T>(url, config?);   // DELETE request

// Config options
{
  headers?: Record<string, string>,
  timeout?: number,                    // Default: 30000ms
  retries?: number,                    // Default: 0
  retryDelay?: number,                 // Exponential backoff (1s, 2s, 4s...)
}
```

---

## Error Handling Standards

### Use ErrorResponse for Consistent API Errors

```typescript
import { ErrorResponse } from '../utils/errorResponse.js';

// Validation failure (400)
res.status(400).json(ErrorResponse.validation('Email is required'));

// Authentication failure (401)
res.status(401).json(ErrorResponse.unauthorized('Invalid token'));

// Permission denied (403)
res.status(403).json(ErrorResponse.forbidden('Only admins can delete'));

// Resource not found (404)
res.status(404).json(ErrorResponse.notFound('User'));

// Business logic violation (409)
res.status(409).json(ErrorResponse.conflict('User email already exists'));

// Third-party integration failed (502)
res.status(502).json(ErrorResponse.integration('Google Ads', 'Failed to fetch accounts'));

// Server error (500)
res.status(500).json(ErrorResponse.internal('Database connection failed'));

// Custom error (flexible)
res.status(400).json(
  ErrorResponse.custom('INVALID_LEAD_STATUS', 'Lead status must be open or closed', 400)
);
```

### Error Response Format

All errors follow this format:

```json
{
  "status": "error",
  "code": "VALIDATION_ERROR",
  "message": "Email is required",
  "data": null,
  "timestamp": "2024-03-21T10:30:00Z"
}
```

---

## Logging Best Practices

BaseService provides structured logging:

```typescript
this.logInfo('Starting sync');           // ℹ️ [ServiceName] Starting sync
this.logSuccess('Sync completed');       // ✅ [ServiceName] Sync completed
this.logWarn('Missing config');          // ⚠️ [ServiceName] Missing config
this.logError('Sync failed', error);     // ❌ [ServiceName] Sync failed

// With data
this.logInfo('Processing lead', { leadId: '123', status: 'new' });
this.logError('API error', { status: 500, message: 'Timeout' });
```

### Logging Guidelines

- ✅ Log at START of long operations: `this.logInfo('Starting sync...')`
- ✅ Log at END of operations: `this.logSuccess('Sync completed')`
- ✅ Log before throwing errors: `this.logError('Failed', error)`
- ❌ Don't log sensitive info (passwords, tokens, SSNs)
- ❌ Don't log large objects (will clutter logs)

---

## Testing Your Changes

### 1. Verify TypeScript Compilation

```bash
npm run build
```

If any `tsc` errors appear, fix them before continuing.

### 2. Test with cURL

```bash
# Create a lead
curl -X POST http://localhost:3000/api/crm/leads \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "1234567890"
  }'

# Get a specific lead
curl http://localhost:3000/api/crm/leads/lead-123

# List all leads
curl http://localhost:3000/api/crm/leads
```

### 3. Check Server Logs

The server logs will show:
```
✅ [LeadController] Processing lead creation
ℹ️ [LeadService] Creating record in database
✅ [LeadService] Record created successfully
```

### 4. Error Response Testing

Expected error responses:

```bash
# Validation error (400)
curl -X POST http://localhost:3000/api/crm/leads \
  -H "Content-Type: application/json" \
  -d '{}' # Missing required fields

# Unauthorized (401)
curl http://localhost:3000/api/crm/leads # No auth header

# Not found (404)
curl http://localhost:3000/api/crm/leads/invalid-id
```

---

## Common Patterns

### Pattern 1: List with Pagination

```typescript
// Service
async listLeads(organizationId: string, page: number = 1, limit: number = 20) {
  const offset = (page - 1) * limit;
  const { data, error, count } = await supabase
    .from('leads')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId)
    .range(offset, offset + limit - 1)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return { items: data, total: count, page, limit };
}

// Controller
res.status(200).json(SuccessResponse.list(result.items, result.total));
```

### Pattern 2: Async Job with Status Check

```typescript
// Service - Start job
async startSync(organizationId: string) {
  const jobId = `sync-${organizationId}-${Date.now()}`;
  this.jobs.set(jobId, { status: 'in_progress', progress: 0 });

  // Run in background
  this.runSync(organizationId).then(() => {
    this.jobs.set(jobId, { status: 'completed', progress: 100 });
  });

  return jobId;
}

// Service - Check status
getJobStatus(jobId: string) {
  return this.jobs.get(jobId) || { status: 'not_found' };
}

// Controller
const jobId = await syncService.startSync(orgId);
res.status(202).json(SuccessResponse.custom('ACCEPTED', { jobId }));
```

### Pattern 3: Integration with Retry Logic

```typescript
// Service auto-retries when network fails
async fetchFromExternalAPI(param: string) {
  return this.get<ExternalData>(
    'https://api.example.com/data',
    {
      headers: {
        'Authorization': `Bearer ${this.getEnvVar('API_KEY')}`,
      },
      retries: 3,  // Retry up to 3 times
      retryDelay: 1000, // Start with 1s, then 2s, then 4s
    }
  );
}
```

### Pattern 4: Webhook Signature Validation

```typescript
// src/middleware/webhookAuth.ts
import crypto from 'crypto';

export function validateWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const hash = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  return crypto.timingSafeEqual(hash, signature);
}

// In your webhook route
app.post('/webhook/google-ads/:token', (req, res) => {
  const signature = req.headers['x-signature'] as string;
  const secret = process.env.GOOGLE_ADS_WEBHOOK_SECRET || '';

  const isValid = validateWebhookSignature(
    JSON.stringify(req.body),
    signature,
    secret
  );

  if (!isValid) {
    return res.status(401).json(ErrorResponse.unauthorized());
  }

  // Process webhook
});
```

---

## Quick Checklist for New Feature

- [ ] Created types in `src/types/{name}.ts`
- [ ] Created/updated service extending `BaseService`
- [ ] Created/updated controller using `ErrorResponse` and `SuccessResponse`
- [ ] Registered route in domain (`src/routes/{domain}/`)
- [ ] Ran `npm run build` - no TypeScript errors ✅
- [ ] Tested with curl or Postman
- [ ] Server logs show expected flow (logInfo, logSuccess, logError)
- [ ] Error cases return proper HTTP status codes (400, 401, 404, 500, etc.)

---

## Troubleshooting

### Build fails with "Module not found"

**Problem**: `Cannot find module '../utils/errorResponse.js'`

**Solution**: Make sure import paths use `.js` extension:
```typescript
// ✅ Correct
import { ErrorResponse } from '../utils/errorResponse.js';

// ❌ Wrong (will fail in CommonJS)
import { ErrorResponse } from '../utils/errorResponse';
```

### Service method returns undefined

**Problem**: Forgot to use `return` statement or service method doesn't return value

**Solution**: All service methods should return data or throw errors:
```typescript
// ✅ Correct
async getData() {
  const result = await this.get<Data>(url);
  return result;
}

// ❌ Wrong
async getData() {
  await this.get<Data>(url); // Lost return!
}
```

### Webhook not being called

**Problem**: POST to webhook returns 404

**Solution**: Check route registration order. Routes registered first take precedence:
```typescript
// Register specific routes BEFORE generic ones
app.use('/api/webhooks/integrations', integrationsWebhooks);
app.use('/api/webhooks', genericWebhooks); // More specific registers first
```

### Environment variables not loading

**Problem**: `getEnvVar('MY_KEY')` returns empty string

**Solution**: Check variable is in `.env` and server was restarted:
```env
# .env
MY_KEY=my_value
VITE_MY_KEY=my_value  # For frontend access
```

Then restart the server:
```bash
npm run dev  # Full restart loads env
```

---

## Next Steps

- Read [API_STRUCTURE.md](./API_STRUCTURE.md) for endpoint reference
- Check existing services in `src/services/` for more examples
- See `src/controllers/` for more controller patterns
- Join the team discussions for architecture questions

