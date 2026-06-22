import { supabase } from '../config/database.js';
import { HierarchyService } from '../authorization/HierarchyService.js';

async function checkManager() {
  // Find Akhilesh or any managers
  const { data: users, error: userErr } = await supabase
    .from('users')
    .select('id, name, email, role, organization_id, parent_id, permissions');
  
  if (userErr) {
    console.error('Error fetching users:', userErr);
    return;
  }
  
  console.log('--- ALL USERS ---');
  console.log(users);

  const akhilesh = users?.find(u => u.name?.toLowerCase().includes('akhilesh') || u.email?.toLowerCase().includes('akhilesh'));
  if (!akhilesh) {
    console.log('Akhilesh not found');
    return;
  }

  console.log('\n--- Akhilesh Profile ---', akhilesh);

  // Get descendants
  let descendants: string[] = [];
  if (akhilesh.organization_id) {
    descendants = await HierarchyService.getDescendantUserIds(akhilesh.organization_id, akhilesh.id);
  } else {
    const { data: legacyDescendants } = await supabase
      .from('users')
      .select('id')
      .eq('parent_id', akhilesh.id);
    descendants = (legacyDescendants || []).map((u) => u.id);
  }
  console.log('\n--- Descendants ---', descendants);

  const allUserIds = [akhilesh.id, ...descendants];

  // Get project assignments
  const { data: assignments, error: assignErr } = await supabase
    .from('project_agents')
    .select('*')
    .in('agent_id', allUserIds);

  if (assignErr) {
    console.error('Error fetching project assignments:', assignErr);
  } else {
    console.log('\n--- Project Agent Assignments ---', assignments);
  }

  // Get plots
  const { data: plots, error: plotErr } = await supabase
    .from('plots')
    .select('id, plot_number, status, project_id, hold_by, sold_by')
    .limit(20);

  if (plotErr) {
    console.error('Error fetching plots:', plotErr);
  } else {
    console.log('\n--- Sample Plots ---', plots);
  }

  // Count plots per status in database
  const { data: plotCounts, error: countErr } = await supabase
    .from('plots')
    .select('status, project_id');
  if (countErr) {
    console.error('Error counting plots:', countErr);
  } else {
    console.log('\n--- Plot count by status and project ---');
    const counts: Record<string, number> = {};
    plotCounts?.forEach(p => {
      const key = `${p.project_id} - ${p.status}`;
      counts[key] = (counts[key] || 0) + 1;
    });
    console.log(counts);
  }
}

checkManager();
