export type TemplateConfig = {
  title: string;
  heading: string;
  primaryColor: string;
  bgColor: string;
  borderColor: string;
  buttonColor: string;
  linkPath: string;
  buttonText: string;
};

export const TEMPLATE_CONFIGS: Record<string, TemplateConfig> = {
  lead_assigned: {
    title: 'New Lead Assigned',
    heading: 'New Lead Assigned',
    primaryColor: '#2563eb',
    bgColor: '#f8fafc',
    borderColor: '#2563eb',
    buttonColor: '#2563eb',
    linkPath: '/leads',
    buttonText: 'View Leads Dashboard'
  },
  lead_updated: {
    title: 'Lead Updated',
    heading: 'Lead Updated',
    primaryColor: '#059669',
    bgColor: '#f0fdf4',
    borderColor: '#059669',
    buttonColor: '#059669',
    linkPath: '/leads',
    buttonText: 'View Leads Dashboard'
  },
  lead_created: {
    title: 'New Lead Received',
    heading: 'New Lead Received',
    primaryColor: '#059669',
    bgColor: '#f0fdf4',
    borderColor: '#059669',
    buttonColor: '#059669',
    linkPath: '/leads',
    buttonText: 'View Leads Dashboard'
  },
  user_created: {
    title: 'New User Created',
    heading: 'New User Created',
    primaryColor: '#7c3aed',
    bgColor: '#faf5ff',
    borderColor: '#7c3aed',
    buttonColor: '#7c3aed',
    linkPath: '/user-management',
    buttonText: 'View User Management'
  },
  user_approved: {
    title: 'User Approved',
    heading: 'User Approved',
    primaryColor: '#059669',
    bgColor: '#f0fdf4',
    borderColor: '#059669',
    buttonColor: '#059669',
    linkPath: '/user-management',
    buttonText: 'View User Management'
  },
  integration_sync: {
    title: 'Integration Sync',
    heading: 'Integration Sync',
    primaryColor: '#ea580c',
    bgColor: '#fff7ed',
    borderColor: '#ea580c',
    buttonColor: '#ea580c',
    linkPath: '/integrations',
    buttonText: 'View Integrations'
  },
  task_reminder: {
    title: 'Task Reminder',
    heading: 'Task Reminder',
    primaryColor: '#dc2626',
    bgColor: '#fef2f2',
    borderColor: '#dc2626',
    buttonColor: '#dc2626',
    linkPath: '/dashboard',
    buttonText: 'View Dashboard'
  },
  task_assigned: {
    title: 'New Task Assigned',
    heading: 'New Task Assigned',
    primaryColor: '#2563eb',
    bgColor: '#f8fafc',
    borderColor: '#2563eb',
    buttonColor: '#2563eb',
    linkPath: '/hrms/tasks',
    buttonText: 'View Tasks Dashboard'
  },
  system_alert: {
    title: 'System Alert',
    heading: 'System Alert',
    primaryColor: '#dc2626',
    bgColor: '#fef2f2',
    borderColor: '#dc2626',
    buttonColor: '#dc2626',
    linkPath: '/dashboard',
    buttonText: 'View Dashboard'
  },
  organization_welcome: {
    title: 'Welcome to Maxpine CRM',
    heading: 'Welcome to Maxpine CRM!',
    primaryColor: '#059669',
    bgColor: '#f0fdf4',
    borderColor: '#059669',
    buttonColor: '#059669',
    linkPath: '/dashboard',
    buttonText: 'Access Your Dashboard'
  },
  default: {
    title: 'Maxpine CRM Notification',
    heading: 'Notification',
    primaryColor: '#2563eb',
    bgColor: '#f8fafc',
    borderColor: '#2563eb',
    buttonColor: '#2563eb',
    linkPath: '/dashboard',
    buttonText: 'View Dashboard'
  }
};

function formatMetadata(metadata: Record<string, unknown>): string {
  // Exclude ID fields and internal role keys from generic metadata rendering
  return Object.entries(metadata)
    .filter(([key]) => !/_id$/.test(key) && key !== 'assigned_to_role')
    .map(([key, value]) => {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      return `<p style="color: #374151; line-height: 1.6; margin: ${Object.keys(metadata).indexOf(key) === 0 ? '10px' : '5px'} 0 0 0;"><strong>${label}:</strong> ${value}</p>`;
    })
    .join('');
}

function getEnvVar(name: string): string {
  return process.env[`VITE_${name}`] || process.env[name] || '';
}

