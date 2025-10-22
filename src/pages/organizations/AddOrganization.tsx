import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { hashPassword, generateTempPassword } from '../../utils/hash'
import type { Database } from '../../../supabase/types/database.types'
import type { OrganizationPermission } from '../../types/user'
import { getAvailablePermissions, PERMISSION_DESCRIPTIONS } from '../../utils/permissions'

type OrganizationForm = {
  name: string
  email: string
  password: string
  permissions: OrganizationPermission[]
}

type MetaAdsAccount = {
  id: string
  accountName: string
  appId: string
  appSecret: string
  pageId: string
  pageToken: string
  description: string
  isActive: boolean
}

type ManagerPlan = {
  id: string
  name: string
  email: string
  password: string
  usersCount: number
}

type PlannedUser = {
  id: string
  managerId: string
  name: string
  email: string
  password?: string
}

export default function AddOrganization() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [organization, setOrganization] = useState<OrganizationForm>({
    name: '',
    email: '',
    password: '',
    permissions: []
  })
  const [metaAdsAccounts, setMetaAdsAccounts] = useState<MetaAdsAccount[]>([])
  const [showMetaAdsForm, setShowMetaAdsForm] = useState(false)
  const [editingAccount, setEditingAccount] = useState<MetaAdsAccount | null>(null)
  const [managers, setManagers] = useState<ManagerPlan[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [responseMsg, setResponseMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [actorRole, setActorRole] = useState<Database['public']['Enums']['crm_role'] | null>(null)
  const [createdSummary, setCreatedSummary] = useState<{ organizationId: string; managers: Array<{ email: string; usersCreated: number }> } | null>(null)
  const [plannedUsers, setPlannedUsers] = useState<PlannedUser[]>([])
  const [showAllPermissions, setShowAllPermissions] = useState(false)

  // Load current actor role; only Administrator can create bundles
  useEffect(() => {
    ; (async () => {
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
  const totalUsers = managers.reduce((acc, s) => acc + s.usersCount, 0)

  // Meta Ads Account Management Functions
  function addMetaAdsAccount(): void {
    const newAccount: MetaAdsAccount = {
      id: `account-${Date.now()}`,
      accountName: `Account ${metaAdsAccounts.length + 1}`,
      appId: '',
      appSecret: '',
      pageId: '',
      pageToken: '',
      description: '',
      isActive: true
    }
    setMetaAdsAccounts(prev => [...prev, newAccount])
  }

  function removeMetaAdsAccount(id: string): void {
    setMetaAdsAccounts(prev => prev.filter(account => account.id !== id))
  }

  function updateMetaAdsAccount(id: string, data: Partial<MetaAdsAccount>): void {
    setMetaAdsAccounts(prev => 
      prev.map(account => 
        account.id === id ? { ...account, ...data } : account
      )
    )
  }

  function toggleAccountActive(id: string): void {
    setMetaAdsAccounts(prev => 
      prev.map(account => 
        account.id === id ? { ...account, isActive: !account.isActive } : account
      )
    )
  }

  function editMetaAdsAccount(account: MetaAdsAccount): void {
    setEditingAccount(account)
    setShowMetaAdsForm(true)
  }

  function deleteMetaAdsAccount(id: string): void {
    setMetaAdsAccounts(prev => prev.filter(account => account.id !== id))
  }

  function addManagerRow(): void {
    setManagers((prev) => [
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

  function removeManagerRow(id: string): void {
    setManagers((prev) => prev.filter((s) => s.id !== id))
  }

  function canContinueFromStep1(): boolean {
    return organization.name.trim().length > 1 && organization.email.includes('@') && organization.password.length >= 8
  }

  function canContinueFromStep2(): boolean {
    return organization.permissions.length > 0
  }

  function canContinueFromStep3(): boolean {
    if (managers.length === 0) return false
    return managers.every((s) => s.name.trim().length > 1 && s.email.includes('@') && s.password.length >= 8 && s.usersCount >= 0)
  }

  async function handleSubmit(): Promise<void> {
    setSubmitting(true)
    setResponseMsg({ type: 'info', text: 'Creating organization…' })
    try {
      setCreatedSummary(null)
      // Direct DB inserts to public.users without auth users
      // 1) Insert Organization with pre-generated UUID and set organization_id to itself
      const organizationId = crypto.randomUUID()
      // Get actor ID from custom session
      const savedSession = localStorage.getItem('user_session')
      let actorId = null
      if (savedSession) {
        try {
          const session = JSON.parse(savedSession)
          actorId = session.user_id
          
          // Validate that the user is an administrator
          if (!actorId) {
            throw new Error('No user ID found in session')
          }
          
          if (session.role !== 'administrator') {
            throw new Error(`Only administrators can create organizations. Current role: ${session.role}`)
          }
          
          console.log('✅ Creating organization as administrator:', session.email)
          
        } catch (e) {
          console.error('Error parsing session:', e)
          throw new Error('Invalid session. Please log in as an administrator.')
        }
      } else {
        throw new Error('No user session found. Please log in as an administrator.')
      }
      // Debug logging
      console.log('🔍 Creating organization with:')
      console.log('- organizationId:', organizationId)
      console.log('- actorId (parent_id):', actorId)
      console.log('- organization.name:', organization.name)
      console.log('- organization.email:', organization.email)
      
      const { error: saErr } = await supabase
        .from('users')
        .insert({
          id: organizationId,
          name: organization.name,
          email: organization.email,
          role: 'organization',
          parent_id: actorId,
          organization_id: organizationId,
          status: 'active',
          permissions: organization.permissions,
        })
      if (saErr) {
        console.error('❌ Database error creating organization:', saErr)
        throw new Error(`Failed to create organization: ${saErr.message}`)
      }
      // update organization with password hash
      {
        const orgPlain = organization.password || generateTempPassword()
        const orgHash = await hashPassword(orgPlain)
        await supabase.from('users').update({ password_hash: orgHash }).eq('id', organizationId)
      }

      // 2) Create managers
      const createdManagers: Array<{ email: string; usersCreated: number }> = []
      for (const s of managers) {
        const subId = crypto.randomUUID()
        const { error: subErr } = await supabase
          .from('users')
          .insert({
            id: subId,
            name: s.name,
            email: s.email,
            role: 'manager',
            parent_id: organizationId,
            organization_id: organizationId,
            status: 'active',
          })
        if (subErr) {
          console.error('❌ Database error creating manager:', subErr)
          throw new Error(`Failed to create manager "${s.name}": ${subErr.message}`)
        }
        // update manager with password hash
        {
          const subPlain = s.password || generateTempPassword()
          const subHash = await hashPassword(subPlain)
          await supabase.from('users').update({ password_hash: subHash }).eq('id', subId)
        }

        // 3) Create users under manager. Prefer explicit planned users; else fallback to usersCount
        let usersCreated = 0
        const explicit = plannedUsers.filter((u) => u.managerId === s.id)
        if (explicit.length > 0) {
          for (const u of explicit) {
            const { error: userErr } = await supabase.from('users').insert({
              id: crypto.randomUUID(),
              name: u.name,
              email: u.email,
              role: 'agent',
              parent_id: subId,
              organization_id: organizationId,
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
              role: 'agent',
              parent_id: subId,
              organization_id: organizationId,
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
        createdManagers.push({ email: s.email, usersCreated })
      }
      setCreatedSummary({ organizationId, managers: createdManagers })
      setResponseMsg({ type: 'success', text: 'Organization created successfully.' })
      setStep(1)
      setOrganization({ name: '', email: '', password: '', permissions: [] })
      setManagers([])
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
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-primary shadow-lg">
            <i className="fas fa-building text-2xl text-white"></i>
          </div>
          <div>
            <h1 className="text-3xl font-bold text-neutral-800">Add Organization</h1>
            <p className="mt-2 text-lg text-neutral-500">Create a new organization with Organization and team structure</p>
          </div>
        </div>
      </div>

      {/* Progress Steps */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <StepIndicator step={1} currentStep={step} label="Organization" icon="fas fa-user-shield" />
            <div className="h-px w-16 bg-neutral-100"></div>
            <StepIndicator step={2} currentStep={step} label="Permissions" icon="fas fa-shield-alt" />
            <div className="h-px w-16 bg-neutral-100"></div>
            <StepIndicator step={3} currentStep={step} label="Team Structure" icon="fas fa-users" />
            <div className="h-px w-16 bg-neutral-100"></div>
            <StepIndicator step={4} currentStep={step} label="Review" icon="fas fa-check-circle" />
          </div>
          <div className="text-sm text-neutral-500">
            Step {step} of 4
          </div>
        </div>
      </div>

      {/* Error/Success Messages */}
      {responseMsg && (
        <div className={`mb-6 rounded-xl border p-4 shadow-sm ${responseMsg.type === 'success'
            ? 'border-success-light bg-success-light'
            : responseMsg.type === 'error'
              ? 'border-error-light bg-error-light'
              : 'border-primary-100 bg-primary-100'
          }`}>
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <i className={`fas ${responseMsg.type === 'success' ? 'fa-check-circle text-success' :
                  responseMsg.type === 'error' ? 'fa-exclamation-triangle text-error' :
                    'fa-info-circle text-primary'
                }`}></i>
            </div>
            <div className="ml-3">
              <p className={`text-sm font-medium ${responseMsg.type === 'success' ? 'text-success-dark' :
                  responseMsg.type === 'error' ? 'text-error-dark' :
                    'text-primary-dark'
                }`}>
                {responseMsg.text}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Success Summary */}
      {createdSummary && (
        <div className="mb-6 rounded-xl border border-success-light bg-success-light p-6 shadow-sm">
          <div className="flex items-center mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success-light">
              <i className="fas fa-check text-success text-lg"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-semibold text-success-dark">Organization Created Successfully!</h3>
              <p className="text-sm text-success">Your new organization is ready to use</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-lg p-4">
              <div className="text-sm font-medium text-neutral-500">Organization ID</div>
              <div className="font-mono text-sm text-neutral-800">{createdSummary.organizationId}</div>
            </div>
            <div className="bg-white rounded-lg p-4">
              <div className="text-sm font-medium text-neutral-500">Managers Created</div>
              <div className="text-lg font-semibold text-neutral-800">{createdSummary.managers.length}</div>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-sm font-medium text-neutral-500 mb-2">Manager Details:</div>
            <div className="space-y-2">
              {createdSummary.managers.map((s, i) => (
                <div key={i} className="bg-white rounded-lg p-3 flex items-center justify-between">
                  <span className="text-sm text-neutral-800">{s.email}</span>
                  <span className="text-sm font-semibold text-primary">{s.usersCreated} agents</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Step Content */}
      <div className="rounded-2xl bg-white p-8 shadow-lg ring-1 ring-neutral-200">
        {step === 1 && (
          <div>
            <div className="flex items-center mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                <i className="fas fa-user-crown text-primary text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Organization Details</h2>
                <p className="text-neutral-500">This person will be the organization owner and have full control</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-neutral-600">Organization Name</label>
                <input
                  type="text"
                  placeholder="Enter organization name"
                  value={organization.name}
                  autoComplete='off'
                  onChange={(e) => setOrganization((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-4 py-3 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-neutral-600">Email Address</label>
                <input
                  type="email"
                  placeholder="Enter your email"
                  value={organization.email}
                  onChange={(e) => setOrganization((p) => ({ ...p, email: e.target.value }))}
                  autoComplete='new-password'
                  className="w-full rounded-xl border border-neutral-300 px-4 py-3 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-neutral-600">Password</label>
                <input
                  type="password"
                  placeholder="Set a secure password"
                  value={organization.password}
                  onChange={(e) => setOrganization((p) => ({ ...p, password: e.target.value }))}
                  autoComplete='new-password'
                
                  className="w-full rounded-xl border border-neutral-300 px-4 py-3 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                />
                <p className="text-xs text-neutral-500">Minimum 8 characters required</p>
              </div>
            </div>

            <div className="mt-8 flex justify-end">
              <button
                onClick={() => setStep(2)}
                disabled={!canContinueFromStep1()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg"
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
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                <i className="fas fa-shield-alt text-primary text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Organization Permissions</h2>
                <p className="text-neutral-500">Select which permissions to grant to this Organization</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {getAvailablePermissions().map((permission) => (
                <div key={permission} className="group">
                  <label className="flex items-start space-x-4 p-4 rounded-xl border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer">
                    <div className="flex-shrink-0 mt-1">
                      <input
                        type="checkbox"
                        checked={organization.permissions.includes(permission)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setOrganization(prev => ({
                              ...prev,
                              permissions: [...prev.permissions, permission]
                            }))
                          } else {
                            setOrganization(prev => ({
                              ...prev,
                              permissions: prev.permissions.filter(p => p !== permission)
                            }))
                          }
                        }}
                        className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-semibold text-neutral-800">
                          {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </div>
                        <div className={`px-2 py-1 rounded-full text-xs font-medium ${organization.permissions.includes(permission)
                            ? 'bg-success-light text-success-dark'
                            : 'bg-neutral-100 text-neutral-500'
                          }`}>
                          {organization.permissions.includes(permission) ? 'Selected' : 'Not Selected'}
                        </div>
                      </div>
                      <div className="mt-1 text-sm text-neutral-500">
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
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Back
              </button>
              <button
                onClick={() => setStep(3)}
                disabled={!canContinueFromStep2()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg"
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
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                  <i className="fas fa-users text-primary text-xl"></i>
                </div>
                <div className="ml-4">
                  <h2 className="text-2xl font-bold text-neutral-800">Team Structure</h2>
                  <p className="text-neutral-500">Create Managers and plan your team hierarchy</p>
                </div>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => setShowMetaAdsForm(true)}
                  className="px-4 py-2 bg-primary text-white font-semibold rounded-xl hover:bg-primary-dark transition-colors duration-200 shadow-lg cursor-pointer"
                >
                  <i className="fas fa-facebook mr-2"></i>
                  Add Meta Ads Accounts
                </button>
                <button
                  onClick={addManagerRow}
                  className="px-4 py-2 bg-primary text-white font-semibold rounded-xl hover:bg-primary-dark transition-colors duration-200 shadow-lg cursor-pointer"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Manager
                </button>
              </div>
            </div>

            {/* Meta Ads Accounts Summary */}
            {metaAdsAccounts.length > 0 && (
              <div className="mb-6 rounded-xl border border-neutral-200 p-6 bg-primary-100">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                      <i className="fas fa-facebook text-primary"></i>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-lg font-semibold text-neutral-800">Meta Ads Accounts</h3>
                      <p className="text-sm text-neutral-500">{metaAdsAccounts.length} accounts configured</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowMetaAdsForm(true)}
                    className="px-3 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-dark transition-colors duration-200"
                  >
                    <i className="fas fa-plus mr-1"></i>
                    Add More
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {metaAdsAccounts.map((account, index) => (
                    <div key={account.id} className="bg-white rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-semibold text-neutral-800">{account.accountName}</h4>
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            account.isActive 
                              ? 'bg-success-light text-success-dark' 
                              : 'bg-error-light text-error-dark'
                          }`}>
                            {account.isActive ? 'Active' : 'Inactive'}
                          </span>
                          <button
                            onClick={() => editMetaAdsAccount(account)}
                            className="px-2 py-1 bg-primary text-white text-xs font-semibold rounded hover:bg-primary-dark transition-colors duration-200"
                            title="Edit Account"
                          >
                            <i className="fas fa-edit"></i>
                          </button>
                          <button
                            onClick={() => deleteMetaAdsAccount(account.id)}
                            className="px-2 py-1 bg-error text-white text-xs font-semibold rounded hover:bg-error-dark transition-colors duration-200"
                            title="Delete Account"
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </div>
                      <div className="text-xs text-neutral-500">
                        <div>App ID: {account.appId}</div>
                        <div>Page ID: {account.pageId}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-6">
              {managers.length === 0 && (
                <div className="text-center py-12 bg-neutral-100 rounded-xl">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100 mx-auto mb-4">
                    <i className="fas fa-users text-neutral-300 text-2xl"></i>
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-800 mb-2">No Managers Added Yet</h3>
                  <p className="text-neutral-500 mb-4">Add Managers to create your team structure</p>
                  <button
                    onClick={addManagerRow}
                    className="px-6 py-3 bg-primary text-white font-semibold rounded-xl hover:bg-primary-dark transition-colors duration-200"
                  >
                    <i className="fas fa-plus mr-2"></i>
                    Add First Manager
                  </button>
                </div>
              )}

              {managers.map((s, idx) => (
                <div key={s.id} className="rounded-xl border border-neutral-200 p-6 bg-neutral-100">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                        <i className="fas fa-user-tie text-primary"></i>
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-neutral-800">Manager {idx + 1}</h3>
                        <p className="text-sm text-neutral-500">Team manager and user creator</p>
                      </div>
                    </div>
                    <button
                      onClick={() => removeManagerRow(s.id)}
                      className="px-3 py-2 bg-error text-white text-sm font-semibold rounded-lg hover:bg-error-dark transition-colors duration-200"
                    >
                      <i className="fas fa-trash"></i>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Name</label>
                      <input
                        type="text"
                        placeholder="Manager name"
                        value={s.name}
                        onChange={(e) => updateManager(s.id, { name: e.target.value })}
                        autoComplete='off'
                        className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Email</label>
                      <input
                        type="email"
                        placeholder="Enter your email"
                        value={s.email}
                        onChange={(e) => updateManager(s.id, { email: e.target.value })}
                        autoComplete='off'
                        className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Password</label>
                      <input
                        type="password"
                        placeholder="Password"
                        value={s.password}
                        onChange={(e) => updateManager(s.id, { password: e.target.value })}
                        autoComplete='new-password'
                        className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Agents to Create</label>
                      <input
                        type="number"
                        min="0"
                        value={s.usersCount}
                        onChange={(e) => updateManager(s.id, { usersCount: parseInt(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                      />
                    </div>
                  </div>

                  <PlannedUsersEditor
                    desiredCount={s.usersCount}
                    subId={s.id}
                    onChange={(list) => setPlannedUsers((prev) => {
                      const others = prev.filter(u => u.managerId !== s.id)
                      return [...others, ...list]
                    })}
                    existing={plannedUsers.filter(u => u.managerId === s.id)}
                  />
                </div>
              ))}
            </div>

            <div className="mt-8 flex items-center justify-between">
              <div className="text-sm text-neutral-500">
                <span className="font-semibold">{managers.length}</span> Managers, <span className="font-semibold">{totalUsers}</span> Agents planned
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => setStep(2)}
                  className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                >
                  <i className="fas fa-arrow-left mr-2"></i>
                  Back
                </button>
                <button
                  onClick={() => setStep(4)}
                  disabled={!canContinueFromStep3()}
                  className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg"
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
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success-light">
                <i className="fas fa-check-circle text-success text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Review & Create Organization</h2>
                <p className="text-neutral-500">Review all details before creating the organization</p>
              </div>
            </div>

            {actorRole !== 'administrator' && (
              <div className="mb-6 rounded-xl border border-error-light bg-error-light p-4">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <i className="fas fa-exclamation-triangle text-error"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-error-dark">Access Denied</h3>
                    <p className="text-sm text-error">Only an Administrator can create organizations.</p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
              <div className="rounded-xl border border-neutral-200 p-6 bg-primary-100">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                    <i className="fas fa-user-crown text-primary"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Organization</h3>
                    <p className="text-sm text-neutral-500">Organization Owner</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-sm font-semibold text-neutral-800">{organization.name}</div>
                  <div className="text-sm text-neutral-500">{organization.email}</div>
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 p-6 bg-success-light">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success-light">
                    <i className="fas fa-shield-alt text-success"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Permissions</h3>
                    <p className="text-sm text-neutral-500">{organization.permissions.length} granted</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {organization.permissions
                    .slice(0, showAllPermissions ? undefined : 2)
                    .map((p, i) => (
                      <span key={i} className="inline-flex items-center px-2 py-1 rounded-md bg-success-light text-success-dark text-xs font-medium">
                        {p.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                      </span>
                    ))}
                  {organization.permissions.length > 2 && !showAllPermissions && (
                    <button
                      onClick={() => setShowAllPermissions(true)}
                      className="inline-flex items-center px-2 py-1 rounded-md bg-neutral-100 text-neutral-500 text-xs font-medium hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                      +{organization.permissions.length - 2} more
                    </button>
                  )}
                  {showAllPermissions && organization.permissions.length > 2 && (
                    <button
                      onClick={() => setShowAllPermissions(false)}
                      className="inline-flex items-center px-2 py-1 rounded-md bg-neutral-100 text-neutral-500 text-xs font-medium hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                      Show less
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 p-6 bg-primary-100">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                    <i className="fas fa-users text-primary"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Team Structure</h3>
                    <p className="text-sm text-neutral-500">Organization Plan</p>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-neutral-800">{managers.length} Managers</div>
                  <div className="text-sm font-semibold text-neutral-800">{totalUsers} Agents</div>
                </div>
              </div>
            </div>

            {/* Meta Ads Accounts Summary */}
            {metaAdsAccounts.length > 0 && (
              <div className="mb-8 rounded-xl border border-neutral-200 p-6 bg-primary-100">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                    <i className="fas fa-facebook text-primary"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Meta Ads Accounts</h3>
                    <p className="text-sm text-neutral-500">{metaAdsAccounts.length} accounts configured</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {metaAdsAccounts.map((account, index) => (
                    <div key={account.id} className="bg-white rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-semibold text-neutral-800">{account.accountName}</h4>
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            account.isActive 
                              ? 'bg-success-light text-success-dark' 
                              : 'bg-error-light text-error-dark'
                          }`}>
                            {account.isActive ? 'Active' : 'Inactive'}
                          </span>
                          <button
                            onClick={() => editMetaAdsAccount(account)}
                            className="px-2 py-1 bg-primary text-white text-xs font-semibold rounded hover:bg-primary-dark transition-colors duration-200"
                            title="Edit Account"
                          >
                            <i className="fas fa-edit"></i>
                          </button>
                          <button
                            onClick={() => deleteMetaAdsAccount(account.id)}
                            className="px-2 py-1 bg-error text-white text-xs font-semibold rounded hover:bg-error-dark transition-colors duration-200"
                            title="Delete Account"
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </div>
                      <div className="text-xs text-neutral-500">
                        <div>App ID: {account.appId}</div>
                        <div>Page ID: {account.pageId}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-between">
              <button
                onClick={() => setStep(3)}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Back
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting || actorRole !== 'administrator'}
                className="px-8 py-3 bg-gradient-success text-white font-semibold rounded-xl hover:bg-success-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg"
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

      {/* Meta Ads Form Modal */}
      {showMetaAdsForm && (
        <MetaAdsFormModal
          account={editingAccount}
          onClose={() => {
            setShowMetaAdsForm(false)
            setEditingAccount(null)
          }}
          onSave={(account) => {
            if (editingAccount) {
              // Update existing account
              setMetaAdsAccounts(prev => 
                prev.map(acc => acc.id === editingAccount.id ? account : acc)
              )
            } else {
              // Add new account
              setMetaAdsAccounts(prev => [...prev, account])
            }
            setShowMetaAdsForm(false)
            setEditingAccount(null)
          }}
        />
      )}
    </div>
  )

  function updateManager(id: string, patch: Partial<ManagerPlan>): void {
    setManagers((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }
}

// Step Indicator Component
function StepIndicator({ step, currentStep, label, icon }: { step: number; currentStep: number; label: string; icon: string }) {
  const isActive = step === currentStep
  const isCompleted = step < currentStep

  return (
    <div className="flex items-center space-x-2">
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 ${isActive
          ? 'bg-primary text-white shadow-lg'
          : isCompleted
            ? 'bg-success text-white'
            : 'bg-neutral-100 text-neutral-500'
        }`}>
        <i className={`fas ${icon} text-sm`}></i>
      </div>
      <div className={`text-sm font-medium ${isActive ? 'text-primary' : isCompleted ? 'text-success' : 'text-neutral-500'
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
        target.push({ id: crypto.randomUUID(), managerId: subId, name: '', email: '', password: '' })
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
    onChange([...(existing ?? []), { id: crypto.randomUUID(), managerId: subId, name: '', email: '', password: '' }])
  }

  function removeRow(id: string): void {
    onChange((existing ?? []).filter((u) => u.id !== id))
  }

  function updateRow(id: string, patch: Partial<PlannedUser>): void {
    onChange((existing ?? []).map((u) => (u.id === id ? { ...u, ...patch } : u)))
  }

  return (
    <div className="mt-4 rounded-xl border border-neutral-200 p-4 bg-white">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-100">
            <i className="fas fa-user-plus text-primary text-sm"></i>
          </div>
          <div>
            <div className="text-sm font-semibold text-neutral-800">Planned Agents</div>
            <div className="text-xs text-neutral-500">Optional: Pre-create agent accounts</div>
          </div>
        </div>
        {/* <button
          type="button"
          className="px-3 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-dark transition-colors duration-200"
          onClick={addUserRow}
        >
          <i className="fas fa-plus mr-1"></i>
          Add User
        </button> */}
      </div>

      {(existing ?? []).length === 0 ? (
        <div className="text-center py-8 bg-neutral-100 rounded-lg">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 mx-auto mb-3">
            <i className="fas fa-users text-neutral-300"></i>
          </div>
          <div className="text-sm font-medium text-neutral-800 mb-1">No planned agents added</div>
          <div className="text-xs text-neutral-500">Add agents to pre-create accounts for this Manager</div>
        </div>
      ) : (
        <div className="space-y-3">
          {existing.map((u, i) => (
            <div key={u.id} className="rounded-lg border border-neutral-200 p-4 bg-neutral-100">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-100">
                    <span className="text-xs font-semibold text-primary">{i + 1}</span>
                  </div>
                  <div className="text-sm font-semibold text-neutral-800">Agent {i + 1}</div>
                </div>
                <button
                  type="button"
                  className="px-2 py-1 bg-error text-white text-xs font-semibold rounded hover:bg-error-dark transition-colors duration-200"
                  onClick={() => removeRow(u.id)}
                >
                  <i className="fas fa-trash"></i>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-neutral-600">Name</label>
                  <input
                    type="text"
                    placeholder="Full name"
                    value={u.name}
                    onChange={(e) => updateRow(u.id, { name: e.target.value })}
                    autoComplete='off'
                    className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-neutral-600">Email</label>
                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={u.email}
                    autoComplete='off'
                    onChange={(e) => updateRow(u.id, { email: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-neutral-600">Password</label>
                  <input
                    type="password"
                    placeholder="Password"
                    value={u.password ?? ''}
                    onChange={(e) => updateRow(u.id, { password: e.target.value })}
                    autoComplete='new-password'
                    className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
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

// Meta Ads Form Modal Component
function MetaAdsFormModal({ 
  account,
  onClose, 
  onSave 
}: { 
  account?: MetaAdsAccount | null
  onClose: () => void
  onSave: (account: MetaAdsAccount) => void
}) {
  const [formData, setFormData] = useState({
    appId: account?.appId || '',
    appSecret: account?.appSecret || '',
    pageId: account?.pageId || '',
    pageToken: account?.pageToken || ''
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const updatedAccount: MetaAdsAccount = {
      id: account?.id || `account-${Date.now()}`,
      accountName: account?.accountName || `Meta Ads Account ${Date.now()}`,
      appId: formData.appId,
      appSecret: formData.appSecret,
      pageId: formData.pageId,
      pageToken: formData.pageToken,
      description: '',
      isActive: account?.isActive ?? true
    }
    onSave(updatedAccount)
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-8 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
              <i className="fas fa-facebook text-primary text-xl"></i>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-neutral-800">
                {account ? 'Edit Meta Ads Account' : 'Add Meta Ads Account'}
              </h2>
              <p className="text-neutral-500">
                {account ? 'Update Meta Ads integration settings' : 'Configure Meta Ads integration for this organization'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-neutral-400 hover:text-neutral-600 transition-colors duration-200"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">App ID</label>
              <input
                type="text"
                placeholder="Enter Meta App ID"
                value={formData.appId}
                onChange={(e) => setFormData(prev => ({ ...prev, appId: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">App Secret</label>
              <input
                type="password"
                placeholder="Enter Meta App Secret"
                value={formData.appSecret}
                onChange={(e) => setFormData(prev => ({ ...prev, appSecret: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">Page ID</label>
              <input
                type="text"
                placeholder="Enter Facebook Page ID"
                value={formData.pageId}
                onChange={(e) => setFormData(prev => ({ ...prev, pageId: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">Page Token</label>
              <input
                type="password"
                placeholder="Enter Page Access Token"
                value={formData.pageToken}
                onChange={(e) => setFormData(prev => ({ ...prev, pageToken: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-6 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-lg hover:bg-neutral-100 transition-colors duration-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-dark transition-colors duration-200"
            >
              <i className="fas fa-save mr-2"></i>
              {account ? 'Update Account' : 'Add Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

