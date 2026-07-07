import { supabase } from '../config/database.js';

async function checkPlatforms() {
  console.log('🔍 Querying calling_platforms table...');
  const { data, error } = await supabase
    .from('calling_platforms')
    .select('*');

  if (error) {
    console.error('❌ Error querying database:', error);
    return;
  }

  if (!data || data.length === 0) {
    console.log('⚠️ No platform configurations found in calling_platforms table!');
    return;
  }

  console.log(`📋 Found ${data.length} configurations:`);
  data.forEach((row, index) => {
    console.log(`\n--- Config #${index + 1} ---`);
    console.log(`ID:              ${row.id}`);
    console.log(`Org ID:          ${row.organization_id}`);
    console.log(`Platform Name:   ${row.platform_name}`);
    console.log(`Provider:        ${row.provider}`);
    console.log(`Status:          ${row.status}`);
    console.log(`API Token:       ${row.api_token ? (row.api_token.substring(0, 10) + '...' + row.api_token.slice(-10)) : 'None'}`);
    console.log(`Webhook Secret:  ${row.webhook_secret}`);
    console.log(`Webhook URL:     ${row.webhook_url}`);
  });
}

checkPlatforms();
