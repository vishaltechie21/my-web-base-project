import { supabase } from '../config/database.js';

async function listUsers() {
  const { data, error } = await supabase.from('users').select('id, name, email, role');
  if (error) {
    console.error('Error fetching users:', error);
    return;
  }
  console.log('--- USERS ---');
  console.log(JSON.stringify(data, null, 2));
}

listUsers();
