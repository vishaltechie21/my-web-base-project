// deno-lint-ignore-file no-explicit-any
// Supabase Edge Function: create_org_bundle
// Creates a super admin, sub admins, and users as an atomic operation (best-effort).
// Security: Only an Administrator (role in public.users) can invoke this.

// @ts-ignore - Deno URL import; editor can't resolve types locally
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// Declare Deno global for TypeScript in non-Deno editors/linters
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const Deno: any

type InputPayload = {
  superAdmin: { name: string; email: string; password: string }
  subAdmins: Array<{ name: string; email: string; password: string; usersCount: number }>
}

type UserRow = {
  id: string
  role: 'administrator' | 'super_admin' | 'sub_admin' | 'user'
  parent_id: string | null
  organization_id: string | null
}

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

if (!supabaseUrl || !serviceRole) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
}

const adminClient = createClient(supabaseUrl, serviceRole, {
  auth: { persistSession: false },
})

export async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 })

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return new Response('Unauthorized', { status: 401 })

    const jwt = authHeader.replace('Bearer ', '')
    const supabase = createClient(supabaseUrl, serviceRole, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false },
    })

    const { data: userRes } = await supabase.auth.getUser()
    const actorId = userRes.user?.id
    if (!actorId) return new Response('Unauthorized', { status: 401 })

    // Load actor profile to enforce role=administrator
    const { data: actorRows, error: actorErr } = await adminClient
      .from('users')
      .select('id, role')
      .eq('id', actorId)
      .limit(1)

    if (actorErr) return json({ error: actorErr.message }, 500)
    const actor = (actorRows?.[0] as UserRow | undefined) ?? null
    if (!actor || actor.role !== 'administrator') return json({ error: 'Forbidden' }, 403)

    const body = (await req.json()) as unknown
    const parsed = parseBody(body)
    if (!parsed.ok) return json({ error: parsed.error }, 400)

    const { superAdmin, subAdmins } = parsed.value

    // 1) Create Super Admin auth user
    const { data: createdSA, error: createSAErr } = await adminClient.auth.admin.createUser({
      email: superAdmin.email,
      password: superAdmin.password,
      email_confirm: true,
      user_metadata: { name: superAdmin.name, role: 'super_admin' },
    })
    if (createSAErr) return json({ error: createSAErr.message }, 400)
    const superAdminId = createdSA.user?.id
    if (!superAdminId) return json({ error: 'Failed to create super admin' }, 400)

    // 2) Upsert Super Admin profile with organization_id set to itself
    const { error: upsertSAErr } = await adminClient.from('users').upsert({
      id: superAdminId,
      name: superAdmin.name,
      email: superAdmin.email,
      role: 'super_admin',
      parent_id: actorId,
      organization_id: superAdminId,
      status: 'active',
    })
    if (upsertSAErr) return json({ error: upsertSAErr.message }, 400)

    // 3) Create Sub Admins and Users
    const createdSubs: Array<{ id: string; email: string; name: string; usersCreated: number }> = []
    for (const plan of subAdmins) {
      const { data: createdSub, error: createSubErr } = await adminClient.auth.admin.createUser({
        email: plan.email,
        password: plan.password,
        email_confirm: true,
        user_metadata: { name: plan.name, role: 'sub_admin' },
      })
      if (createSubErr) return json({ error: createSubErr.message }, 400)
      const subId = createdSub.user?.id
      if (!subId) return json({ error: 'Failed to create sub admin' }, 400)

      const { error: upsertSubErr } = await adminClient.from('users').upsert({
        id: subId,
        name: plan.name,
        email: plan.email,
        role: 'sub_admin',
        parent_id: superAdminId,
        organization_id: superAdminId,
        status: 'active',
      })
      if (upsertSubErr) return json({ error: upsertSubErr.message }, 400)

      // Create N users under sub admin (placeholder credential scheme)
      let usersCreated = 0
      for (let i = 0; i < plan.usersCount; i++) {
        const uEmail = autoUserEmail(plan.email, i)
        const uPass = autoTempPassword()
        const uName = `${plan.name} User ${i + 1}`
        const { data: createdU, error: createUErr } = await adminClient.auth.admin.createUser({
          email: uEmail,
          password: uPass,
          email_confirm: true,
          user_metadata: { name: uName, role: 'user' },
        })
        if (createUErr) return json({ error: createUErr.message }, 400)
        const uid = createdU.user?.id
        if (!uid) return json({ error: 'Failed to create user' }, 400)
        const { error: upsertUErr } = await adminClient.from('users').upsert({
          id: uid,
          name: uName,
          email: uEmail,
          role: 'user',
          parent_id: subId,
          organization_id: superAdminId,
          status: 'active',
        })
        if (upsertUErr) return json({ error: upsertUErr.message }, 400)
        usersCreated++
      }

      createdSubs.push({ id: subId, email: plan.email, name: plan.name, usersCreated })
    }

    // 4) Audit log
    await adminClient.from('audit_logs').insert({
      actor_user_id: actorId,
      action: 'create_org_bundle',
      entity: 'organization',
      entity_id: superAdminId,
      payload: { superAdmin: { email: superAdmin.email }, subAdmins: createdSubs.map(s => ({ email: s.email, usersCreated: s.usersCreated })) },
    })

    return json({ ok: true, superAdminId, subAdmins: createdSubs })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unexpected error'
    return json({ error: msg }, 500)
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

function parseBody(body: unknown): { ok: true; value: InputPayload } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid body' }
  const b = body as any
  if (!b.superAdmin || !b.subAdmins) return { ok: false, error: 'Missing fields' }
  const sa = b.superAdmin
  if (typeof sa.name !== 'string' || typeof sa.email !== 'string' || typeof sa.password !== 'string') return { ok: false, error: 'Invalid superAdmin' }
  if (!Array.isArray(b.subAdmins)) return { ok: false, error: 'Invalid subAdmins' }
  for (const s of b.subAdmins) {
    if (typeof s.name !== 'string' || typeof s.email !== 'string' || typeof s.password !== 'string') return { ok: false, error: 'Invalid subAdmin' }
    if (typeof s.usersCount !== 'number' || s.usersCount < 0) return { ok: false, error: 'Invalid usersCount' }
  }
  return { ok: true, value: { superAdmin: sa, subAdmins: b.subAdmins } }
}

function autoUserEmail(baseEmail: string, idx: number): string {
  const [name, domain] = baseEmail.split('@')
  return `${name}+user${idx + 1}@${domain}`
}

function autoTempPassword(): string {
  return `Temp#${Math.random().toString(36).slice(2, 8)}A1!`
}

// Standard Supabase Edge entrypoint
Deno.serve(handler)