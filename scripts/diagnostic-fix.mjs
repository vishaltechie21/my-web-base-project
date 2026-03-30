import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
dotenv.config({ path: path.join(__dirname, '..', '.env') })

async function fixConstraints() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing env vars')
    return
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey)

  console.log('Dropping feedback foreign key constraints...')
  
  // Using direct SQL execution via postgres extension if possible, 
  // but usually we need to run this on the DB. 
  // Since we can't easily run raw SQL from JS client without a function,
  // we will try to use a standard migration-like approach or suggest manual fix.
  
  console.log('NOTE: Since raw SQL requires a DB function or CLI access,')
  console.log('please run the following SQL in your Supabase SQL Editor:')
  console.log(`
    ALTER TABLE feedback DROP CONSTRAINT IF EXISTS feedback_sender_id_fkey;
    ALTER TABLE feedback DROP CONSTRAINT IF EXISTS feedback_recipient_id_fkey;
  `)
}

fixConstraints()
