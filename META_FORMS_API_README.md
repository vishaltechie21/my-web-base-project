# Meta Forms API Documentation

## 🎯 Overview

The Meta Forms API provides dynamic management of Facebook and Instagram lead forms for multiple organizations. This replaces the hardcoded form configuration system with a database-driven approach.

## 📁 Database Schema

### Meta Forms Table
```sql
CREATE TABLE meta_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES users(id) ON DELETE CASCADE,
  meta_config_id uuid REFERENCES meta_webhook_config(id) ON DELETE CASCADE,
  form_id text NOT NULL,
  form_name text NOT NULL,
  platform text NOT NULL DEFAULT 'facebook', -- 'facebook' or 'instagram'
  status text NOT NULL DEFAULT 'active', -- 'active', 'inactive', 'paused'
  webhook_url text,
  settings jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW(),
  UNIQUE(organization_id, form_id)
);
```

## 🚀 API Endpoints

### Base URL
```
http://localhost:3002/api/meta-forms
```

### 1. Health Check
```http
GET /api/meta-forms/health
```

**Response:**
```json
{
  "success": true,
  "status": "healthy",
  "service": "Meta Forms API",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### 2. Get Forms by Organization
```http
GET /api/meta-forms/forms?organization_id={org_id}
```

**Response:**
```json
{
  "success": true,
  "forms": [
    {
      "id": "uuid",
      "organization_id": "uuid",
      "meta_config_id": "uuid",
      "form_id": "1133245425579403",
      "form_name": "Skyline Form",
      "platform": "facebook",
      "status": "active",
      "webhook_url": null,
      "settings": {},
      "created_at": "2024-01-01T00:00:00.000Z",
      "updated_at": "2024-01-01T00:00:00.000Z"
    }
  ],
  "count": 1,
  "message": "Successfully fetched 1 Meta forms"
}
```

### 3. Get Forms with Configuration
```http
GET /api/meta-forms/forms/with-config?organization_id={org_id}
```

**Response:**
```json
{
  "success": true,
  "forms": [
    {
      "id": "uuid",
      "form_id": "1133245425579403",
      "form_name": "Skyline Form",
      "platform": "facebook",
      "status": "active",
      "meta_config": {
        "id": "uuid",
        "app_id": "123456789",
        "page_id": "849032321617972",
        "page_token": "EAALpTDvTlugBP0y..."
      }
    }
  ],
  "count": 1,
  "message": "Successfully fetched 1 Meta forms with configuration"
}
```

### 4. Get All Active Forms
```http
GET /api/meta-forms/forms/active
```

**Response:**
```json
{
  "success": true,
  "forms": [
    {
      "id": "uuid",
      "form_id": "1133245425579403",
      "form_name": "Skyline Form",
      "platform": "facebook",
      "status": "active",
      "meta_config": {
        "id": "uuid",
        "app_id": "123456789",
        "page_id": "849032321617972",
        "page_token": "EAALpTDvTlugBP0y...",
        "organization_id": "uuid"
      }
    }
  ],
  "count": 1,
  "message": "Successfully fetched 1 active Meta forms"
}
```

### 5. Get Forms by Platform
```http
GET /api/meta-forms/forms/platform?organization_id={org_id}&platform=facebook
```

**Response:**
```json
{
  "success": true,
  "forms": [
    {
      "id": "uuid",
      "form_id": "1133245425579403",
      "form_name": "Skyline Form",
      "platform": "facebook",
      "status": "active"
    }
  ],
  "count": 1,
  "message": "Successfully fetched 1 facebook forms"
}
```

### 6. Get Form Statistics
```http
GET /api/meta-forms/forms/statistics?organization_id={org_id}
```

**Response:**
```json
{
  "success": true,
  "statistics": {
    "total": 2,
    "active": 1,
    "inactive": 0,
    "paused": 1,
    "facebook": 2,
    "instagram": 0
  },
  "message": "Successfully fetched Meta form statistics"
}
```

### 7. Get Form by ID
```http
GET /api/meta-forms/forms/{form_id}
```

**Response:**
```json
{
  "success": true,
  "form": {
    "id": "uuid",
    "organization_id": "uuid",
    "meta_config_id": "uuid",
    "form_id": "1133245425579403",
    "form_name": "Skyline Form",
    "platform": "facebook",
    "status": "active",
    "webhook_url": null,
    "settings": {},
    "created_at": "2024-01-01T00:00:00.000Z",
    "updated_at": "2024-01-01T00:00:00.000Z"
  },
  "message": "Successfully fetched Meta form"
}
```

### 8. Create Form
```http
POST /api/meta-forms/forms
Content-Type: application/json

