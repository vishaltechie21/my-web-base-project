import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://swnpdsbdfzitfvcmgbqv.supabase.co';
const SUPABASE_SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3bnBkc2JkZnppdGZ2Y21nYnF2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODYwNjQ0MiwiZXhwIjoyMDc0MTgyNDQyfQ.6-eiZNPSsZKJaLGFvNovRgeheWO9v0R0hDPPB_i4BFo';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

console.log('Checking FCM tokens in database...\n');

const { data: users, error } = await supabase
  .from('users')
  .select('id, email, name, fcm_token, token_active, last_token_refresh')
  .not('fcm_token', 'is', null);

if (error) {
  console.error('Error:', error);
} else {
  console.log(`Found ${users.length} users with FCM tokens:\n`);
  users.forEach((user, i) => {
    console.log(`${i + 1}. ${user.name} (${user.email})`);
    console.log(`   Token Active: ${user.token_active}`);
    console.log(`   Last Refresh: ${user.last_token_refresh || 'Never'}`);
    console.log(`   Token: ${user.fcm_token.substring(0, 50)}...`);
    console.log('');
  });
}
