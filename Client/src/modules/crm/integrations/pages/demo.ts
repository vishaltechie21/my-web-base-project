// WhatsApp Demo Chat workflow data for Vishray Group.
// These are real workflow-style steps: each step owns its message, buttons, delay, and routing.
import type { WhatsAppWorkflow, WhatsAppWorkflowStep } from '@crm/integrations/api/whatsappService';

const now = () => new Date().toISOString();

export const mockWorkflows: WhatsAppWorkflow[] = [
  {
    id: 'vishray-incoming-enquiry',
    name: 'Incoming Enquiry Qualification',
    trigger_type: 'direct_message',
    is_active: true,
    organization_id: 'vishray-org',
    created_at: now(),
    updated_at: now(),
    metadata: {
      action: 'run_workflow',
      source: 'whatsapp_sandbox',
      objective: 'Qualify a fresh inbound buyer and route them to project or visit flow',
    },
  },
  {
    id: 'vishray-project-discovery',
    name: 'Project Discovery Flow',
    trigger_type: 'direct_message',
    is_active: true,
    organization_id: 'vishray-org',
    created_at: now(),
    updated_at: now(),
    metadata: {
      action: 'run_workflow',
      source: 'whatsapp_sandbox',
      objective: 'Show project options and move the lead toward brochure or pricing',
    },
  },
  {
    id: 'vishray-price-list',
    name: 'Price List Collection Flow',
    trigger_type: 'direct_message',
    is_active: true,
    organization_id: 'vishray-org',
    created_at: now(),
    updated_at: now(),
    metadata: {
      action: 'run_workflow',
      source: 'whatsapp_sandbox',
      objective: 'Collect buyer preference before sending current pricing',
    },
  },
  {
    id: 'vishray-site-visit',
    name: 'Site Visit Booking Flow',
    trigger_type: 'direct_message',
    is_active: true,
    organization_id: 'vishray-org',
    created_at: now(),
    updated_at: now(),
    metadata: {
      action: 'run_workflow',
      source: 'whatsapp_sandbox',
      objective: 'Collect preferred visit timing and hand off to sales team',
    },
  },
  {
    id: 'vishray-new-lead-followup',
    name: 'New Lead Follow-up Flow',
    trigger_type: 'new_lead',
    is_active: true,
    organization_id: 'vishray-org',
    created_at: now(),
    updated_at: now(),
    metadata: {
      action: 'run_workflow',
      source: 'crm_new_lead',
      objective: 'Auto-follow-up when a new WhatsApp lead enters CRM',
    },
  },
];

