import '../config/env.js';
import { supabase } from '../config/database.js';

async function checkOrgs() {
  const { data: orgUsers, error } = await supabase
    .from('users')
    .select('id, name, email, role, features, permissions')
    .eq('role', 'organization');

  if (error) {
    console.error('Error fetching organizations:', error);
    process.exit(1);
  }

  console.log('--- ORGANIZATIONS ENTITLEMENTS ---');
  orgUsers?.forEach(org => {
    console.log(`Org Name: ${org.name}`);
    console.log(`Org Email: ${org.email}`);
    console.log(`Org ID: ${org.id}`);
    console.log(`Features: ${JSON.stringify(org.features)}`);
    console.log(`Permissions Count: ${org.permissions?.length || 0}`);
    console.log(`Permissions: ${JSON.stringify(org.permissions)}`);
    console.log('-----------------------------------\n');
  });
}

checkOrgs();
