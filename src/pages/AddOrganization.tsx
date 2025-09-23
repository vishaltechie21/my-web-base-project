import { useState } from 'react'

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

export default function AddOrganization() {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [superAdmin, setSuperAdmin] = useState<SuperAdminForm>({ name: '', email: '', password: '' })
  const [subAdmins, setSubAdmins] = useState<SubAdminPlan[]>([])
  const [submitting, setSubmitting] = useState(false)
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
    try {
      const res = await fetch('/functions/v1/create_org_bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          superAdmin,
          subAdmins: subAdmins.map(({ id, ...rest }) => (void id, rest)),
        }),
      })
      if (!res.ok) throw new Error((await res.json()).error ?? 'Failed to create organization')
      setStep(1)
      setSuperAdmin({ name: '', email: '', password: '' })
      setSubAdmins([])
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
                Review
              </button>
            </div>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="mt-4 rounded-xl border bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-700">Review</h2>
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
            <button className="rounded-lg border px-3 py-2" onClick={handleSubmit} disabled={submitting}>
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
  return (
    <label className="block text-sm">
      <span className="text-slate-700">{label}</span>
      <input
        type="number"
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
        value={value}
        min={min}
        onChange={(e) => onChange(Number(e.target.value))}
        required
      />
    </label>
  )
}