export function generateEmailTemplate(templateName: string, data: Record<string, unknown>): string {
  const config: TemplateConfig = (TEMPLATE_CONFIGS[templateName] ?? TEMPLATE_CONFIGS.default) as TemplateConfig;
  const baseUrl = getEnvVar('APP_URL');
  const metadata = (data.metadata as Record<string, unknown>) || {};
  const hasMetadata = Object.keys(metadata).length > 0;

  let metadataSection = '';
  if (templateName === 'organization_welcome') {
    metadataSection = `
      <h3 style="color: #1f2937; margin-top: 0;">Your Organization Details</h3>
      <p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Organization Name:</strong> ${metadata.organization_name || 'N/A'}</p>
      <p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Email:</strong> ${metadata.organization_email || 'N/A'}</p>
      <p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Role:</strong> Organization Administrator</p>
      <p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Status:</strong> Active</p>
      ${metadata.created_by ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Created by:</strong> ${metadata.created_by}</p>` : ''}
    `;
  } else if (hasMetadata) {
    metadataSection = formatMetadata(metadata);
  }

  let welcomeSection = '';
  if (templateName === 'organization_welcome') {
    welcomeSection = `
      <div style="background-color: #fef3c7; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
        <p style="color: #92400e; line-height: 1.6; margin: 0; font-weight: 500;">Important:</p>
        <p style="color: #92400e; line-height: 1.6; margin: 5px 0 0 0;">Please keep your login credentials secure. If you need to reset your password, contact your administrator.</p>
      </div>
    `;
  }

  let greeting = `Hello${data.user_name ? ` ${data.user_name}` : ''},`;
  if (templateName === 'organization_welcome') {
    greeting = `Dear ${metadata.organization_name || 'Organization'},`;
  }

  let introText = data.body as string || 'Please check your CRM dashboard for more details.';
  if (templateName === 'lead_assigned') {
    introText = 'You have been assigned a new lead:';
  } else if (templateName === 'lead_updated') {
    introText = 'A lead has been updated:';
  } else if (templateName === 'lead_created') {
    introText = 'You have received a new lead:';
  } else if (templateName === 'user_created') {
    introText = 'A new user has been created in your organization:';
  } else if (templateName === 'user_approved') {
    introText = 'Great news! A user has been approved:';
  } else if (templateName === 'integration_sync') {
    introText = 'Your ad platform integration has been synchronized:';
  } else if (templateName === 'task_reminder') {
    introText = 'This is a reminder for an important task:';
  } else if (templateName === 'task_assigned') {
    introText = 'You have been assigned a new task:';
  } else if (templateName === 'organization_welcome') {
    introText = "Welcome to Maxpine CRM! We're excited to have you on board.";
  }

  let footerText = 'This is an automated notification from Maxpine CRM.<br>If you have any questions, please contact your administrator.';
  if (templateName === 'organization_welcome') {
    footerText = 'This is an automated welcome email from Maxpine CRM.<br>If you have any questions or need assistance, please contact our support team.';
  }

  // Replace administrator wording with organization for all non-welcome emails
  if (templateName !== 'organization_welcome') {
    footerText = footerText.replace(/administrator/gi, 'organization');
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${config.title}</title>
    </head>
    <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
      <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #2563eb; margin: 0;">Maxpine CRM</h1>
        </div>
        
        <h2 style="color: ${config.borderColor}; margin-bottom: 20px;">${config.heading}</h2>
        
        <p style="color: #374151; line-height: 1.6;">${greeting}</p>
        ${introText !== (data.body as string || '') ? `<p style="color: #374151; line-height: 1.6;">${introText}</p>` : ''}
        
        <div style="background-color: ${config.bgColor}; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid ${config.borderColor};">
          <h3 style="color: #1f2937; margin-top: 0;">${data.title as string || config.heading}</h3>
          ${data.body ? `<p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body}</p>` : ''}
          ${templateName === 'lead_assigned' ? (() => {
            // Render a tailored metadata block for lead assignment emails
            const leadName = metadata.lead_name || data.title || '';
            const leadPhone = metadata.lead_phone || '';
            const assignedBy = metadata.assigned_by || metadata.created_by || '';
            const assignedTo = (data.user_name as string) || metadata.assigned_to || '';
            const orgName = metadata.organization_name || '';
            const assignedAt = metadata.assignment_timestamp || metadata.assigned_timestamp || '';

            return `
              ${leadName ? `<p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Lead Name:</strong> ${leadName}</p>` : ''}
              ${leadPhone ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Lead Phone:</strong> ${leadPhone}</p>` : ''}
              ${assignedBy ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Assigned By:</strong> ${assignedBy}</p>` : ''}
              ${assignedTo ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Assigned To:</strong> ${assignedTo}</p>` : ''}
              ${orgName ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Organization:</strong> ${orgName}</p>` : ''}
              ${assignedAt ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Assignment Timestamp:</strong> ${assignedAt}</p>` : ''}
            `;
          })() : metadataSection}
        </div>
        
        ${welcomeSection}
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${baseUrl}${config.linkPath}" style="background-color: ${config.buttonColor}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">${config.buttonText}</a>
        </div>
        
        <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; margin-top: 30px;">
          <p style="color: #6b7280; font-size: 14px; margin: 0;">
            ${footerText}
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
}

export function generateTextFromHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}