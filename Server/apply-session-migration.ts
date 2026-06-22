/**
 * Apply Session Activity Migration
 * 
 * This script applies the 073_add_last_activity_to_sessions.sql migration
 * to add the last_activity_at column needed for session expiry tracking.
 * 
 * Run with: tsx apply-session-migration.ts
 */

import { supabase } from './src/config/database.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function applyMigration() {
  console.log('🔧 Applying Session Activity Migration...\n');

  try {
    // Read the migration SQL file
    const migrationPath = join(__dirname, 'supabase', 'migrations', '073_add_last_activity_to_sessions.sql');
    console.log(`📄 Reading migration file: ${migrationPath}`);
    const migrationSQL = readFileSync(migrationPath, 'utf-8');

    console.log('\n📝 Migration SQL:');
    console.log('─'.repeat(80));
    console.log(migrationSQL);
    console.log('─'.repeat(80));
    console.log('\n⚠️  This will modify the user_sessions table.');
    console.log('   Press Ctrl+C to cancel, or wait 3 seconds to continue...\n');

    // Wait 3 seconds to allow user to cancel
    await new Promise(resolve => setTimeout(resolve, 3000));

    console.log('🚀 Executing migration...\n');

    // Execute the migration using raw SQL
    const { error } = await supabase.rpc('exec_sql', { sql: migrationSQL }).single();

    if (error) {
      console.error('❌ Migration failed:', error);

      // Try alternative: execute statements one by one
      console.log('\n🔄 Trying alternative approach: executing statements individually...\n');

      const statements = migrationSQL
        .split(';')
        .map(s => s.trim())
        .filter(s => s && !s.startsWith('--'));

      for (const statement of statements) {
        if (statement.includes('ADD COLUMN')) {
          console.log('📝 Adding last_activity_at column...');
          const { error: addError } = await supabase.rpc('exec_sql', { sql: statement + ';' });
          if (addError) console.error('   ⚠️  Error:', addError.message);
          else console.log('   ✅ Column added');
        }
        else if (statement.includes('CREATE INDEX')) {
          console.log('📝 Creating index...');
          const { error: indexError } = await supabase.rpc('exec_sql', { sql: statement + ';' });
          if (indexError) console.error('   ⚠️  Error:', indexError.message);
          else console.log('   ✅ Index created');
        }
        else if (statement.includes('UPDATE')) {
          console.log('📝 Updating existing sessions...');
          const { error: updateError } = await supabase.rpc('exec_sql', { sql: statement + ';' });
          if (updateError) console.error('   ⚠️  Error:', updateError.message);
          else console.log('   ✅ Sessions updated');
        }
        else if (statement.includes('COMMENT')) {
          console.log('📝 Adding column comment...');
          const { error: commentError } = await supabase.rpc('exec_sql', { sql: statement + ';' });
          if (commentError) console.error('   ⚠️  Error:', commentError.message);
          else console.log('   ✅ Comment added');
        }
      }

      console.log('\n⚠️  Note: Supabase client may not have permissions to execute raw SQL.');
      console.log('   You need to run this migration directly in the Supabase SQL Editor:\n');
      console.log('   1. Go to https://supabase.com/dashboard');
      console.log('   2. Select your project');
      console.log('   3. Go to SQL Editor');
      console.log('   4. Paste the migration SQL above');
      console.log('   5. Click "Run"\n');

      process.exit(1);
    }

    console.log('✅ Migration applied successfully!\n');

    // Verify the migration
    console.log('🔍 Verifying migration...');
    const { data: columns, error: verifyError } = await supabase
      .from('user_sessions')
      .select('*')
      .limit(1);

    if (verifyError) {
      console.error('❌ Verification failed:', verifyError);
      process.exit(1);
    }

    if (columns && columns.length > 0) {
      const firstRow = columns[0];
      if ('last_activity_at' in firstRow) {
        console.log('✅ last_activity_at column exists!');
        console.log(`   Sample value: ${firstRow.last_activity_at || 'NULL'}\n`);
      } else {
        console.log('❌ last_activity_at column NOT found!');
        console.log('   Available columns:', Object.keys(firstRow).join(', '));
        process.exit(1);
      }
    }

    console.log('🎉 Migration completed successfully!\n');
    console.log('   You can now restart the server to enable session expiry tracking.');

  } catch (error) {
    console.error('❌ Unexpected error:', error);
    process.exit(1);
  }
}

// Run the migration
applyMigration();
