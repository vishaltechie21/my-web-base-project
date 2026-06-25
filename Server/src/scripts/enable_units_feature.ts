import '../config/env.js';
import { supabase } from '../config/database.js';
import { UserProvisioningService } from '../authorization/UserProvisioningService.js';

// All units (Inventory) permissions that need to be added to organization users
const UNITS_PERMISSIONS = [
  'module_access_inventory',
  'view_plot_available',
  'view_tooltip_available',
  'edit_unit_available',
  'edit_timeline_available',
  'view_plot_hold',
  'view_tooltip_hold',
  'edit_unit_hold',
  'edit_timeline_hold',
  'view_plot_strong_hold',
  'view_tooltip_strong_hold',
  'edit_unit_strong_hold',
  'edit_timeline_strong_hold',
  'view_plot_sold',
  'view_tooltip_sold',
  'edit_unit_sold',
  'edit_timeline_sold',
  'view_plot_registry',
  'view_tooltip_registry',
  'edit_unit_registry',
  'edit_timeline_registry',
  'view_plot_resell',
  'view_tooltip_resell',
  'edit_unit_resell',
  'edit_timeline_resell',
  'can_export_units',
  'access_units_table_view',
  'access_units_grid_view',
  'can_see_overdue_price',
  'can_add_projects',
  'can_edit_projects',
  'view_own_held_units',
  'view_own_strong_held_units',
  'view_own_booked_units',
  'change_unit_status_via_deal_stages',
  'access_all_org_agents_booked_by'
];

async function enableUnits() {
  console.log('Fetching organization users...');
  const { data: orgUsers, error: fetchError } = await supabase
    .from('users')
    .select('id, name, email, features, permissions')
    .eq('role', 'organization');

  if (fetchError || !orgUsers) {
    console.error('Error fetching organizations:', fetchError?.message);
    process.exit(1);
  }

  for (const org of orgUsers) {
    console.log(`Processing Org: ${org.name} (${org.email})...`);
    
    // 1. Ensure 'units' is in features array
    const currentFeatures = Array.isArray(org.features) ? org.features.map(String) : [];
    const updatedFeatures = currentFeatures.includes('units')
      ? currentFeatures
      : [...currentFeatures, 'units'];

    // 2. Ensure all units permissions are in permissions array
    const currentPermissions = Array.isArray(org.permissions) ? org.permissions.map(String) : [];
    const missingPermissions = UNITS_PERMISSIONS.filter(p => !currentPermissions.includes(p));
    
    const updatedPermissions = missingPermissions.length > 0
      ? [...currentPermissions, ...missingPermissions]
      : currentPermissions;

    if (currentFeatures.length !== updatedFeatures.length || currentPermissions.length !== updatedPermissions.length) {
      console.log(`Updating feature and permission arrays for ${org.name}...`);
      const { error: updateError } = await supabase
        .from('users')
        .update({
          features: updatedFeatures,
          permissions: updatedPermissions,
          updated_at: new Date().toISOString()
        })
        .eq('id', org.id);

      if (updateError) {
        console.error(`Error updating organization ${org.name}:`, updateError.message);
      } else {
        console.log(`Successfully updated ${org.name}!`);
      }
    } else {
      console.log(`Organization ${org.name} already has units feature and permissions enabled.`);
    }
  }

  // 3. Trigger a sync of all internal user profiles to propagate features/permissions
  console.log('\nRunning syncAuthorizationProfiles to update managers/agents/HR...');
  try {
    const result = await UserProvisioningService.syncAllInternalUsers({ dryRun: false, activateDual: true });
    console.log('Sync completed:');
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.errors.length > 0 ? 1 : 0);
  } catch (syncError) {
    console.error('Sync failed:', syncError);
    process.exit(1);
  }
}

enableUnits();
