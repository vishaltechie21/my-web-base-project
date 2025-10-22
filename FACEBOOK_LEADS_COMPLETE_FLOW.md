# Facebook Leads Complete Flow - RushClick CRM

## 📊 **COMPLETE OVERVIEW OF FACEBOOK LEADS HANDLING**

This document provides a comprehensive overview of how Facebook leads are handled throughout your RushClick CRM system.

---

## 🎯 **1. LEAD SOURCES & ENTRY POINTS**

### **A. Facebook Lead Ads Webhook (Real-time)**
- **Location**: `custom-backend/src/webhook/facebookLeadAdsWebhook.ts`
- **Trigger**: Facebook sends webhook when new lead is created
- **Endpoint**: `/webhook/facebook-leadgen-organization/:organizationId`
- **Method**: POST
- **Flow**: Webhook → Fetch Lead Data → Transform → Save to Database → Send Notification

### **B. Manual Import from Excel/CSV**
- **Location**: `src/pages/leads/ImportLeads.tsx`
- **Trigger**: User uploads Excel/CSV file
- **Flow**: Upload File → Parse Excel → Map Columns → Preview → Confirm → Bulk Insert

### **C. Manual Lead Creation**
- **Location**: `src/pages/leads/CreateLead.tsx` & `src/pages/leads/LeadForm.tsx`
- **Trigger**: User creates lead manually through form
- **Flow**: Fill Form → Validate → Submit → Save to Database

### **D. OAuth-based Import**
- **Location**: `custom-backend/src/controllers/facebookLeadAdsController.ts`
- **Trigger**: User syncs leads from connected ad accounts
- **Flow**: OAuth → Fetch Leads → Transform → Save

---

## 📋 **2. DATABASE SCHEMA**

### **Leads Table Structure**
```sql
Table: leads
├── id (UUID, Primary Key)
├── Basic Info:
│   ├── first_name
│   ├── last_name
│   ├── full_name
│   ├── email
│   ├── phone
│   ├── mobile
│   └── company
├── Address:
│   ├── street
│   ├── city
│   ├── state
│   ├── postal_code
│   └── country
├── Management:
│   ├── lead_source (e.g., "Facebook Lead Ads")
│   ├── status (e.g., "Not Contacted")
│   ├── priority
│   ├── organization_id (FK → users)
│   └── assigned_to (FK → users)
├── Ad Platform Fields:
│   ├── ad_platform ("meta_ads")
│   ├── ad_campaign_id
│   ├── ad_lead_id (Facebook Lead ID)
│   ├── ad_network ("Facebook")
│   ├── ad_device
│   └── ad_click_id
└── Timestamps:
    ├── created_at
    └── updated_at
```

### **Meta Webhook Config Table**
```sql
Table: meta_webhook_config
├── id (UUID, Primary Key)
├── organization_id (FK → users)
├── app_id (Facebook App ID)
├── app_secret (Facebook App Secret)
├── page_id (Facebook Page ID)
├── page_token (Facebook Page Access Token)
├── created_at
└── updated_at
```

---

## 🔄 **3. FACEBOOK WEBHOOK FLOW (DETAILED)**

### **Step 1: Webhook Received**
```
Facebook → POST /webhook/facebook-leadgen-organization/:organizationId
Headers: x-hub-signature-256 (for verification)
Body: { object: "page", entry: [...] }
```

### **Step 2: Signature Verification**
- Uses `FACEBOOK_APP_SECRET` to verify HMAC signature
- Prevents unauthorized webhook calls
- Location: `FacebookLeadAdsWebhook.handleWebhookByOrganization()`

### **Step 3: Extract Lead ID**
```typescript
entry.changes.forEach(change => {
  if (change.field === 'leadgen') {
    const leadgenId = change.value.leadgen_id; // e.g., "123456789"
  }
});
```

