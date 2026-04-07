import { supabase } from './custom-backend/src/config/database.js';

async function checkSchema() {
  const { data, error } = await supabase
    .from('ad_accounts')
    .select('*')
    .limit(1);
  
  if (error) {
    console.error('Error:', error);
  } else {
    console.log('Columns:', Object.keys(data[0] || {}));
  }
  process.exit(0);
}

checkSchema();
