import type { ModuleCategory } from '../types/subscription.js';

export interface DefaultSubscriptionPlanDefinition {
  readonly name: string;
  readonly slug: string;
  readonly description: string;
  readonly included_modules: readonly string[];
  readonly max_users: number;
  readonly display_order: number;
}

export interface DefaultSubscriptionAddonDefinition {
  readonly module_key: string;
  readonly display_name: string;
  readonly description: string;
  readonly icon: string;
  readonly category: ModuleCategory;
}

export const DEFAULT_SUBSCRIPTION_PLAN_TEMPLATES = [
  {
    name: 'Starter',
    slug: 'starter',
    description: 'Core CRM for small teams: leads, deals, tasks, analytics, and support.',
    included_modules: ['leads', 'deals', 'tasks', 'analytics', 'support_tickets'],
    max_users: 0,
    display_order: 10,
  },
  {
    name: 'Professional',
    slug: 'professional',
    description: 'CRM plus HRMS essentials for growing sales and people teams.',
    included_modules: [
      'leads',
      'deals',
      'tasks',
      'analytics',
      'support_tickets',
      'calling',
      'assignment_rules',
      'team_management',
      'hrms_employees',
      'hrms_attendance',
      'hrms_leaves',
      'hrms_departments',
    ],
    max_users: 0,
    display_order: 20,
  },
  {
    name: 'Enterprise',
    slug: 'enterprise',
    description: 'Complete CRM, HRMS, inventory, messaging, integrations, and payroll suite.',
    included_modules: [
      'leads',
      'deals',
      'tasks',
      'analytics',
      'support_tickets',
      'calling',
      'assignment_rules',
      'team_management',
      'hrms_employees',
      'hrms_attendance',
      'hrms_leaves',
      'hrms_departments',
      'units',
      'live_messages',
      'integrations',
      'hrms_performance',
      'hrms_appraisal',
      'hrms_documents',
      'hrms_tasks',
      'hrms_recruitment',
      'hrms_onboarding',
      'hrms_payroll',
    ],
    max_users: 0,
    display_order: 30,
  },
  {
    // Not 'hospital': catalog keys are unique across plans and add-ons.
    name: 'Hospital Only',
    slug: 'hospital-only',
    description: 'Hospital module only: patients, appointments, admissions, laboratory, pharmacy and billing.',
    included_modules: ['hospital'],
    max_users: 0,
    display_order: 40,
  },
  {
    // Not 'factory', for the same reason.
    name: 'Factory Only',
    slug: 'factory-only',
    description: 'Factory module only: materials, production, job work, wages, dispatch and GST bills.',
    included_modules: ['factory'],
    max_users: 0,
    display_order: 50,
  },
] satisfies readonly DefaultSubscriptionPlanDefinition[];

export const DEFAULT_SUBSCRIPTION_ADDON_MODULES = [
  { module_key: 'leads', display_name: 'Lead Management', description: 'Manage and track all leads in the CRM.', icon: 'fas fa-chart-bar', category: 'crm' },
  { module_key: 'deals', display_name: 'Deals Pipeline', description: 'Track deals from qualification to conversion.', icon: 'fas fa-handshake', category: 'crm' },
  { module_key: 'calling', display_name: 'Calling', description: 'Calling integrations and call history.', icon: 'fas fa-phone', category: 'crm' },
  { module_key: 'tasks', display_name: 'Tasks', description: 'Create, assign, and track team tasks.', icon: 'fas fa-tasks', category: 'crm' },
  { module_key: 'analytics', display_name: 'Analytics', description: 'Reports and operational dashboards.', icon: 'fas fa-chart-line', category: 'crm' },
  { module_key: 'team_management', display_name: 'Team Management', description: 'Manage managers, agents, and team access.', icon: 'fas fa-users-cog', category: 'crm' },
  { module_key: 'assignment_rules', display_name: 'Assignment Rules', description: 'Automate lead assignment workflows.', icon: 'fas fa-sitemap', category: 'crm' },
  { module_key: 'units', display_name: 'Inventory Units', description: 'Manage projects, blocks, and unit inventory.', icon: 'fas fa-warehouse', category: 'crm' },
  { module_key: 'support_tickets', display_name: 'Support Tickets', description: 'Manage customer support tickets.', icon: 'fas fa-headset', category: 'crm' },
  { module_key: 'live_messages', display_name: 'Live Messages', description: 'Real-time WhatsApp lead conversations.', icon: 'fab fa-whatsapp', category: 'crm' },
  { module_key: 'hrms_employees', display_name: 'HRMS Employees', description: 'Employee database and profiles.', icon: 'fas fa-id-card', category: 'hrms' },
  { module_key: 'hrms_attendance', display_name: 'HRMS Attendance', description: 'Attendance tracking and schedules.', icon: 'fas fa-calendar-check', category: 'hrms' },
  { module_key: 'hrms_leaves', display_name: 'HRMS Leaves', description: 'Leave requests, balances, and approvals.', icon: 'fas fa-calendar-times', category: 'hrms' },
  { module_key: 'hrms_performance', display_name: 'HRMS Performance', description: 'KPIs, goals, and performance views.', icon: 'fas fa-chart-line', category: 'hrms' },
  { module_key: 'hrms_appraisal', display_name: 'HRMS Appraisal', description: 'Appraisal, promotion, and hike workflows.', icon: 'fas fa-award', category: 'hrms' },
  { module_key: 'hrms_documents', display_name: 'HRMS Documents', description: 'Employee document management.', icon: 'fas fa-folder-open', category: 'hrms' },
  { module_key: 'hrms_tasks', display_name: 'HRMS Tasks', description: 'HR task workflows and assignments.', icon: 'fas fa-list-check', category: 'hrms' },
  { module_key: 'hrms_recruitment', display_name: 'HRMS Recruitment', description: 'Recruitment pipeline and applications.', icon: 'fas fa-user-tie', category: 'hrms' },
  { module_key: 'hrms_onboarding', display_name: 'HRMS Onboarding', description: 'Onboarding and offboarding workflows.', icon: 'fas fa-user-plus', category: 'hrms' },
  { module_key: 'hrms_departments', display_name: 'HRMS Departments', description: 'Department and organization structure.', icon: 'fas fa-sitemap', category: 'hrms' },
  { module_key: 'hrms_payroll', display_name: 'HRMS Payroll', description: 'Payroll configuration and generation.', icon: 'fas fa-calculator', category: 'hrms' },
  // Filed under 'crm' because the table's category check allows only crm, hrms and integration.
  { module_key: 'hospital', display_name: 'Hospital Management', description: 'Patients, appointments, admissions, laboratory, pharmacy and hospital billing.', icon: 'fas fa-house-medical', category: 'crm' },
  { module_key: 'factory', display_name: 'Factory Management', description: 'Materials, production, job work, wages, dispatch and GST bills for a factory.', icon: 'fas fa-industry', category: 'crm' },
  { module_key: 'integrations', display_name: 'Integrations', description: 'Google Ads, Meta, Facebook, and platform integrations.', icon: 'fas fa-plug', category: 'integration' },
] satisfies readonly DefaultSubscriptionAddonDefinition[];
