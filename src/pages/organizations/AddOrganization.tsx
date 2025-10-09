import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { hashPassword, generateTempPassword } from '../../utils/hash'
import type { Database } from '../../../supabase/types/database.types'
import type { SuperAdminPermission } from '../../types/user'
import { getAvailablePermissions, PERMISSION_DESCRIPTIONS } from '../../utils/permissions'

type SuperAdminForm = {
  name: string
  email: string
  password: string
  permissions: SuperAdminPermission[]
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
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [superAdmin, setSuperAdmin] = useState<SuperAdminForm>({ 
    name: '', 
    email: '', 
    password: '', 
    permissions: [] 
  })
  const [subAdmins, setSubAdmins] = useState<SubAdminPlan[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [responseMsg, setResponseMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [actorRole, setActorRole] = useState<Database['public']['Enums']['crm_role'] | null>(null)
  const [createdSummary, setCreatedSummary] = useState<{ superAdminId: string; subAdmins: Array<{ email: string; usersCreated: number }> } | null>(null)
  const [plannedUsers, setPlannedUsers] = useState<PlannedUser[]>([])
  const [showAllPermissions, setShowAllPermissions] = useState(false)

  // Load current actor role; only Administrator can create bundles
  useEffect(() => {
    ;(async () => {
      // Get user session from localStorage (your custom auth system)
      const savedSession = localStorage.getItem('user_session')
      if (!savedSession) return setActorRole(null)
      
      try {
        const session = JSON.parse(savedSession)
        setActorRole(session.role ?? null)
      } catch (e) {
        console.error('Error parsing session:', e)
        setActorRole(null)
      }
    })()
  }, [])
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
    return superAdmin.permissions.length > 0
  }

  function canContinueFromStep3(): boolean {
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
      // Get actor ID from custom session
      const savedSession = localStorage.getItem('user_session')
      let actorId = null
      if (savedSession) {
        try {
          const session = JSON.parse(savedSession)
          actorId = session.user_id
        } catch (e) {
          console.error('Error parsing session:', e)
        }
      }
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
          permissions: superAdmin.permissions,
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
      setSuperAdmin({ name: '', email: '', password: '', permissions: [] })
      setSubAdmins([])
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.'
      setResponseMsg({ type: 'error', text: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
        {/* Header Section */}
        <div className="mb-8">
          <div className="flex items-center space-x-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-lg">
              <i className="fas fa-building text-2xl text-white"></i>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Add Organization</h1>
              <p className="mt-2 text-lg text-gray-600">Create a new organization with Super Admin and team structure</p>
            </div>
          </div>
        </div>

        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <StepIndicator step={1} currentStep={step} label="Super Admin" icon="fas fa-user-shield" />
              <div className="h-px w-16 bg-gray-300"></div>
              <StepIndicator step={2} currentStep={step} label="Permissions" icon="fas fa-shield-alt" />
              <div className="h-px w-16 bg-gray-300"></div>
              <StepIndicator step={3} currentStep={step} label="Team Structure" icon="fas fa-users" />
              <div className="h-px w-16 bg-gray-300"></div>
              <StepIndicator step={4} currentStep={step} label="Review" icon="fas fa-check-circle" />
            </div>
            <div className="text-sm text-gray-600">
              Step {step} of 4
            </div>
          </div>
        </div>

        {/* Error/Success Messages */}
        {responseMsg && (
          <div className={`mb-6 rounded-xl border p-4 shadow-sm ${
            responseMsg.type === 'success'
              ? 'border-green-200 bg-green-50'
              : responseMsg.type === 'error'
              ? 'border-red-200 bg-red-50'
              : 'border-blue-200 bg-blue-50'
          }`}>
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <i className={`fas ${
                  responseMsg.type === 'success' ? 'fa-check-circle text-green-400' :
                  responseMsg.type === 'error' ? 'fa-exclamation-triangle text-red-400' :
                  'fa-info-circle text-blue-400'
                }`}></i>
              </div>
              <div className="ml-3">
                <p className={`text-sm font-medium ${
                  responseMsg.type === 'success' ? 'text-green-800' :
                  responseMsg.type === 'error' ? 'text-red-800' :
                  'text-blue-800'
                }`}>
                  {responseMsg.text}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Success Summary */}
        {createdSummary && (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-6 shadow-sm">
            <div className="flex items-center mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-100">
                <i className="fas fa-check text-green-600 text-lg"></i>
              </div>
              <div className="ml-3">
                <h3 className="text-lg font-semibold text-green-800">Organization Created Successfully!</h3>
                <p className="text-sm text-green-600">Your new organization is ready to use</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-lg p-4">
                <div className="text-sm font-medium text-gray-600">Super Admin ID</div>
                <div className="font-mono text-sm text-gray-900">{createdSummary.superAdminId}</div>
              </div>
              <div className="bg-white rounded-lg p-4">
                <div className="text-sm font-medium text-gray-600">Sub Admins Created</div>
                <div className="text-lg font-semibold text-gray-900">{createdSummary.subAdmins.length}</div>
              </div>
            </div>
            <div className="mt-4">
              <div className="text-sm font-medium text-gray-600 mb-2">Sub Admin Details:</div>
              <div className="space-y-2">
                {createdSummary.subAdmins.map((s, i) => (
                  <div key={i} className="bg-white rounded-lg p-3 flex items-center justify-between">
                    <span className="text-sm text-gray-900">{s.email}</span>
                    <span className="text-sm font-semibold text-blue-600">{s.usersCreated} users</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step Content */}
        <div className="rounded-2xl bg-white p-8 shadow-lg ring-1 ring-gray-200">
          {step === 1 && (
            <div>
              <div className="flex items-center mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
                  <i className="fas fa-user-crown text-blue-600 text-xl"></i>
                </div>
                <div className="ml-4">
                  <h2 className="text-2xl font-bold text-gray-900">Super Admin Details</h2>
                  <p className="text-gray-600">This person will be the organization owner and have full control</p>
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-700">Organization Name</label>
                  <input
                    type="text"
                    placeholder="Enter organization name"
                    value={superAdmin.name}
                    onChange={(e) => setSuperAdmin((p) => ({ ...p, name: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-700">Email Address</label>
                  <input
                    type="email"
                    placeholder="admin@company.com"
                    value={superAdmin.email}
                    onChange={(e) => setSuperAdmin((p) => ({ ...p, email: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-700">Password</label>
                  <input
                    type="password"
                    placeholder="Set a secure password"
                    value={superAdmin.password}
                    onChange={(e) => setSuperAdmin((p) => ({ ...p, password: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                  />
                  <p className="text-xs text-gray-500">Minimum 8 characters required</p>
                </div>
              </div>
              
              <div className="mt-8 flex justify-end">
                <button 
                  onClick={() => setStep(2)} 
                  disabled={!canContinueFromStep1()}
                  className="px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
                >
                  <i className="fas fa-arrow-right mr-2"></i>
                  Continue to Permissions
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <div className="flex items-center mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
                  <i className="fas fa-shield-alt text-blue-600 text-xl"></i>
                </div>
                <div className="ml-4">
                  <h2 className="text-2xl font-bold text-gray-900">Super Admin Permissions</h2>
                  <p className="text-gray-600">Select which permissions to grant to this Super Admin</p>
                </div>
              </div>
              
              <div className="grid grid-cols-1 gap-4">
                {getAvailablePermissions().map((permission) => (
                  <div key={permission} className="group">
                    <label className="flex items-start space-x-4 p-4 rounded-xl border border-gray-200 hover:border-blue-300 hover:bg-blue-50 transition-all duration-200 cursor-pointer">
                      <div className="flex-shrink-0 mt-1">
                        <input
                          type="checkbox"
                          checked={superAdmin.permissions.includes(permission)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSuperAdmin(prev => ({
                                ...prev,
                                permissions: [...prev.permissions, permission]
                              }))
                            } else {
                              setSuperAdmin(prev => ({
                                ...prev,
                                permissions: prev.permissions.filter(p => p !== permission)
                              }))
                            }
                          }}
                          className="h-5 w-5 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <div className="text-sm font-semibold text-gray-900">
                            {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                          </div>
                          <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                            superAdmin.permissions.includes(permission)
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {superAdmin.permissions.includes(permission) ? 'Selected' : 'Not Selected'}
                          </div>
                        </div>
                        <div className="mt-1 text-sm text-gray-600">
                          {PERMISSION_DESCRIPTIONS[permission]}
                        </div>
                      </div>
                    </label>
                  </div>
                ))}
              </div>
              
              <div className="mt-8 flex justify-between">
                <button 
                  onClick={() => setStep(1)}
                  className="px-6 py-3 text-gray-700 bg-white border border-gray-300 font-semibold rounded-xl hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
                >
                  <i className="fas fa-arrow-left mr-2"></i>
                  Back
                </button>
                <button 
                  onClick={() => setStep(3)} 
                  disabled={!canContinueFromStep2()}
                  className="px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
                >
                  <i className="fas fa-arrow-right mr-2"></i>
                  Continue to Team Structure
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
                    <i className="fas fa-users text-blue-600 text-xl"></i>
                  </div>
                  <div className="ml-4">
                    <h2 className="text-2xl font-bold text-gray-900">Team Structure</h2>
                    <p className="text-gray-600">Create Sub Admins and plan your team hierarchy</p>
                  </div>
                </div>
                <button 
                  onClick={addSubAdminRow}
                  className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors duration-200 shadow-lg cursor-pointer"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Sub Admin
                </button>
              </div>
              
              <div className="space-y-6">
                {subAdmins.length === 0 && (
                  <div className="text-center py-12 bg-gray-50 rounded-xl">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-200 mx-auto mb-4">
                      <i className="fas fa-users text-gray-400 text-2xl"></i>
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">No Sub Admins Added Yet</h3>
                    <p className="text-gray-600 mb-4">Add Sub Admins to create your team structure</p>
                    <button 
                      onClick={addSubAdminRow}
                      className="px-6 py-3 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors duration-200 cursor-pointer"
                    >
                      <i className="fas fa-plus mr-2"></i>
                      Add First Sub Admin
                    </button>
                  </div>
                )}
                
                {subAdmins.map((s, idx) => (
                  <div key={s.id} className="rounded-xl border border-gray-200 p-6 bg-gray-50">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100">
                          <i className="fas fa-user-tie text-blue-600"></i>
                        </div>
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">Sub Admin {idx + 1}</h3>
                          <p className="text-sm text-gray-600">Team manager and user creator</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => removeSubAdminRow(s.id)}
                        className="px-3 py-2 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-700 transition-colors duration-200 cursor-pointer"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="space-y-2">
                        <label className="block text-sm font-semibold text-gray-700">Name</label>
                        <input
                          type="text"
                          placeholder="Sub admin name"
                          value={s.name}
                          onChange={(e) => updateSubAdmin(s.id, { name: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="block text-sm font-semibold text-gray-700">Email</label>
                        <input
                          type="email"
                          placeholder="sub@company.com"
                          value={s.email}
                          onChange={(e) => updateSubAdmin(s.id, { email: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="block text-sm font-semibold text-gray-700">Password</label>
                        <input
                          type="password"
                          placeholder="Password"
                          value={s.password}
                          onChange={(e) => updateSubAdmin(s.id, { password: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="block text-sm font-semibold text-gray-700">Users to Create</label>
                        <input
                          type="number"
                          min="0"
                          value={s.usersCount}
                          onChange={(e) => updateSubAdmin(s.id, { usersCount: parseInt(e.target.value) || 0 })}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                        />
                      </div>
                    </div>
                    
                    <PlannedUsersEditor 
                      desiredCount={s.usersCount} 
                      subId={s.id} 
                      onChange={(list) => setPlannedUsers((prev) => {
                        const others = prev.filter(u => u.subAdminId !== s.id)
                        return [...others, ...list]
                      })} 
                      existing={plannedUsers.filter(u => u.subAdminId === s.id)} 
                    />
                  </div>
                ))}
              </div>
              
              <div className="mt-8 flex items-center justify-between">
                <div className="text-sm text-gray-600">
                  <span className="font-semibold">{subAdmins.length}</span> Sub Admins, <span className="font-semibold">{totalUsers}</span> Users planned
                </div>
                <div className="flex space-x-3">
                  <button 
                    onClick={() => setStep(2)}
                    className="px-6 py-3 text-gray-700 bg-white border border-gray-300 font-semibold rounded-xl hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-arrow-left mr-2"></i>
                    Back
                  </button>
                  <button 
                    onClick={() => setStep(4)} 
                    disabled={!canContinueFromStep3()}
                    className="px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
                  >
                    <i className="fas fa-arrow-right mr-2"></i>
                    Review & Create
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <div className="flex items-center mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-100">
                  <i className="fas fa-check-circle text-green-600 text-xl"></i>
                </div>
                <div className="ml-4">
                  <h2 className="text-2xl font-bold text-gray-900">Review & Create Organization</h2>
                  <p className="text-gray-600">Review all details before creating the organization</p>
                </div>
              </div>
              
              {actorRole !== 'administrator' && (
                <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <i className="fas fa-exclamation-triangle text-red-400"></i>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-red-800">Access Denied</h3>
                      <p className="text-sm text-red-700">Only an Administrator can create organizations.</p>
                    </div>
                  </div>
                </div>
              )}
              
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                <div className="rounded-xl border border-gray-200 p-6 bg-blue-50">
                  <div className="flex items-center mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100">
                      <i className="fas fa-user-crown text-blue-600"></i>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-lg font-semibold text-gray-900">Super Admin</h3>
                      <p className="text-sm text-gray-600">Organization Owner</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-gray-900">{superAdmin.name}</div>
                    <div className="text-sm text-gray-600">{superAdmin.email}</div>
                  </div>
                </div>
                
                <div className="rounded-xl border border-gray-200 p-6 bg-green-50">
                  <div className="flex items-center mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-100">
                      <i className="fas fa-shield-alt text-green-600"></i>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-lg font-semibold text-gray-900">Permissions</h3>
                      <p className="text-sm text-gray-600">{superAdmin.permissions.length} granted</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {superAdmin.permissions
                      .slice(0, showAllPermissions ? undefined : 2)
                      .map((p, i) => (
                        <span key={i} className="inline-flex items-center px-2 py-1 rounded-md bg-green-100 text-green-800 text-xs font-medium">
                          {p.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </span>
                      ))}
                    {superAdmin.permissions.length > 2 && !showAllPermissions && (
                      <button
                        onClick={() => setShowAllPermissions(true)}
                        className="inline-flex items-center px-2 py-1 rounded-md bg-gray-100 text-gray-600 text-xs font-medium hover:bg-gray-200 transition-colors cursor-pointer"
                      >
                        +{superAdmin.permissions.length - 2} more
                      </button>
                    )}
                    {showAllPermissions && superAdmin.permissions.length > 2 && (
                      <button
                        onClick={() => setShowAllPermissions(false)}
                        className="inline-flex items-center px-2 py-1 rounded-md bg-gray-100 text-gray-600 text-xs font-medium hover:bg-gray-200 transition-colors cursor-pointer"
                      >
                        Show less
                      </button>
                    )}
                  </div>
                </div>
                
                <div className="rounded-xl border border-gray-200 p-6 bg-purple-50">
                  <div className="flex items-center mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100">
                      <i className="fas fa-users text-purple-600"></i>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-lg font-semibold text-gray-900">Team Structure</h3>
                      <p className="text-sm text-gray-600">Organization Plan</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-gray-900">{subAdmins.length} Sub Admins</div>
                    <div className="text-sm font-semibold text-gray-900">{totalUsers} Users</div>
                  </div>
                </div>
              </div>
              
              <div className="flex justify-between">
                <button 
                  onClick={() => setStep(3)}
                  className="px-6 py-3 text-gray-700 bg-white border border-gray-300 font-semibold rounded-xl hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
                >
                  <i className="fas fa-arrow-left mr-2"></i>
                  Back
                </button>
                <button 
                  onClick={handleSubmit} 
                  disabled={submitting || actorRole !== 'administrator'}
                  className="px-8 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white font-semibold rounded-xl hover:from-green-700 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Creating Organization...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check mr-2"></i>
                      Create Organization
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
    </div>
  )

  function updateSubAdmin(id: string, patch: Partial<SubAdminPlan>): void {
    setSubAdmins((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }
}

// Step Indicator Component
function StepIndicator({ step, currentStep, label, icon }: { step: number; currentStep: number; label: string; icon: string }) {
  const isActive = step === currentStep
  const isCompleted = step < currentStep
  
  return (
    <div className="flex items-center space-x-2">
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 ${
        isActive 
          ? 'bg-blue-600 text-white shadow-lg' 
          : isCompleted 
          ? 'bg-green-600 text-white' 
          : 'bg-gray-200 text-gray-500'
      }`}>
        <i className={`fas ${icon} text-sm`}></i>
      </div>
      <div className={`text-sm font-medium ${
        isActive ? 'text-blue-600' : isCompleted ? 'text-green-600' : 'text-gray-500'
      }`}>
        {label}
      </div>
    </div>
  )
}


function PlannedUsersEditor({ subId, existing, onChange, desiredCount = 0 }: { subId: string; existing: PlannedUser[]; onChange: (list: PlannedUser[]) => void; desiredCount?: number }) {
  useEffect(() => {
    const rows = existing ?? []
    const filled = rows.filter((r) => (r.name?.trim() || r.email?.trim()))
    const blanks = rows.filter((r) => !(r.name?.trim() || r.email?.trim()))
    const target = [...filled, ...blanks]
    const limit = Math.max(0, desiredCount)
    if (limit > target.length) {
      const toAdd = limit - target.length
      for (let i = 0; i < toAdd; i++) {
        target.push({ id: crypto.randomUUID(), subAdminId: subId, name: '', email: '', password: '' })
      }
      if (toAdd > 0) onChange(target)
    } else if (limit < target.length) {
      let diff = target.length - limit
      for (let i = target.length - 1; i >= 0 && diff > 0; i--) {
        const r = target[i]
        if (!(r.name?.trim() || r.email?.trim())) {
          target.splice(i, 1)
          diff--
        }
      }
      if (target.length !== rows.length) onChange(target)
    }
  }, [desiredCount, existing, onChange, subId])
  
  function addUserRow(): void {
    const limit = Math.max(0, desiredCount)
    const current = (existing ?? []).length
    if (current >= limit) return
    onChange([...(existing ?? []), { id: crypto.randomUUID(), subAdminId: subId, name: '', email: '', password: '' }])
  }
  
  function removeRow(id: string): void {
    onChange((existing ?? []).filter((u) => u.id !== id))
  }
  
  function updateRow(id: string, patch: Partial<PlannedUser>): void {
    onChange((existing ?? []).map((u) => (u.id === id ? { ...u, ...patch } : u)))
  }

  return (
    <div className="mt-4 rounded-xl border border-gray-200 p-4 bg-white">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-100">
            <i className="fas fa-user-plus text-purple-600 text-sm"></i>
          </div>
          <div>
            <div className="text-sm font-semibold text-gray-900">Planned Users</div>
            <div className="text-xs text-gray-600">Optional: Pre-create user accounts</div>
          </div>
        </div>
        <button 
          type="button" 
          className="px-3 py-2 bg-purple-600 text-white text-sm font-semibold rounded-lg hover:bg-purple-700 transition-colors duration-200 cursor-pointer"
          onClick={addUserRow}
        >
          <i className="fas fa-plus mr-1"></i>
          Add User
        </button>
      </div>
      
      {(existing ?? []).length === 0 ? (
        <div className="text-center py-8 bg-gray-50 rounded-lg">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-200 mx-auto mb-3">
            <i className="fas fa-users text-gray-400"></i>
          </div>
          <div className="text-sm font-medium text-gray-900 mb-1">No planned users added</div>
          <div className="text-xs text-gray-600">Add users to pre-create accounts for this Sub Admin</div>
        </div>
      ) : (
        <div className="space-y-3">
          {existing.map((u, i) => (
            <div key={u.id} className="rounded-lg border border-gray-200 p-4 bg-gray-50">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100">
                    <span className="text-xs font-semibold text-blue-600">{i + 1}</span>
                  </div>
                  <div className="text-sm font-semibold text-gray-900">User {i + 1}</div>
                </div>
                <button 
                  type="button" 
                  className="px-2 py-1 bg-red-600 text-white text-xs font-semibold rounded hover:bg-red-700 transition-colors duration-200 cursor-pointer"
                  onClick={() => removeRow(u.id)}
                >
                  <i className="fas fa-trash"></i>
                </button>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-gray-700">Name</label>
                  <input
                    type="text"
                    placeholder="Full name"
                    value={u.name}
                    onChange={(e) => updateRow(u.id, { name: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-gray-700">Email</label>
                  <input
                    type="email"
                    placeholder="user@company.com"
                    value={u.email}
                    onChange={(e) => updateRow(u.id, { email: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-gray-700">Password</label>
                  <input
                    type="password"
                    placeholder="Password"
                    value={u.password ?? ''}
                    onChange={(e) => updateRow(u.id, { password: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}


