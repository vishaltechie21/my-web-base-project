// Script to check if migration 040_add_callerdesk_support.sql has been run
// This checks if the required columns exist in the database

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: join(__dirname, '../.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Error: Missing Supabase credentials in .env file');
  console.error('Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkMigrationStatus() {
  console.log('🔍 Checking migration status for 040_add_callerdesk_support.sql...\n');

  try {
    // Check if calling_platform column exists in organization_tata_tele_config
    console.log('1. Checking organization_tata_tele_config table...');
    try {
      const { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('calling_platform, integration_key, login_id')
        .limit(1);

      if (error) {
        if (error.code === 'PGRST205' || error.message?.includes('calling_platform')) {
          console.log('   ❌ calling_platform column: NOT FOUND');
          console.log('   ❌ Migration 040 has NOT been run');
        } else {
          console.log('   ⚠️  Error checking column:', error.message);
        }
      } else {
        console.log('   ✅ calling_platform column: EXISTS');
        console.log('   ✅ integration_key column: EXISTS');
        console.log('   ✅ login_id column: EXISTS');
      }
    } catch (err) {
      console.log('   ❌ Error:', err.message);
    }

    // Check if calling_platform column exists in call_logs
    console.log('\n2. Checking call_logs table...');
    try {
      const { data, error } = await supabase
        .from('call_logs')
        .select('calling_platform, tata_agent_id, tata_agent_name, tata_agent_number')
        .limit(1);

      if (error) {
        if (error.code === 'PGRST205' || error.message?.includes('calling_platform')) {
          console.log('   ❌ calling_platform column: NOT FOUND');
          console.log('   ❌ Migration 040 has NOT been run');
        } else {
          console.log('   ⚠️  Error checking column:', error.message);
        }
      } else {
        console.log('   ✅ calling_platform column: EXISTS');
        console.log('   ✅ tata_agent_id column: EXISTS');
        console.log('   ✅ tata_agent_name column: EXISTS');
        console.log('   ✅ tata_agent_number column: EXISTS');
      }
    } catch (err) {
      console.log('   ❌ Error:', err.message);
    }

    // Check if indexes exist (this would require a different query)
    console.log('\n3. Summary:');
    console.log('   To check indexes, you may need to query the database directly.');
    console.log('   Run: SELECT indexname FROM pg_indexes WHERE tablename = \'organization_tata_tele_config\';');

    console.log('\n📋 To run the migration:');
    console.log('   Development: npm run db:push:dev');
    console.log('   Production:  npm run db:push:prod');

  } catch (error) {
    console.error('❌ Error checking migration status:', error);
  }
}

checkMigrationStatus();

