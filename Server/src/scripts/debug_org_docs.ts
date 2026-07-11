import { supabase } from '../config/database.js';
import { HierarchyService } from '../authorization/HierarchyService.js';

async function main() {
  console.log('=== RUNNING BACKEND QUERY TEST ===');

  const orgId = '44b4924c-faa4-4e63-815d-13f359fbfc4e'; // Vishray Technology Product

  // 1. Get descendant IDs
  const descendants = await HierarchyService.getDescendantUserIds(orgId, orgId);
  console.log(`Descendant count: ${descendants.length}`);

  // 2. Run query with descendants array
  const query = supabase
    .from('hrms_documents')
    .select(`
      *,
      uploaded_by_user:users!hrms_documents_uploaded_by_fkey (id, name),
      user:users!hrms_documents_user_id_fkey (id, name, email, organization_id)
    `)
    .in('user_id', descendants);

  const { data, error } = await query;
  if (error) {
    console.error('Supabase Query Error:', error);
  } else {
    console.log(`Supabase Query Success. Found ${data?.length || 0} documents.`);
    if (data && data.length > 0) {
      console.log('Sample Document:', JSON.stringify(data[0], null, 2));
    }
  }
}

main().catch(console.error);
