import { useState } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import { hashPassword, generateTempPassword } from '../utils/hash'
import type { Database } from '../../supabase/types/database.types'

type SuperAdminForm = {
  name: string
  email: string
  password: string
}

type SubAdminPlan = {
  id: string
  name: string
  email: string
  password: string
  usersCount: number
}

type PlannedUser = {
  id: string
  subAdminId: string
  name: string
  email: string
  password?: string
}

export default function AddOrganization() {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [superAdmin, setSuperAdmin] = useState<SuperAdminForm>({ name: '', email: '', password: '' })
  const [subAdmins, setSubAdmins] = useState<SubAdminPlan[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [responseMsg, setResponseMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [actorRole, setActorRole] = useState<Database['public']['Enums']['crm_role'] | null>(null)
  const [createdSummary, setCreatedSummary] = useState<{ superAdminId: string; subAdmins: Array<{ email: string; usersCreated: number }> } | null>(null)
  const [plannedUsers, setPlannedUsers] = useState<PlannedUser[]>([])

  // Load current actor role; only Administrator can create bundles
  useState(() => {
    ;(async () => {
      const { data: userData } = await supabase.auth.getUser()
      const userId = userData.user?.id
      if (!userId) return setActorRole(null)
      const { data } = await supabase.from('users').select('role').eq('id', userId).single()
      setActorRole(data?.role ?? null)
    })()
  })
  const totalUsers = subAdmins.reduce((acc, s) => acc + s.usersCount, 0)

  function addSubAdminRow(): void {
    setSubAdmins((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: '',
        email: '',
        password: '',
        usersCount: 0,
      },
    ])
  }

  function removeSubAdminRow(id: string): void {
    setSubAdmins((prev) => prev.filter((s) => s.id !== id))
  }

  function canContinueFromStep1(): boolean {
    return superAdmin.name.trim().length > 1 && superAdmin.email.includes('@') && superAdmin.password.length >= 8
  }

  function canContinueFromStep2(): boolean {
    if (subAdmins.length === 0) return false
    return subAdmins.every((s) => s.name.trim().length > 1 && s.email.includes('@') && s.password.length >= 8 && s.usersCount >= 0)
  }

  async function handleSubmit(): Promise<void> {
    setSubmitting(true)
    setResponseMsg({ type: 'info', text: 'Creating organization…' })
    try {
      setCreatedSummary(null)
      // Direct DB inserts to public.users without auth users
      // 1) Insert Super Admin with pre-generated UUID and set organization_id to itself
      const superAdminId = crypto.randomUUID()
      const actorId = (await supabase.auth.getUser()).data.user?.id ?? null
      const { error: saErr } = await supabase
        .from('users')
        .insert({
          id: superAdminId,
          name: superAdmin.name,
          email: superAdmin.email,
          role: 'super_admin',
          parent_id: actorId,
          organization_id: superAdminId,
          status: 'active',
        })
      if (saErr) throw new Error(saErr.message)
      // update super admin with password hash
      {
        const saPlain = superAdmin.password || generateTempPassword()
        const saHash = await hashPassword(saPlain)
        await supabase.from('users').update({ password_hash: saHash }).eq('id', superAdminId)
      }

      // 2) Create sub admins
      const createdSubs: Array<{ email: string; usersCreated: number }> = []
      for (const s of subAdmins) {
        const subId = crypto.randomUUID()
        const { error: subErr } = await supabase
          .from('users')
          .insert({
            id: subId,
            name: s.name,
            email: s.email,
            role: 'sub_admin',
            parent_id: superAdminId,
            organization_id: superAdminId,
            status: 'active',
          })
        if (subErr) throw new Error(subErr.message ?? 'Failed to create sub admin')
        // update sub admin with password hash
        {
          const subPlain = s.password || generateTempPassword()
          const subHash = await hashPassword(subPlain)
          await supabase.from('users').update({ password_hash: subHash }).eq('id', subId)
        }

        // 3) Create users under sub admin. Prefer explicit planned users; else fallback to usersCount
        let usersCreated = 0
        const explicit = plannedUsers.filter((u) => u.subAdminId === s.id)
        if (explicit.length > 0) {
          for (const u of explicit) {
            const { error: userErr } = await supabase.from('users').insert({
              id: crypto.randomUUID(),
              name: u.name,
              email: u.email,
              role: 'user',
              parent_id: subId,
              organization_id: superAdminId,
              status: 'active',
            })
            if (userErr) throw new Error(userErr.message)
            // update user with password hash
            {
              const plain = u.password && u.password.trim().length >= 6 ? u.password : generateTempPassword()
              const hash = await hashPassword(plain)
              await supabase.from('users').update({ password_hash: hash }).eq('email', u.email)
            }
            usersCreated++
          }
        } else {
          for (let i = 0; i < s.usersCount; i++) {
            const newUserId = crypto.randomUUID()
            const { error: userErr } = await supabase.from('users').insert({
              id: crypto.randomUUID(),
              name: `${s.name} User ${i + 1}`,
              email: `${s.email.split('@')[0]}+user${Date.now().toString().slice(-4)}${i + 1}@${s.email.split('@')[1]}`,
              role: 'user',
              parent_id: subId,
              organization_id: superAdminId,
              status: 'active',
            })
            if (userErr) throw new Error(userErr.message)
            // assign password
            {
              const plain = generateTempPassword()
              const hash = await hashPassword(plain)
              await supabase.from('users').update({ password_hash: hash }).eq('id', newUserId)
            }
            usersCreated++
          }
        }
        createdSubs.push({ email: s.email, usersCreated })
      }
      setCreatedSummary({ superAdminId, subAdmins: createdSubs })
      setResponseMsg({ type: 'success', text: 'Organization created successfully.' })
      setStep(1)
      setSuperAdmin({ name: '', email: '', password: '' })
      setSubAdmins([])
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.'
      setResponseMsg({ type: 'error', text: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl p-3 sm:p-4 lg:p-6">
      <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Add Organization</h1>

      <div className="mt-4 flex gap-2 text-sm">
        <StepBadge label="Super Admin" active={step === 1} done={step > 1} />
        <StepBadge label="Sub Admins & Users" active={step === 2} done={step > 2} />
        <StepBadge label="Review" active={step === 3} done={false} />
      </div>

      {step === 1 && (
        <section className="mt-4 rounded-xl border bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-700">Super Admin details</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField label="Name" value={superAdmin.name} onChange={(v) => setSuperAdmin((p) => ({ ...p, name: v }))} />
            <TextField type="email" label="Email" value={superAdmin.email} onChange={(v) => setSuperAdmin((p) => ({ ...p, email: v }))} />
            <TextField type="password" label="Temp password" value={superAdmin.password} onChange={(v) => setSuperAdmin((p) => ({ ...p, password: v }))} />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => setStep(2)} disabled={!canContinueFromStep1()}>
              Continue
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="mt-4 rounded-xl border bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Sub Admins & planned Users</h2>
            <button className="rounded-lg border px-3 py-2 text-sm" onClick={addSubAdminRow}>Add Sub Admin</button>
          </div>
          <div className="mt-4 space-y-4">
            {subAdmins.length === 0 && <div className="text-sm text-slate-600">No sub admins added yet.</div>}
            {subAdmins.map((s, idx) => (
              <div key={s.id} className="rounded-lg border p-3">
                <div className="mb-2 text-xs font-medium text-slate-500">Sub Admin {idx + 1}</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <TextField label="Name" value={s.name} onChange={(v) => updateSubAdmin(s.id, { name: v })} />
                  <TextField type="email" label="Email" value={s.email} onChange={(v) => updateSubAdmin(s.id, { email: v })} />
                  <TextField type="password" label="Temp password" value={s.password} onChange={(v) => updateSubAdmin(s.id, { password: v })} />
                  <NumberField label="Users to create" value={s.usersCount} onChange={(n) => updateSubAdmin(s.id, { usersCount: n })} min={0} />
                </div>
                <PlannedUsersEditor desiredCount={s.usersCount} subId={s.id} onChange={(list) => setPlannedUsers((prev) => {
                  const others = prev.filter(u => u.subAdminId !== s.id)
                  return [...others, ...list]
                })} existing={plannedUsers.filter(u => u.subAdminId === s.id)} />
                <div className="mt-3 flex justify-end">
                  <button className="rounded-lg border px-3 py-1 text-sm text-red-700" onClick={() => removeSubAdminRow(s.id)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between text-sm">
            <div className="text-slate-600">Totals: {subAdmins.length} sub admins, {totalUsers} users</div>
            <div className="flex gap-2">
              <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => setStep(1)}>Back</button>
              <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => setStep(3)} disabled={!canContinueFromStep2()}>
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="mt-4 rounded-xl border bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-700">Confirm & Create</h2>
          {actorRole !== 'administrator' && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              Only an Administrator can create organizations.
            </div>
          )}
          {responseMsg && (
            <div className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
              responseMsg.type === 'success'
                ? 'border-green-200 bg-green-50 text-green-700'
                : responseMsg.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-slate-200 bg-white text-slate-700'
            }`}>
              {responseMsg.text}
            </div>
          )}
          {createdSummary && (
            <div className="mt-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              <div>Super Admin ID: {createdSummary.superAdminId}</div>
              <div className="mt-1">Sub Admins created: {createdSummary.subAdmins.length}</div>
              <ul className="mt-1 list-disc pl-5">
                {createdSummary.subAdmins.map((s, i) => (
                  <li key={i}>{s.email} — Users: {s.usersCreated}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border p-3">
              <div className="text-xs font-medium text-slate-500">Super Admin</div>
              <div className="mt-2 text-sm text-slate-800">{superAdmin.name} — {superAdmin.email}</div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs font-medium text-slate-500">Plan</div>
              <div className="mt-2 text-sm text-slate-800">{subAdmins.length} Sub Admins, {totalUsers} Users</div>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm">
            <button className="rounded-lg border px-3 py-2" onClick={() => setStep(2)}>Back</button>
            <button className="rounded-lg border px-3 py-2" onClick={handleSubmit} disabled={submitting || actorRole !== 'administrator'}>
              {submitting ? 'Creating…' : 'Create'}
            </button>
          </div>
        </section>
      )}
    </div>
  )

  function updateSubAdmin(id: string, patch: Partial<SubAdminPlan>): void {
    setSubAdmins((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }
}

function StepBadge({ label, active, done }: { label: string; active: boolean; done: boolean }) {
  return (
    <div className={`rounded-full border px-3 py-1 ${active ? 'border-blue-200 bg-blue-50 text-blue-700' : done ? 'border-green-200 bg-green-50 text-green-700' : 'border-slate-200 bg-white text-slate-700'}`}>
      {label}
    </div>
  )
}

function TextField({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: 'text' | 'email' | 'password' }) {
  return (
    <label className="block text-sm">
      <span className="text-slate-700">{label}</span>
      <input
        type={type}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
      />
    </label>
  )
}

function NumberField({ label, value, onChange, min = 0 }: { label: string; value: number; onChange: (n: number) => void; min?: number }) {
  const [text, setText] = useState<string>(String(value ?? ''))
  useState(() => {
    setText(String(value ?? ''))
  })
  function handleChange(raw: string): void {
    setText(raw)
    const parsed = raw.trim() === '' ? NaN : Number(raw)
    if (!Number.isNaN(parsed) && parsed >= (min ?? 0)) onChange(parsed)
  }
  function handleBlur(): void {
    const parsed = text.trim() === '' ? (min ?? 0) : Math.max(Number(text), min ?? 0)
    setText(String(parsed))
    onChange(parsed)
  }
  return (
    <label className="block text-sm">
      <span className="text-slate-700">{label}</span>
      <input
        type="number"
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
        value={text}
        min={min}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
      />
    </label>
  )
}

function PlannedUsersEditor({ subId, existing, onChange, desiredCount = 0 }: { subId: string; existing: PlannedUser[]; onChange: (list: PlannedUser[]) => void; desiredCount?: number }) {
  useState(() => {
    const rows = existing ?? []
    const filled = rows.filter((r) => (r.name?.trim() || r.email?.trim()))
    const blanks = rows.filter((r) => !(r.name?.trim() || r.email?.trim()))
    let target = [...filled, ...blanks]
    if (desiredCount > target.length) {
      const toAdd = desiredCount - target.length
      for (let i = 0; i < toAdd; i++) {
        target.push({ id: crypto.randomUUID(), subAdminId: subId, name: '', email: '', password: '' })
      }
      if (toAdd > 0) onChange(target)
    } else if (desiredCount < target.length) {
      let diff = target.length - desiredCount
      for (let i = target.length - 1; i >= 0 && diff > 0; i--) {
        const r = target[i]
        if (!(r.name?.trim() || r.email?.trim())) {
          target.splice(i, 1)
          diff--
        }
      }
      if (target.length !== rows.length) onChange(target)
    }
  })
  function addUserRow(): void {
    onChange([...(existing ?? []), { id: crypto.randomUUID(), subAdminId: subId, name: '', email: '', password: '' }])
  }
  function removeRow(id: string): void {
    onChange((existing ?? []).filter((u) => u.id !== id))
  }
  function updateRow(id: string, patch: Partial<PlannedUser>): void {
    onChange((existing ?? []).map((u) => (u.id === id ? { ...u, ...patch } : u)))
  }

  return (
    <div className="mt-3 rounded-lg border p-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-slate-500">Planned Users (optional)</div>
        <button type="button" className="rounded border px-2 py-1 text-xs" onClick={addUserRow}>Add User</button>
      </div>
      {(existing ?? []).length === 0 ? (
        <div className="mt-2 text-xs text-slate-500">No explicit users. We will auto-generate based on "Users to create".</div>
      ) : (
        <div className="mt-2 space-y-2">
          {existing.map((u, i) => (
            <div key={u.id} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <TextField label={`User ${i + 1} Name`} value={u.name} onChange={(v) => updateRow(u.id, { name: v })} />
              <TextField label={`User ${i + 1} Email`} type="email" value={u.email} onChange={(v) => updateRow(u.id, { email: v })} />
              <TextField label={`User ${i + 1} Temp password`} type="password" value={u.password ?? ''} onChange={(v) => updateRow(u.id, { password: v })} />
              <div className="flex items-end">
                <button type="button" className="rounded border px-2 py-1 text-xs text-red-700" onClick={() => removeRow(u.id)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}


