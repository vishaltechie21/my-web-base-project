const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

const dist = path.resolve('Client/dist');
const server = http.createServer((req, res) => {
  let file = path.join(dist, req.url.split('?')[0]);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(dist, 'index.html');
  }
  const ext = path.extname(file);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const pagesToCapture = [
  // Portal Setup (7 pages)
  { name: 'portal-general', path: '/hrms/portal/general' },
  { name: 'portal-modules', path: '/hrms/portal/modules' },
  { name: 'portal-profile-workflows', path: '/hrms/portal/workflows' },
  { name: 'portal-announcements', path: '/hrms/portal/announcements' },
  { name: 'portal-helpdesk', path: '/hrms/portal/helpdesk' },
  { name: 'portal-dashboard', path: '/hrms/portal/dashboard' },
  { name: 'portal-audit', path: '/hrms/portal/audit' },

  // Self Service (10 pages)
  { name: 'me-home', path: '/hrms/me' },
  { name: 'me-profile', path: '/hrms/me/profile' },
  { name: 'me-attendance', path: '/hrms/me/attendance' },
  { name: 'me-leaves', path: '/hrms/me/leaves' },
  { name: 'me-documents', path: '/hrms/me/documents' },
  { name: 'me-requests', path: '/hrms/me/requests' },
  { name: 'me-helpdesk', path: '/hrms/me/helpdesk' },
  { name: 'me-directory', path: '/hrms/me/directory' },
  { name: 'me-policies', path: '/hrms/me/policies' },
  { name: 'me-preferences', path: '/hrms/me/settings' }
];

const mockPortalSettings = {
  general_branding: {
    portal_name: 'Vishray Employee Portal',
    company_name: 'Vishray Global Technologies',
    primary_color: '#0d9488',
    support_email: 'support@vishray.com',
    support_phone: '+91 98765 43210',
    welcome_message: 'Welcome to your employee self-service workspace.'
  },
  modules_access: {
    attendance_enabled: true,
    leaves_enabled: true,
    documents_enabled: true,
    directory_enabled: true,
    helpdesk_enabled: true,
    policies_enabled: true
  },
  profile_workflows: {
    allow_phone_edit: true,
    allow_address_edit: true,
    allow_emergency_contact_edit: true,
    require_approval_for_bank_details: true,
    require_approval_for_profile_photo: false
  },
  announcements_policies: {
    allow_department_targeting: true,
    max_pinned_notices: 3,
    require_policy_acknowledgement: true
  },
  helpdesk_notifications: {
    ticket_categories: ['HR & Payroll', 'IT Equipment', 'Workplace & Admin'],
    default_sla_hours: 24,
    enable_email_notifications: true
  },
  dashboard_widgets: {
    show_birthdays: true,
    show_anniversaries: true,
    show_new_joiners: true,
    show_who_is_on_leave: true,
    show_quick_links: true,
    show_holidays: true
  }
};

const mockAuditLogs = [
  {
    id: 'aud-1',
    organization_id: 'test-org-id',
    setting_key: 'general_branding',
    old_value: { portal_name: 'Old HR Portal' },
    new_value: { portal_name: 'Vishray Employee Portal' },
    changed_by: 'test-admin-id',
    changed_at: new Date(Date.now() - 3600000).toISOString()
  },
  {
    id: 'aud-2',
    organization_id: 'test-org-id',
    setting_key: 'modules_access',
    old_value: { helpdesk_enabled: false },
    new_value: { helpdesk_enabled: true },
    changed_by: 'test-admin-id',
    changed_at: new Date(Date.now() - 7200000).toISOString()
  }
];

const mockDirectory = [
  {
    id: 'emp-1',
    user_id: 'emp-1',
    name: 'Satendra Sharma',
    email: 'satendrasharma@maxpinegroup.in',
    phone: '+91 98765 43210',
    department: 'Engineering',
    designation: 'Staff Engineer',
    role: 'administrator',
    status: 'active'
  },
  {
    id: 'emp-2',
    user_id: 'emp-2',
    name: 'Ananya Verma',
    email: 'ananya.v@vishray.com',
    phone: '+91 98765 43211',
    department: 'Human Resources',
    designation: 'HR Lead',
    role: 'hr',
    status: 'active'
  },
  {
    id: 'emp-3',
    user_id: 'emp-3',
    name: 'Rohan Mehta',
    email: 'rohan.m@vishray.com',
    phone: '+91 98765 43212',
    department: 'Sales & BD',
    designation: 'Account Executive',
    role: 'agent',
    status: 'active'
  }
];

const mockLeaves = [
  {
    id: 'leave-1',
    employee_id: 'test-admin-id',
    leave_type_id: 'lt-1',
    start_date: '2026-11-20',
    end_date: '2026-11-21',
    total_days: 2,
    reason: 'Family event',
    status: 'approved',
    applied_at: '2026-11-10T10:00:00Z'
  }
];

const mockDocuments = [
  {
    id: 'doc-1',
    title: 'Offer Letter',
    file_name: 'Offer_Letter_Satendra.pdf',
    document_type: 'offer_letter',
    mime_type: 'application/pdf',
    file_size: 245000,
    created_at: '2026-01-15T09:00:00Z',
    file_path: 'https://example.com/doc.pdf',
    uploaded_by: 'test-admin-id'
  },
  {
    id: 'doc-2',
    title: 'National Identity Proof (Aadhaar)',
    file_name: 'Aadhaar_Card.pdf',
    document_type: 'id_proof',
    mime_type: 'application/pdf',
    file_size: 180000,
    created_at: '2026-01-16T11:00:00Z',
    file_path: 'https://example.com/doc2.pdf',
    uploaded_by: 'test-admin-id'
  }
];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': '*'
};

