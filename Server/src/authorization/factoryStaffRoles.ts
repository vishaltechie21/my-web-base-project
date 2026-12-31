import { permissionsOfModule, type ModuleStaffRoles } from './moduleStaffRoles.js';

/** The jobs a factory login can be created for, and what each may do. */
export const FACTORY_STAFF: ModuleStaffRoles = {
  module: 'factory',
  moduleLabel: 'Factory',
  managerRole: 'factory_manager',
  roles: [
    {
      key: 'floor_supervisor',
      label: 'Floor Supervisor',
      description: 'Enters the work done at each stage. Sees no rates.',
      permissions: ['access_factory', 'manage_factory_production'],
    },
    {
      key: 'store_keeper',
      label: 'Store Keeper',
      description: 'Buys, receives, issues and counts material, and sends job work.',
      permissions: ['access_factory', 'manage_factory_store'],
    },
    {
      key: 'production_planner',
      label: 'Production Planner',
      description: 'Makes products, customer orders and work orders.',
      permissions: ['access_factory', 'manage_factory_orders'],
    },
    {
      key: 'dispatch_billing',
      label: 'Dispatch and Billing',
      description: 'Sends goods, takes returns and makes GST bills.',
      permissions: ['access_factory', 'manage_factory_dispatch'],
    },
    {
      key: 'wages_clerk',
      label: 'Wages Clerk',
      description: 'Sees what each worker earned, and closes and pays wages.',
      permissions: ['access_factory', 'manage_factory_wages'],
    },
    {
      key: 'factory_viewer',
      label: 'Factory Viewer',
      description: 'Only looks at stock and papers. Sees no rates.',
      permissions: ['access_factory'],
    },
    {
      key: 'factory_manager',
      label: 'Factory Manager',
      description: 'Does everything in the factory, including settings and staff logins.',
      permissions: permissionsOfModule('factory'),
    },
  ],
};