### **Step 4: Fetch Full Lead Data**
```typescript
// Tries all Meta Webhook configurations for the organization
fetchAndProcessLeadForAllConfigs(leadgenId, organizationId)
  ├── Get all configs from meta_webhook_config table
  ├── Try Config 1: Fetch from Graph API
  │   ├── Success? → Process & Save
  │   └── Fail? → Try Config 2
  ├── Try Config 2: Fetch from Graph API
  │   ├── Success? → Process & Save
  │   └── Fail? → Try Config 3
  └── All Failed? → Log error
```

### **Step 5: Graph API Call**
```
GET https://graph.facebook.com/v18.0/{leadgenId}?access_token={page_token}
Response:
{
  "id": "123456789",
  "created_time": "2025-01-22T10:30:00+0000",
  "ad_id": "987654321",
  "form_id": "456789123",
  "field_data": [
    { "name": "full_name", "values": ["John Doe"] },
    { "name": "email", "values": ["john@example.com"] },
    { "name": "phone_number", "values": ["+1234567890"] }
  ]
}
```

### **Step 6: Transform to CRM Format**
```typescript
transformFacebookLeadToCRMFormat(leadData, organizationId, config)
├── Extract fields from field_data array
├── Map to CRM structure:
│   ├── full_name → full_name
│   ├── email → email
│   ├── phone_number → phone & mobile
│   ├── company_name → company
│   └── ...
├── Set defaults:
│   ├── lead_source: "Facebook Lead Ads"
│   ├── status: "Not Contacted"
│   ├── priority: "Normal"
│   └── ad_platform: "meta_ads"
├── Fetch form name from Graph API
│   └── Store in industry field
└── Return transformed object
```

### **Step 7: Save to Database**
```typescript
// Check for duplicates using ad_lead_id
const existingLead = await supabase
  .from('leads')
  .select('id')
  .eq('ad_lead_id', leadData.id)
  .single();

if (!existingLead) {
  // Insert new lead with retry logic (3 attempts)
  const { data: insertedLead } = await supabase
    .from('leads')
    .insert(transformedLead)
    .select()
    .single();
}
```

### **Step 8: Send Notification**
```typescript
await notifyNewLeadToOrganization({
  organizationId: organizationId,
  organizationName: 'Meta Webhook Organization',
  leadId: insertedLead.id,
  leadName: transformedLead.name,
  leadEmail: transformedLead.email,
  leadPhone: transformedLead.phone,
  source: 'Meta Webhook'
});
```

---

## 🎨 **4. FRONTEND DISPLAY**

### **Leads Page**
- **Location**: `src/pages/leads/Leads.tsx`
- **Features**:
  - Lists all leads with pagination
  - Role-based filtering:
    - **Administrator**: See all leads
    - **Organization**: See their organization's leads
    - **Manager**: See leads assigned to their agents
    - **Agent**: See only their assigned leads
  - Search by name, email, phone
  - Filter by status, organization
  - Assign leads to users
  - Call management integration

### **Lead Details**
- **Location**: `src/pages/lead_profile/LeadProfile.tsx`
- **Shows**:
  - Full lead information
  - Contact details
  - Ad platform data
  - Call history
  - Activity timeline
  - Conversion tracking

### **Lead Source Identification**
- Facebook leads are identified by:
  - `lead_source`: "Facebook Lead Ads"
  - `ad_platform`: "meta_ads"
  - `ad_lead_id`: Contains Facebook's lead ID
  - `industry`: Contains form name

---

## ⚙️ **5. CONFIGURATION**

### **Environment Variables**
```env
# Webhook Verification
FACEBOOK_VERIFY_TOKEN=test_webhook_token_123
FACEBOOK_APP_SECRET=your_app_secret

# Fallback Configuration (if no DB config)
FACEBOOK_APP_ID=your_app_id
FACEBOOK_PAGE_ID=your_page_id
FACEBOOK_PAGE_ACCESS_TOKEN=your_page_token
FACEBOOK_LEADGEN_FORM_ID=your_form_id
```

### **Meta Webhook Configuration (Per Organization)**
- **Frontend**: `src/pages/integrations/MetaWebhookConfig.tsx`
- **Backend Table**: `meta_webhook_config`
- **Features**:
  - Multiple accounts per organization
  - Add/Edit/Delete configurations
  - Test connection
  - Automatic failover (tries all configs)