export const mockSteps: Record<string, WhatsAppWorkflowStep[]> = {
  'vishray-incoming-enquiry': [
    {
      id: 'incoming-welcome',
      workflow_id: 'vishray-incoming-enquiry',
      template_name: 'workflow_message_welcome',
      delay_minutes: 0,
      step_order: 0,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'Namaste! 👋 Welcome to *Vishray Group*.\n\nWe help buyers explore premium residential plots, commercial properties and farmhouses near Noida International Airport / Jewar Airport.\n\nWhat would you like to do first?',
        buttons: [
          { type: 'QUICK_REPLY', text: 'View Projects', action: 'open_project_flow', next_workflow_id: 'vishray-project-discovery' },
          { type: 'QUICK_REPLY', text: 'Get Price List', action: 'open_price_flow', next_workflow_id: 'vishray-price-list' },
          { type: 'QUICK_REPLY', text: 'Book Site Visit', action: 'open_visit_flow', next_workflow_id: 'vishray-site-visit' },
        ],
      },
    },
  ],

  'vishray-project-discovery': [
    {
      id: 'project-catalog',
      workflow_id: 'vishray-project-discovery',
      template_name: 'workflow_message_project_catalog',
      delay_minutes: 0,
      step_order: 0,
      created_at: now(),
      updated_at: now(),
      metadata: {
        image_header_url: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=500',
        body: 'Here are the main Vishray project options you can explore:\n\n• *Anugrah Homes*\n• *Brij Vrinda*\n• *The Club Farm*\n• *Skyline Aero Homes*\n\nAll are positioned around land ownership, lifestyle and investment opportunities near the Jewar Airport growth corridor.',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Send Brochure', action: 'continue_workflow' },
          { type: 'QUICK_REPLY', text: 'Price List', action: 'open_price_flow', next_workflow_id: 'vishray-price-list' },
          { type: 'QUICK_REPLY', text: 'Site Visit', action: 'open_visit_flow', next_workflow_id: 'vishray-site-visit' },
        ],
      },
    },
    {
      id: 'brochure-capture',
      workflow_id: 'vishray-project-discovery',
      template_name: 'workflow_message_brochure_capture',
      delay_minutes: 0,
      step_order: 1,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'Sure. Please share:\n\n1. Your name\n2. Contact number\n3. Preferred project\n\nOur team will send the brochure and latest availability details.',
        completion_message: 'Brochure request captured for sales follow-up.',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Book Visit Instead', action: 'open_visit_flow', next_workflow_id: 'vishray-site-visit' },
          { type: 'QUICK_REPLY', text: 'End Chat', action: 'end_conversation' },
        ],
      },
    },
  ],

  'vishray-price-list': [
    {
      id: 'price-qualification',
      workflow_id: 'vishray-price-list',
      template_name: 'workflow_message_price_qualification',
      delay_minutes: 0,
      step_order: 0,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'Price depends on project, plot size and current inventory.\n\nTo send the right price list, please choose what you are looking for:',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Residential Plot', action: 'continue_workflow' },
          { type: 'QUICK_REPLY', text: 'Farmhouse', action: 'continue_workflow' },
          { type: 'QUICK_REPLY', text: 'Commercial Plot', action: 'continue_workflow' },
        ],
      },
    },
    {
      id: 'budget-capture',
      workflow_id: 'vishray-price-list',
      template_name: 'workflow_message_budget_capture',
      delay_minutes: 0,
      step_order: 1,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'Great. Please reply with your budget range and preferred plot size.\n\nExample: "Budget 25-35L, 100 sq yd".\n\nA Vishray advisor will share the latest price list and payment-plan options.',
        completion_message: 'Price-list request captured for sales follow-up.',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Book Site Visit', action: 'open_visit_flow', next_workflow_id: 'vishray-site-visit' },
          { type: 'PHONE_NUMBER', text: 'Call Now', phone_number: '+919115253545' },
        ],
      },
    },
  ],

  'vishray-site-visit': [
    {
      id: 'visit-preference',
      workflow_id: 'vishray-site-visit',
      template_name: 'workflow_message_visit_preference',
      delay_minutes: 0,
      step_order: 0,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'We can help schedule a site visit for Vishray projects.\n\nWhich day works better for you?',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Saturday', action: 'continue_workflow' },
          { type: 'QUICK_REPLY', text: 'Sunday', action: 'continue_workflow' },
          { type: 'QUICK_REPLY', text: 'Need Callback', action: 'continue_workflow' },
        ],
      },
    },
    {
      id: 'visit-contact-capture',
      workflow_id: 'vishray-site-visit',
      template_name: 'workflow_message_visit_contact',
      delay_minutes: 0,
      step_order: 1,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'Perfect. Please share your name, phone number and pickup city/location.\n\nOur relationship manager will confirm the slot and guide you with project options.',
        completion_message: 'Site visit request captured for sales follow-up.',
        buttons: [
          { type: 'PHONE_NUMBER', text: 'Call Now', phone_number: '+919115253545' },
          { type: 'QUICK_REPLY', text: 'End Chat', action: 'end_conversation' },
        ],
      },
    },
  ],

  'vishray-new-lead-followup': [
    {
      id: 'new-lead-first-touch',
      workflow_id: 'vishray-new-lead-followup',
      template_name: 'workflow_message_new_lead_first_touch',
      delay_minutes: 0,
      step_order: 0,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'Namaste! Thanks for showing interest in Vishray Group.\n\nAre you exploring plots near Jewar / Noida International Airport for self-use or investment?',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Self Use', action: 'continue_workflow' },
          { type: 'QUICK_REPLY', text: 'Investment', action: 'continue_workflow' },
          { type: 'QUICK_REPLY', text: 'Site Visit', action: 'open_visit_flow', next_workflow_id: 'vishray-site-visit' },
        ],
      },
    },
    {
      id: 'new-lead-second-touch',
      workflow_id: 'vishray-new-lead-followup',
      template_name: 'workflow_message_new_lead_second_touch',
      delay_minutes: 1,
      step_order: 1,
      created_at: now(),
      updated_at: now(),
      metadata: {
        body: 'Thanks. Please share your budget range and preferred project type.\n\nOur team will send matching options from Anugrah Homes, Brij Vrinda, The Club Farm or Skyline Aero Homes.',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Get Price List', action: 'open_price_flow', next_workflow_id: 'vishray-price-list' },
          { type: 'QUICK_REPLY', text: 'Book Site Visit', action: 'open_visit_flow', next_workflow_id: 'vishray-site-visit' },
        ],
      },
    },
  ],
};