{
  "organization_id": "uuid",
  "meta_config_id": "uuid",
  "form_id": "1133245425579403",
  "form_name": "Skyline Form",
  "platform": "facebook",
  "status": "active",
  "webhook_url": "https://example.com/webhook",
  "settings": {
    "auto_assign": true,
    "priority": "high"
  }
}
```

**Response:**
```json
{
  "success": true,
  "form": {
    "id": "uuid",
    "organization_id": "uuid",
    "meta_config_id": "uuid",
    "form_id": "1133245425579403",
    "form_name": "Skyline Form",
    "platform": "facebook",
    "status": "active",
    "webhook_url": "https://example.com/webhook",
    "settings": {
      "auto_assign": true,
      "priority": "high"
    },
    "created_at": "2024-01-01T00:00:00.000Z",
    "updated_at": "2024-01-01T00:00:00.000Z"
  },
  "message": "Meta form created successfully"
}
```

### 9. Update Form
```http
PUT /api/meta-forms/forms/{form_id}
Content-Type: application/json

{
  "form_name": "Updated Skyline Form",
  "status": "paused",
  "settings": {
    "auto_assign": false,
    "priority": "normal"
  }
}
```

**Response:**
```json
{
  "success": true,
  "form": {
    "id": "uuid",
    "form_name": "Updated Skyline Form",
    "status": "paused",
    "settings": {
      "auto_assign": false,
      "priority": "normal"
    },
    "updated_at": "2024-01-01T00:00:00.000Z"
  },
  "message": "Meta form updated successfully"
}
```

### 10. Update Form Status
```http
PATCH /api/meta-forms/forms/{form_id}/status
Content-Type: application/json

{
  "status": "inactive"
}
```

**Response:**
```json
{
  "success": true,
  "form": {
    "id": "uuid",
    "form_name": "Skyline Form",
    "status": "inactive",
    "updated_at": "2024-01-01T00:00:00.000Z"
  },
  "message": "Meta form status updated to inactive"
}
```

### 11. Delete Form
```http
DELETE /api/meta-forms/forms/{form_id}
```

**Response:**
```json
{
  "success": true,
  "message": "Meta form deleted successfully"
}
```

## 🧪 Testing

### Run the Test Script
```bash
node test-meta-forms-api.js
```

### Manual Testing with curl
```bash
# Health check
curl http://localhost:3002/api/meta-forms/health

# Get forms for organization
curl "http://localhost:3002/api/meta-forms/forms?organization_id=your-org-id"

# Get all active forms
curl http://localhost:3002/api/meta-forms/forms/active

# Get form statistics
curl "http://localhost:3002/api/meta-forms/forms/statistics?organization_id=your-org-id"
```

## 🔧 Usage Examples

### JavaScript/Node.js
```javascript
const axios = require('axios');

// Get forms for an organization
async function getForms(organizationId) {
  try {
    const response = await axios.get('http://localhost:3002/api/meta-forms/forms', {
      params: { organization_id: organizationId }
    });
    return response.data.forms;
  } catch (error) {
    console.error('Error fetching forms:', error);
    return [];
  }
}

// Create a new form
async function createForm(formData) {
  try {
    const response = await axios.post('http://localhost:3002/api/meta-forms/forms', formData);
    return response.data.form;
  } catch (error) {
    console.error('Error creating form:', error);
    throw error;
  }
}

// Update form status
async function updateFormStatus(formId, status) {
  try {
    const response = await axios.patch(`http://localhost:3002/api/meta-forms/forms/${formId}/status`, {
      status: status
    });
    return response.data.form;
  } catch (error) {
    console.error('Error updating form status:', error);
    throw error;
  }
}
```

### Python
```python
import requests

# Get forms for an organization
def get_forms(organization_id):
    response = requests.get('http://localhost:3002/api/meta-forms/forms', 
                          params={'organization_id': organization_id})
    return response.json()['forms']

# Create a new form
def create_form(form_data):
    response = requests.post('http://localhost:3002/api/meta-forms/forms', 
                           json=form_data)
    return response.json()['form']

# Update form status
def update_form_status(form_id, status):
    response = requests.patch(f'http://localhost:3002/api/meta-forms/forms/{form_id}/status',
                            json={'status': status})
    return response.json()['form']
```

## 🎯 Key Features

### ✅ Dynamic Configuration
- No more hardcoded form IDs or tokens
- Database-driven form management
- Organization-specific configurations

### ✅ Multi-Platform Support
- Facebook forms
- Instagram forms
- Easy platform filtering

### ✅ Status Management
- Active, inactive, paused statuses
- Bulk status updates
- Status-based filtering

### ✅ Flexible Settings
- JSON-based settings storage
- Custom webhook URLs
- Extensible configuration

### ✅ Organization Isolation
- Each organization has its own forms
- Secure data separation
- Multi-tenant architecture

## 🚀 Next Steps

1. **Run the Migration**: Apply the database migration to create the `meta_forms` table
2. **Test the API**: Use the provided test script to verify functionality
3. **Integrate with Frontend**: Update your Meta Webhook Config page to manage forms
4. **Implement Dynamic Leads Service**: Use this API to build the dynamic leads fetching system

## 📊 Database Migration

To apply the migration:

```bash
# If using Supabase CLI
supabase db push

# Or run the migration file directly
psql -d your_database -f supabase/migrations/031_create_meta_forms_table.sql
```

This API provides the foundation for a fully dynamic Meta leads management system! 🎉
