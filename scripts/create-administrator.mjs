// Create an Administrator account in Supabase Auth and profile in public.users
// Usage (non-interactive):
// SUPABASE_URL=... SUPABASE_SERVICE_ROLE=... node scripts/create-administrator.mjs --email="admin@example.com" --password="StrongPass!" --name="Administrator"

import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

function parseArgs(argv) {
  const args = {}
  for (const arg of argv.slice(2)) {
    const match = arg.match(/^--([^=]+)=(.*)$/)
    if (match) args[match[1]] = match[2]
  }
  return args
}

async function main() {
  const { email, password, name } = parseArgs(process.argv)

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRole = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRole) {
    console.error('[create-admin] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE in env')
    process.exit(1)
  }
  if (!email || !password || !name) {
    console.error('[create-admin] Usage: --email=... --password=... --name=...')
    process.exit(1)
  }

  const admin = createClient(supabaseUrl, serviceRole)

  console.log('[create-admin] Creating auth user (email confirmed)...')
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, role: 'administrator' },
  })
  if (createError && createError.message?.includes('duplicate key')) {
    console.log('[create-admin] Auth user already exists, fetching...')
  } else if (createError) {
    console.error('[create-admin] Failed to create auth user:', createError.message)
    process.exit(1)
  }

  const userId = created?.user?.id
  let authUserId = userId
  if (!authUserId) {
    const { data: list, error: listErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 1, email })
    if (listErr || !list?.users?.length) {
      console.error('[create-admin] Could not resolve auth user id')
      process.exit(1)
    }
    authUserId = list.users[0].id
  }

  console.log('[create-admin] Upserting profile into public.users as administrator...')
  const { error: upsertError } = await admin
    .from('users')
    .upsert({ id: authUserId, name, email, role: 'administrator', status: 'active' }, { onConflict: 'id' })

  if (upsertError) {
    console.error('[create-admin] Failed to upsert profile:', upsertError.message)
    process.exit(1)
  }

  console.log('[create-admin] Administrator ready:', email)
}

main().catch((e) => {
  console.error('[create-admin] Unexpected error:', e?.message ?? e)
  process.exit(1)
})