server.listen(4173, async () => {
  const shotsDir = path.resolve('docs/ui-shots');
  if (!fs.existsSync(shotsDir)) {
    fs.mkdirSync(shotsDir, { recursive: true });
  }

  console.log('Capture server running on http://localhost:4173');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    for (const pageConfig of pagesToCapture) {
      for (const vp of [{ width: 1440, height: 900, label: '1440' }, { width: 390, height: 844, label: '390', isMobile: true }]) {
        const page = await browser.newPage();
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          isMobile: Boolean(vp.isMobile),
          hasTouch: Boolean(vp.isMobile)
        });

        await page.setRequestInterception(true);
        page.on('request', req => {
          const url = req.url();
          if (url.includes('/api/')) {
            if (req.method() === 'OPTIONS') {
              req.respond({ status: 204, headers: corsHeaders });
              return;
            }

            if (url.includes('/api/auth/session') || url.includes('/api/users/me')) {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({
                  success: true,
                  data: {
                    id: 'test-admin-id',
                    user_id: 'test-admin-id',
                    name: 'Satendra Sharma',
                    email: 'satendrasharma@maxpinegroup.in',
                    role: 'administrator',
                    status: 'active',
                    organization_id: 'test-org-id',
                    organization_token: 'mock-token',
                    permissions: ['all', 'hrms', 'admin_portal']
                  },
                  user: {
                    user_id: 'test-admin-id',
                    id: 'test-admin-id',
                    name: 'Satendra Sharma',
                    email: 'satendrasharma@maxpinegroup.in',
                    role: 'administrator',
                    status: 'active',
                    organization_id: 'test-org-id',
                    token: 'mock-token',
                    permissions: ['all', 'hrms', 'admin_portal']
                  }
                })
              });
            } else if (url.includes('/api/v2/auth/permissions')) {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({
                  success: true,
                  role: 'administrator',
                  permissions: ['all', 'hrms', 'admin_portal', 'view_reports', 'manage_employees'],
                  features: { portal_enabled: true }
                })
              });
            } else if (url.includes('/api/hrms/portal/settings/audit')) {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({
                  success: true,
                  data: mockAuditLogs
                })
              });
            } else if (url.includes('/api/hrms/portal/settings')) {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({
                  success: true,
                  data: mockPortalSettings
                })
              });
            } else if (url.includes('/api/users') || url.includes('/api/employees')) {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({
                  success: true,
                  data: mockDirectory,
                  users: mockDirectory
                })
              });
            } else if (url.includes('/api/leaves')) {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({
                  success: true,
                  data: mockLeaves
                })
              });
            } else if (url.includes('/api/documents')) {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({
                  success: true,
                  data: mockDocuments
                })
              });
            } else {
              req.respond({
                status: 200,
                contentType: 'application/json',
                headers: corsHeaders,
                body: JSON.stringify({ success: true, data: [] })
              });
            }
          } else {
            req.continue();
          }
        });

        await page.evaluateOnNewDocument(() => {
          localStorage.setItem('user_session', JSON.stringify({
            token: 'mock-token',
            user_id: 'test-admin-id',
            id: 'test-admin-id',
            name: 'Satendra Sharma',
            email: 'satendrasharma@maxpinegroup.in',
            role: 'administrator',
            status: 'active',
            organization_id: 'test-org-id',
            permissions: ['all', 'hrms', 'admin_portal']
          }));
        });

        const targetUrl = `http://localhost:4173${pageConfig.path}`;
        await page.goto(targetUrl, { waitUntil: 'networkidle0', timeout: 15000 }).catch(() => {});
        await new Promise(r => setTimeout(r, 1200));

        const fileName = `${pageConfig.name}-${vp.label}.png`;
        const filePath = path.join(shotsDir, fileName);
        await page.screenshot({ path: filePath, fullPage: false });
        console.log(`[Captured] ${fileName} (${targetUrl})`);

        await page.close();
      }
    }
  } catch (err) {
    console.error('Error during capture:', err);
  } finally {
    await browser.close();
    server.close();
    console.log('Capture complete! Server closed.');
  }
});
