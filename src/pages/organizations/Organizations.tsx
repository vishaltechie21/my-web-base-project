import React, { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile } from '../../types/user'
import Swal from 'sweetalert2'

export default function Organizations() {
  const navigate = useNavigate()
  const { data: me, loading } = useProfile()
  const [superAdmins, setSuperAdmins] = useState<CrmUserProfile[]>([])
  const [subsByOrg, setSubsByOrg] = useState<Record<string, CrmUserProfile[]>>({})
  const [userCountBySub, setUserCountBySub] = useState<Record<string, number>>({})
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCreateSubAdminModal, setShowCreateSubAdminModal] = useState(false)
  const [selectedOrganization, setSelectedOrganization] = useState<CrmUserProfile | null>(null)
  const [showCreateUserModal, setShowCreateUserModal] = useState(false)
  const [selectedSubAdmin, setSelectedSubAdmin] = useState<CrmUserProfile | null>(null)

  useEffect(() => {
    if (!me || me.role !== 'administrator') return
    ;(async () => {
      setFetching(true)
      setError(null)
      try {
        const { data: sa, error: e1 } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'super_admin')
          .eq('parent_id', me.id)
          .order('created_at', { ascending: false })
        if (e1) throw e1
        const list = (sa as unknown as CrmUserProfile[]) ?? []
        setSuperAdmins(list)
        
        const byOrg: Record<string, CrmUserProfile[]> = {}
        if (list.length) {
          const orgIds = list.map((o) => o.id)
          const { data: subs, error: e2 } = await supabase
            .from('users')
            .select('*')
            .eq('role', 'sub_admin')
            .in('organization_id', orgIds)
          if (e2) throw e2
          const rows = (subs as unknown as CrmUserProfile[]) ?? []
          for (const o of list) byOrg[o.id] = []
          for (const r of rows) {
            const key = r.organization_id ?? ''
            if (!byOrg[key]) byOrg[key] = []
            byOrg[key].push(r)
          }
        }
        setSubsByOrg(byOrg)

        const allSubIds = Object.values(byOrg).flat().map((s) => s.id)
        if (allSubIds.length) {
          const { data: usersRows, error: e3 } = await supabase
            .from('users')
            .select('id,parent_id,role')
            .eq('role', 'user')
            .in('parent_id', allSubIds)
          if (e3) throw e3
          const counts: Record<string, number> = {}
          for (const r of (usersRows as unknown as Array<{ parent_id: string | null }>) ?? []) {
            const k = r.parent_id ?? ''
            counts[k] = (counts[k] ?? 0) + 1
          }
          setUserCountBySub(counts)
        } else {
          setUserCountBySub({})
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load organizations')
      } finally {
        setFetching(false)
      }
    })()
  }, [me])

  // Create Sub Admin
  const handleCreateSubAdmin = async (subAdminData: { name: string; email: string; password: string }, organizationId: string) => {
    try {
      // Hash the password using a simple hash function
      const hashedPassword = await hashPassword(subAdminData.password)
      
      const { error } = await supabase
        .from('users')
        .insert({
          name: subAdminData.name,
          email: subAdminData.email,
          role: 'sub_admin',
          parent_id: organizationId,
          organization_id: organizationId,
          status: 'active',
          password_hash: hashedPassword
        })

      if (error) throw error

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `Sub Admin "${subAdminData.name}" has been created successfully.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to create sub admin',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Simple password hashing function
  const hashPassword = async (password: string): Promise<string> => {
    const encoder = new TextEncoder()
    const data = encoder.encode(password)
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  }

  // Create User
  const handleCreateUser = async (userData: { name: string; email: string; password: string }, subAdminId: string, organizationId: string) => {
    try {
      // Hash the password using a simple hash function
      const hashedPassword = await hashPassword(userData.password)
      
      const { error } = await supabase
        .from('users')
        .insert({
          name: userData.name,
          email: userData.email,
          role: 'user',
          parent_id: subAdminId,
          organization_id: organizationId,
          status: 'active',
          password_hash: hashedPassword
        })

      if (error) throw error

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `User "${userData.name}" has been created successfully.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to create user',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Delete Sub Admin
  const handleDeleteSubAdmin = async (subAdminId: string, subAdminName: string) => {
    const result = await Swal.fire({
      title: '⚠️ DELETE WARNING ⚠️',
      html: `
        <div style="text-align: left;">
          <p><strong>Are you sure you want to DELETE "${subAdminName}"?</strong></p>
          <br>
          <p>This will <strong>PERMANENTLY remove:</strong></p>
          <ul style="margin-left: 20px;">
            <li>Sub Admin user</li>
            <li>ALL Users under this Sub Admin</li>
            <li>ALL Leads from this Sub Admin</li>
          </ul>
          <br>
          <p style="color: #dc2626; font-weight: bold;">This action CANNOT be undone!</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, DELETE it!',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      // Show loading
      Swal.fire({
        title: 'Deleting...',
        text: 'Please wait while we delete the sub admin and all associated data.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // 1. Delete all users under this sub admin
      const { error: usersError } = await supabase
        .from('users')
        .delete()
        .eq('parent_id', subAdminId)

      if (usersError) throw new Error(`Failed to delete users: ${usersError.message}`)

      // 2. Delete the sub admin
      const { error: subAdminError } = await supabase
        .from('users')
        .delete()
        .eq('id', subAdminId)

      if (subAdminError) throw new Error(`Failed to delete sub admin: ${subAdminError.message}`)

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `Sub Admin "${subAdminName}" and all associated data have been deleted.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to delete sub admin',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Delete User
  const handleDeleteUser = async (userId: string, userName: string) => {
    const result = await Swal.fire({
      title: '⚠️ DELETE WARNING ⚠️',
      html: `
        <div style="text-align: left;">
          <p><strong>Are you sure you want to DELETE "${userName}"?</strong></p>
          <br>
          <p>This will <strong>PERMANENTLY remove:</strong></p>
          <ul style="margin-left: 20px;">
            <li>User account</li>
            <li>ALL Leads from this user</li>
          </ul>
          <br>
          <p style="color: #dc2626; font-weight: bold;">This action CANNOT be undone!</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, DELETE it!',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      // Show loading
      Swal.fire({
        title: 'Deleting...',
        text: 'Please wait while we delete the user and all associated data.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      const { error } = await supabase
        .from('users')
        .delete()
        .eq('id', userId)

      if (error) throw error

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `User "${userName}" and all associated data have been deleted.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to delete user',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const empty = useMemo(() => !fetching && !error && superAdmins.length === 0, [fetching, error, superAdmins.length])
  const totalSubAdmins = useMemo(() => Object.values(subsByOrg).reduce((acc, list) => acc + list.length, 0), [subsByOrg])
  const totalUsers = useMemo(() => Object.values(userCountBySub).reduce((acc, n) => acc + n, 0), [userCountBySub])

  if (loading) return null

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        {/* Header */}
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
            Organization Hierarchy
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Visual overview of your organization structure, roles, and relationships.
          </p>
        </div>

        {/* KPI Cards */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:mb-8 sm:grid-cols-3 sm:gap-5 lg:gap-6">
          <StatCard label="Organizations" value={superAdmins.length} icon="🏢" gradient="from-blue-500 to-blue-600" />
          <StatCard label="Sub Admins" value={totalSubAdmins} icon="👥" gradient="from-indigo-500 to-indigo-600" />
          <StatCard label="Users" value={totalUsers} icon="👤" gradient="from-violet-500 to-violet-600" />
        </div>

        {/* Hierarchy Legend */}
        <div className="mb-6 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Role Hierarchy</h3>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-gradient-to-r from-blue-500 to-blue-600"></div>
              <span className="text-xs text-slate-600">Administrator (You)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-gradient-to-r from-indigo-500 to-indigo-600"></div>
              <span className="text-xs text-slate-600">Super Admin (Organization)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-gradient-to-r from-violet-500 to-violet-600"></div>
              <span className="text-xs text-slate-600">Sub Admin (Department)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-gradient-to-r from-slate-400 to-slate-500"></div>
              <span className="text-xs text-slate-600">User (Team Member)</span>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="space-y-5 sm:space-y-6">
          {fetching && (
            <div className="flex items-center justify-center rounded-xl bg-white p-12 shadow-sm">
              <div className="text-center">
                <div className="mb-3 inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent"></div>
                <p className="text-sm text-slate-600">Loading organization hierarchy...</p>
              </div>
            </div>
          )}
          
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="text-xl">⚠️</span>
                <div>
                  <h3 className="font-semibold text-red-900">Error Loading Data</h3>
                  <p className="mt-1 text-sm text-red-700">{error}</p>
                </div>
              </div>
            </div>
          )}
          
          {empty && (
            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-8 text-center shadow-sm sm:p-12 lg:p-16">
              <div className="mx-auto max-w-sm">
                <div className="mb-4 text-5xl">🏢</div>
                <h3 className="text-lg font-semibold text-slate-900 sm:text-xl">No organizations yet</h3>
                <p className="mt-2 text-sm text-slate-600">
                  Organizations you create will appear here with their hierarchical structure.
                </p>
              </div>
            </div>
          )}

          {/* Hierarchy Tree */}
          <div className="space-y-6">
            {/* Administrator Level */}
            <div className="relative">
              <div className="flex items-center justify-center">
                <div className="rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 p-4 shadow-lg">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white">
                      👑
                    </div>
                    <div className="text-white">
                      <h3 className="font-semibold">{me?.name}</h3>
                      <p className="text-xs text-blue-100">Administrator</p>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Connection Lines */}
              {superAdmins.length > 0 && (
                <div className="mt-4 flex justify-center">
                  <div className="h-8 w-px bg-gradient-to-b from-blue-600 to-transparent"></div>
                </div>
              )}
            </div>

            {/* Organizations Level */}
            {superAdmins.map((org, orgIndex) => (
              <div key={org.id} className="relative">
                {/* Organization Card */}
                <div className="flex justify-center">
                  <div className="w-full max-w-4xl">
            <OrganizationCard
              org={org}
              subAdmins={subsByOrg[org.id] ?? []}
              userCountBySub={userCountBySub}
                      onCreateSubAdmin={() => {
                        setSelectedOrganization(org)
                        setShowCreateSubAdminModal(true)
                      }}
                      onCreateUser={(subAdmin) => {
                        setSelectedSubAdmin(subAdmin)
                        setShowCreateUserModal(true)
                      }}
                      onDeleteSubAdmin={handleDeleteSubAdmin}
                      onDeleteUser={handleDeleteUser}
                    />
                  </div>
                </div>
                
                {/* Connection Line to Next Organization */}
                {orgIndex < superAdmins.length - 1 && (
                  <div className="mt-6 flex justify-center">
                    <div className="h-6 w-px bg-gradient-to-b from-slate-300 to-transparent"></div>
                  </div>
                )}
              </div>
          ))}
        </div>
        </div>

        {/* Create Sub Admin Modal */}
        {showCreateSubAdminModal && selectedOrganization && (
          <CreateSubAdminModal
            organization={selectedOrganization}
            onClose={() => {
              setShowCreateSubAdminModal(false)
              setSelectedOrganization(null)
            }}
            onCreate={handleCreateSubAdmin}
          />
        )}

        {/* Create User Modal */}
        {showCreateUserModal && selectedSubAdmin && (
          <CreateUserModal
            subAdmin={selectedSubAdmin}
            organizationId={selectedSubAdmin.organization_id || ''}
            onClose={() => {
              setShowCreateUserModal(false)
              setSelectedSubAdmin(null)
            }}
            onCreate={handleCreateUser}
          />
        )}
      </div>
    </div>
  )
}

function StatCard({ label, value, icon, gradient }: { label: string; value: number; icon: string; gradient: string }) {
  return (
    <div className="group relative overflow-hidden rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200 transition-all duration-300 hover:shadow-md hover:ring-slate-300">
      <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-0 transition-opacity duration-300 group-hover:opacity-5`}></div>
      <div className="relative">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-600">{label}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">{value}</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200 text-2xl transition-transform duration-300 group-hover:scale-110">
            {icon}
          </div>
        </div>
      </div>
    </div>
  )
}

function OrganizationCard({ 
  org, 
  subAdmins, 
  userCountBySub, 
  onCreateSubAdmin,
  onCreateUser,
  onDeleteSubAdmin,
  onDeleteUser
}: { 
  org: CrmUserProfile; 
  subAdmins: CrmUserProfile[]; 
  userCountBySub: Record<string, number>;
  onCreateSubAdmin: () => void;
  onCreateUser: (subAdmin: CrmUserProfile) => void;
  onDeleteSubAdmin: (id: string, name: string) => void;
  onDeleteUser: (id: string, name: string) => void;
}) {
  const totalOrgUsers = subAdmins.reduce((acc, s) => acc + (userCountBySub[s.id] ?? 0), 0)

  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition-all duration-300 hover:shadow-md">
      {/* Organization Header */}
      <div className="bg-gradient-to-r from-indigo-500 to-indigo-600 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white">
              🏢
            </div>
            <div className="text-white">
              <h2 className="text-xl font-semibold">{org.name}</h2>
              <p className="text-sm text-indigo-100">
                Super Admin: {org.email}
              </p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="white">{subAdmins.length} Sub Admins</Badge>
            <Badge variant="white">{totalOrgUsers} Users</Badge>
            <span className="inline-flex items-center rounded-full bg-white/20 px-3 py-1 text-xs font-medium text-white">
              {new Date(org.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
            <button
              onClick={onCreateSubAdmin}
              className="inline-flex items-center rounded-full bg-green-600 px-3 py-1 text-xs font-medium text-white hover:bg-green-700 transition-colors"
              title="Add Sub Admin"
            >
              <svg className="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Add Sub Admin
            </button>
          </div>
          </div>
        </div>

      {/* Connection Line */}
      {subAdmins.length > 0 && (
        <div className="flex justify-center bg-slate-50 py-2">
          <div className="h-6 w-px bg-gradient-to-b from-indigo-600 to-transparent"></div>
        </div>
      )}

        {/* Sub Admins Section */}
      <div className="p-6">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-600">
            Sub Admins ({subAdmins.length})
          </h3>
          
          {subAdmins.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm text-slate-600">No sub admins assigned to this organization</p>
            </div>
          ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subAdmins.map((sub) => (
              <SubAdminCard 
                key={sub.id} 
                sub={sub} 
                userCount={userCountBySub[sub.id] ?? 0}
                onCreateUser={onCreateUser}
                onDeleteSubAdmin={onDeleteSubAdmin}
                onDeleteUser={onDeleteUser}
              />
            ))}
            </div>
          )}
      </div>
    </div>
  )
}

function SubAdminCard({ 
  sub, 
  userCount, 
  onCreateUser,
  onDeleteSubAdmin,
  onDeleteUser
}: { 
  sub: CrmUserProfile; 
  userCount: number;
  onCreateUser: (subAdmin: CrmUserProfile) => void;
  onDeleteSubAdmin: (id: string, name: string) => void;
  onDeleteUser: (id: string, name: string) => void;
}) {
  const [open, setOpen] = useState(false)
  const [users, setUsers] = useState<CrmUserProfile[] | null>(null)
  const [loading, setLoading] = useState(false)

  async function toggleOpen(): Promise<void> {
    if (!open && users === null) {
      setLoading(true)
      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'user')
        .eq('parent_id', sub.id)
        .order('created_at', { ascending: false })
      setUsers((data as unknown as CrmUserProfile[]) ?? [])
      setLoading(false)
    }
    setOpen((v) => !v)
  }

  return (
    <div className="group relative overflow-hidden rounded-lg border border-slate-200 bg-gradient-to-br from-violet-50 to-violet-100/50 transition-all duration-300 hover:shadow-md">
      {/* Sub Admin Header */}
      <div className="p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-violet-500 to-violet-600 text-white">
            👥
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-semibold text-slate-900 truncate">{sub.name}</h4>
            <p className="text-xs text-slate-600 truncate">{sub.email}</p>
          </div>
          <button
            onClick={() => onDeleteSubAdmin(sub.id, sub.name)}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-red-600 text-white hover:bg-red-700 transition-colors opacity-0 group-hover:opacity-100"
            title="Delete Sub Admin"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
        
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-violet-200 px-2.5 py-1 text-xs font-semibold text-violet-800">
              {userCount} Users
            </span>
            <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
              sub.status === 'active'
                ? 'bg-green-100 text-green-800 ring-green-600/20'
                : 'bg-slate-100 text-slate-800 ring-slate-600/20'
            }`}>
              {sub.status}
            </span>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={toggleOpen}
              className="rounded-md bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-700"
            >
              {open ? 'Hide' : 'View'} Users
            </button>
            <button
              onClick={() => onCreateUser(sub)}
              className="rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-green-700"
              title="Add User"
            >
              <svg className="h-3 w-3 mr-1 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Add User
            </button>
          </div>
            </div>
          </div>

      {/* Users Section */}
      {open && (
        <div className="border-t border-violet-200 bg-white">
            {loading ? (
              <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-3 border-violet-600 border-t-transparent"></div>
              </div>
            ) : (
            <div className="p-4">
              <h5 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Users under {sub.name} ({(users ?? []).length})
              </h5>
                
                {(users ?? []).length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
                    <p className="text-sm text-slate-600">No users assigned yet</p>
                  </div>
                ) : (
                <div className="space-y-2">
                  {(users ?? []).map((user) => (
                    <div key={user.id} className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-slate-400 to-slate-500 text-white text-xs">
                        👤
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-900 truncate">{user.name}</p>
                        <p className="text-xs text-slate-600 truncate">{user.email}</p>
                      </div>
                      <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold ring-1 ring-inset ${
                        user.status === 'active'
                                    ? 'bg-green-100 text-green-800 ring-green-600/20'
                                    : 'bg-slate-100 text-slate-800 ring-slate-600/20'
                      }`}>
                        {user.status}
                      </span>
                      <button
                        onClick={() => onDeleteUser(user.id, user.name)}
                        className="flex h-8 w-8 items-center justify-center rounded-md bg-red-600 text-white hover:bg-red-700 transition-colors"
                        title="Delete User"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
                  </div>
                )}
    </div>
  )
}

function Badge({ children, variant }: { children: React.ReactNode; variant: 'blue' | 'violet' | 'white' }) {
  const styles = variant === 'blue'
    ? 'bg-blue-100 text-blue-800 ring-blue-600/20'
    : variant === 'violet'
    ? 'bg-violet-100 text-violet-800 ring-violet-600/20'
    : 'bg-white/20 text-white ring-white/20'
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${styles}`}>
      {children}
    </span>
  )
}

// Create Sub Admin Modal Component
function CreateSubAdminModal({ 
  organization, 
  onClose, 
  onCreate 
}: { 
  organization: CrmUserProfile
  onClose: () => void
  onCreate: (data: { name: string; email: string; password: string }, organizationId: string) => void
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: ''
  })
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    
    try {
      await onCreate(formData, organization.id)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-green-600 to-green-700 px-3 sm:px-6 py-3 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <div className="flex h-8 w-8 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Create Sub Admin</h2>
                <p className="text-green-100 text-xs sm:text-sm mt-1 truncate">for {organization.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0"
              aria-label="Close modal"
            >
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
            </button>
          </div>
        </div>
        
        {/* Modal Content */}
        <form onSubmit={handleSubmit} className="p-3 sm:p-6">
          <div className="space-y-4 sm:space-y-6">
            {/* Sub Admin Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-gray-900 mb-2">
                Sub Admin Name
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
                placeholder="Enter sub admin name"
                required
              />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-900 mb-2">
                Email Address
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
                placeholder="Enter email address"
                required
              />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-900 mb-2">
                Temporary Password
              </label>
              <input
                type="password"
                id="password"
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
                placeholder="Enter temporary password"
                required
                minLength={6}
              />
              <p className="text-xs text-gray-500 mt-1">Minimum 6 characters. User should change this on first login.</p>
            </div>

            {/* Organization Info */}
            <div className="bg-gray-50 p-3 sm:p-4 rounded-lg sm:rounded-xl">
              <h4 className="text-sm font-semibold text-gray-900 mb-2">Organization Information</h4>
              <div className="space-y-2 text-xs sm:text-sm text-gray-600">
                <div className="flex justify-between">
                  <span>Organization:</span>
                  <span className="font-medium">{organization.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Super Admin:</span>
                  <span className="font-medium">{organization.email}</span>
                </div>
                <div className="flex justify-between">
                  <span>Role:</span>
                  <span className="font-medium">Sub Admin</span>
                </div>
                  </div>
                </div>
              </div>
        </form>
        
        {/* Modal Footer */}
        <div className="bg-gray-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-gray-600 flex items-center">
              <svg className="h-4 w-4 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="hidden sm:inline">Sub admin will be created with active status</span>
              <span className="sm:hidden">Sub admin will be active</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg sm:rounded-xl hover:bg-gray-50 transition-all duration-200 hover:shadow-md"
                disabled={loading}
              >
                <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={loading}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-green-600 to-green-700 rounded-lg sm:rounded-xl hover:from-green-700 hover:to-green-800 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <svg className="h-4 w-4 mr-2 inline animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Creating...
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                    Create Sub Admin
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Create User Modal Component
function CreateUserModal({ 
  subAdmin, 
  organizationId,
  onClose, 
  onCreate 
}: { 
  subAdmin: CrmUserProfile
  organizationId: string
  onClose: () => void
  onCreate: (data: { name: string; email: string; password: string }, subAdminId: string, organizationId: string) => void
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: ''
  })
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    
    try {
      await onCreate(formData, subAdmin.id, organizationId)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-3 sm:px-6 py-3 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <div className="flex h-8 w-8 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Create User</h2>
                <p className="text-blue-100 text-xs sm:text-sm mt-1 truncate">under {subAdmin.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0"
              aria-label="Close modal"
            >
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        
        {/* Modal Content */}
        <form onSubmit={handleSubmit} className="p-3 sm:p-6">
          <div className="space-y-4 sm:space-y-6">
            {/* User Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-gray-900 mb-2">
                User Name
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                placeholder="Enter user name"
                required
              />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-900 mb-2">
                Email Address
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                placeholder="Enter email address"
                required
              />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-900 mb-2">
                Temporary Password
              </label>
              <input
                type="password"
                id="password"
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                placeholder="Enter temporary password"
                required
                minLength={6}
              />
              <p className="text-xs text-gray-500 mt-1">Minimum 6 characters. User should change this on first login.</p>
            </div>

            {/* Sub Admin Info */}
            <div className="bg-gray-50 p-3 sm:p-4 rounded-lg sm:rounded-xl">
              <h4 className="text-sm font-semibold text-gray-900 mb-2">Assignment Information</h4>
              <div className="space-y-2 text-xs sm:text-sm text-gray-600">
                <div className="flex justify-between">
                  <span>Sub Admin:</span>
                  <span className="font-medium">{subAdmin.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Sub Admin Email:</span>
                  <span className="font-medium">{subAdmin.email}</span>
                </div>
                <div className="flex justify-between">
                  <span>Role:</span>
                  <span className="font-medium">User</span>
                </div>
              </div>
            </div>
          </div>
        </form>
        
        {/* Modal Footer */}
        <div className="bg-gray-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-gray-600 flex items-center">
              <svg className="h-4 w-4 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="hidden sm:inline">User will be created with active status</span>
              <span className="sm:hidden">User will be active</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg sm:rounded-xl hover:bg-gray-50 transition-all duration-200 hover:shadow-md"
                disabled={loading}
              >
                <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={loading}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-700 rounded-lg sm:rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <svg className="h-4 w-4 mr-2 inline animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Creating...
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    Create User
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}