---

## 🔐 **6. SECURITY & VALIDATION**

### **Webhook Security**
```typescript
// HMAC SHA256 signature verification
const signature = req.headers['x-hub-signature-256'];
const expectedSignature = crypto
  .createHmac('sha256', APP_SECRET)
  .update(rawBody)
  .digest('hex');

if (signature !== `sha256=${expectedSignature}`) {
  throw new Error('Invalid signature');
}
```

### **Duplicate Prevention**
- Checks `ad_lead_id` before inserting
- Prevents same Facebook lead from being imported twice
- Logs skipped duplicates

### **Error Handling**
- Retry logic with exponential backoff (3 attempts)
- Detailed error logging
- Failed leads logged for manual review
- Multiple configurations tried automatically

---

## 📊 **7. LEAD LIFECYCLE**

```
1. Lead Created on Facebook
   ↓
2. Facebook sends webhook
   ↓
3. Webhook received & verified
   ↓
4. Lead data fetched from Graph API
   ↓
5. Data transformed to CRM format
   ↓
6. Duplicate check (ad_lead_id)
   ↓
7. Insert into leads table
   ↓
8. Notification sent to organization
   ↓
9. Lead appears in CRM
   ↓
10. Agent can be assigned
   ↓
11. Agent contacts lead
   ↓
12. Status updated (Contacted, Qualified, etc.)
   ↓
13. Lead converted or marked as Lost
```

---

## 🔍 **8. MONITORING & DEBUGGING**

### **Logs**
```typescript
console.log('🎯 NEW FACEBOOK LEAD DETECTED: {leadgenId}');
console.log('✅ Lead saved to CRM: {leadId}');
console.log('❌ Error processing lead: {error}');
```

### **Test Endpoints**
```
POST /webhook/test-facebook-leadgen?organization_id={orgId}
GET /webhook/test-all-configurations?organization_id={orgId}
```

### **Common Issues**
1. **Invalid signature** → Check `FACEBOOK_APP_SECRET`
2. **No configurations found** → Add config in Meta Webhook Config page
3. **Duplicate leads** → Working as expected (prevents duplicates)
4. **Missing fields** → Check Facebook form field names match expected names

---

## 📱 **9. NOTIFICATIONS**

### **When New Lead Arrives**
- Push notification sent to organization
- Email notification (if configured)
- In-app notification center
- Shows: Lead name, email, phone, source

---

## 🚀 **10. RECENT ENHANCEMENTS**

### **Multi-Account Support**
- ✅ Organizations can add multiple Meta Webhook accounts
- ✅ Automatic failover if one config fails
- ✅ Each account has own App ID, Secret, Page ID, Token
- ✅ Backend tries all configs until one succeeds

### **Improved Error Handling**
- ✅ Retry logic with exponential backoff
- ✅ Detailed error logging
- ✅ Configuration-specific error messages

### **Better Configuration Management**
- ✅ UI for managing multiple accounts
- ✅ Test connection feature
- ✅ Delete/Edit configurations
- ✅ Database-first approach (fallback to env vars)

---

## 📝 **SUMMARY**

Your Facebook leads system is fully integrated with:
1. **Real-time webhook processing** (instant lead capture)
2. **Multi-account support** (multiple Meta Ads accounts per organization)
3. **Automatic failover** (tries all configs if one fails)
4. **Duplicate prevention** (ad_lead_id checking)
5. **Full CRM integration** (appears in Leads page with all features)
6. **Role-based access** (administrators, organizations, managers, agents)
7. **Notifications** (push, email, in-app)
8. **Error handling** (retry logic, detailed logging)

All Facebook leads are:
- Identified by `lead_source: "Facebook Lead Ads"` and `ad_platform: "meta_ads"`
- Stored in the `leads` table with `ad_lead_id` from Facebook
- Assigned to organizations via `organization_id`
- Visible in the Leads page based on user role
- Can be assigned, contacted, converted like any other lead

