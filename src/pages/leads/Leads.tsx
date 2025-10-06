import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import Swal from 'sweetalert2'
import { useProfile } from '../../hooks/useProfile'

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function Leads() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [rows, setRows] = useState<LeadRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingLead, setEditingLead] = useState<LeadRow | null>(null)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [assigningLead, setAssigningLead] = useState<LeadRow | null>(null)
  const [assignableUsers, setAssignableUsers] = useState<any[]>([])
  const [loadingUsers, setLoadingUsers] = useState(false)

  // Check if user has permission to view leads
  const canViewLeads = profile?.role === 'administrator' || profile?.role === 'super_admin'

  useEffect(() => {
    let isMounted = true
    ;(async () => {
      // Only fetch leads if user has permission
      if (!canViewLeads) {
        setLoading(false)
        return
      }

      setLoading(true)
      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .order('created_at', { ascending: false })
      if (!isMounted) return
      if (error) {
        setError(error.message)
        setRows([])
      } else {
        setRows(data ?? [])
      }
      setLoading(false)
    })()
    return () => { isMounted = false }
  }, [canViewLeads])

  // Fetch assignable users (sub_admins and users)
  useEffect(() => {
    const fetchAssignableUsers = async () => {
      if (!canViewLeads) return

      setLoadingUsers(true)
      try {
        const { data, error } = await supabase
          .from('users')
          .select('id, name, email, role')
          .in('role', ['sub_admin', 'user'])
          .eq('status', 'active')
          .order('name')

        if (error) throw error
        setAssignableUsers(data || [])
      } catch (error) {
        console.error('Error fetching assignable users:', error)
        setAssignableUsers([])
      } finally {
        setLoadingUsers(false)
      }
    }

    fetchAssignableUsers()
  }, [canViewLeads])

  const filteredRows = rows.filter(row => {
    const matchesSearch = !searchTerm || 
      `${row.first_name} ${row.last_name}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.company?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.email?.toLowerCase().includes(searchTerm.toLowerCase())
    
    const matchesStatus = statusFilter === 'all' || row.status === statusFilter
    
    return matchesSearch && matchesStatus
  })

  const handleRowClick = (leadId: string) => {
    navigate(`/leads/${leadId}`)
  }

  const handleEditLead = (lead: LeadRow, e: React.MouseEvent) => {
    e.stopPropagation() // Prevent row click
    setEditingLead(lead)
    setShowEditModal(true)
  }

  const handleUpdateLead = async (updatedLead: LeadRow) => {
    try {
      const { error } = await supabase
        .from('leads')
        .update({
          salutation: updatedLead.salutation,
          first_name: updatedLead.first_name,
          last_name: updatedLead.last_name,
          company: updatedLead.company,
          email: updatedLead.email,
          phone: updatedLead.phone,
          lead_source: updatedLead.lead_source,
          status: updatedLead.status,
          industry: updatedLead.industry,
          updated_at: new Date().toISOString()
        })
        .eq('id', updatedLead.id)

      if (error) throw error

      // Update local state
      setRows(prevRows => 
        prevRows.map(row => 
          row.id === updatedLead.id ? { ...row, ...updatedLead } : row
        )
      )

      setShowEditModal(false)
      setEditingLead(null)

      await Swal.fire({
        title: 'Success!',
        text: 'Lead updated successfully',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Error updating lead:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update lead. Please try again.',
        icon: 'error'
      })
    }
  }

  const handleAssignLead = (lead: LeadRow) => {
    setAssigningLead(lead)
    setShowAssignModal(true)
  }

  const handleAssignLeadToUser = async (userId: string, userName: string) => {
    if (!assigningLead) return

    try {
      const { error } = await supabase
        .from('leads')
        .update({
          assigned_to: userId,
          updated_at: new Date().toISOString()
        })
        .eq('id', assigningLead.id)

      if (error) throw error

      // Update local state
      setRows(prevRows => 
        prevRows.map(row => 
          row.id === assigningLead.id 
            ? { ...row, assigned_to: userId }
            : row
        )
      )

      setShowAssignModal(false)
      setAssigningLead(null)

      await Swal.fire({
        title: 'Success!',
        text: `Lead assigned to ${userName}`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Error assigning lead:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to assign lead. Please try again.',
        icon: 'error'
      })
    }
  }

  const getStatusColor = (status: string | null) => {
    switch (status) {
      case 'Qualified':
        return 'bg-green-50 text-green-700 border-green-200'
      case 'Contacted':
        return 'bg-blue-50 text-blue-700 border-blue-200'
      case 'Attempted to Contact':
        return 'bg-yellow-50 text-yellow-700 border-yellow-200'
      case 'Not Contacted':
        return 'bg-gray-50 text-gray-700 border-gray-200'
      default:
        return 'bg-red-50 text-red-700 border-red-200'
    }
  }

  const getStatusIcon = (status: string | null) => {
    switch (status) {
      case 'Qualified':
        return 'fa-check-circle'
      case 'Contacted':
        return 'fa-phone'
      case 'Attempted to Contact':
        return 'fa-clock'
      case 'Not Contacted':
        return 'fa-user-clock'
      default:
        return 'fa-exclamation-triangle'
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Permission Check */}
      {profileLoading ? (
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Loading...</h3>
            <p className="text-gray-600">Checking permissions...</p>
          </div>
        </div>
      ) : !canViewLeads ? (
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center max-w-md">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-red-100 rounded-full mb-4">
              <i className="fas fa-lock text-red-600 text-2xl"></i>
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">Access Denied</h3>
            <p className="text-gray-600 mb-4">
              You don't have permission to view leads. Only administrators and super admins can access this section.
            </p>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-center">
                <i className="fas fa-info-circle text-yellow-600 mr-2"></i>
                <p className="text-sm text-yellow-800">
                  Your current role: <span className="font-semibold">{profile?.role || 'Unknown'}</span>
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate('/dashboard')}
              className="mt-4 bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200"
            >
              <i className="fas fa-arrow-left mr-2"></i>
              Back to Dashboard
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-users text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-gray-800 mb-2">Leads Management</h1>
            <p className="text-gray-600 text-lg">
              View and manage all your leads in one place
            </p>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          <div className="bg-white p-6 rounded-lg shadow-lg border">
            <div className="flex items-center">
              <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-users text-primary text-xl"></i>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Total Leads</p>
                <p className="text-2xl font-bold text-gray-900">{rows.length}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white p-6 rounded-lg shadow-lg border">
            <div className="flex items-center">
              <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-check-circle text-green-600 text-xl"></i>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Qualified</p>
                <p className="text-2xl font-bold text-gray-900">{rows.filter(r => r.status === 'Qualified').length}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-lg border">
            <div className="flex items-center">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-phone text-blue-600 text-xl"></i>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Contacted</p>
                <p className="text-2xl font-bold text-gray-900">{rows.filter(r => r.status === 'Contacted').length}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-lg border">
            <div className="flex items-center">
              <div className="w-12 h-12 bg-yellow-100 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-clock text-yellow-600 text-xl"></i>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <p className="text-2xl font-bold text-gray-900">{rows.filter(r => r.status === 'Not Contacted' || r.status === 'Attempted to Contact').length}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white p-6 rounded-lg shadow-lg border mb-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <i className="fas fa-search text-gray-400"></i>
                </div>
                <input
                  type="text"
                  placeholder="Search leads by name, company, or email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                />
              </div>
            </div>
            <div className="sm:w-48">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              >
                <option value="all">All Statuses</option>
                <option value="Qualified">Qualified</option>
                <option value="Contacted">Contacted</option>
                <option value="Attempted to Contact">Attempted to Contact</option>
                <option value="Not Contacted">Not Contacted</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-lg border overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
            </div>
            <p className="text-gray-600 text-lg">Loading leads...</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-lg m-6">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle text-red-500 mr-3"></i>
              <div>
                <h3 className="text-red-800 font-semibold">Error Loading Leads</h3>
                <p className="text-red-700">{error}</p>
              </div>
            </div>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-full mb-4">
              <i className="fas fa-users text-gray-400 text-2xl"></i>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No leads found</h3>
            <p className="text-gray-600 mb-4">
              {searchTerm || statusFilter !== 'all' 
                ? 'Try adjusting your search or filter criteria.'
                : 'Get started by importing leads from your advertising platforms.'
              }
            </p>
            {!searchTerm && statusFilter === 'all' && (
              <button className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                <i className="fas fa-file-import mr-2"></i>
                Import Leads
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-user mr-2"></i>
                    Name
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-building mr-2"></i>
                    Company
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-envelope mr-2"></i>
                    Email
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-phone mr-2"></i>
                    Phone
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-source mr-2"></i>
                    Source
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-info-circle mr-2"></i>
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-industry mr-2"></i>
                    Industry
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-calendar mr-2"></i>
                    Created
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <i className="fas fa-cog mr-2"></i>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredRows.map((row) => (
                  <tr 
                    key={row.id} 
                    className="hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
                    onClick={() => handleRowClick(row.id)}
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                          <i className="fas fa-user text-primary"></i>
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-gray-900">
                            {row.salutation ? `${row.salutation} ` : ''}{row.first_name ? `${row.first_name} ` : ''}{row.last_name ?? '-'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{row.company ?? '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{row.email ?? '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{row.phone ?? '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="bg-primary/10 text-primary px-2 py-1 rounded-full text-xs font-semibold">
                        {row.lead_source ?? '-'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStatusColor(row.status)}`}>
                        <i className={`fas ${getStatusIcon(row.status)} mr-1.5`}></i>
                        {row.status ?? 'Not Contacted'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{row.industry ?? '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center">
                        <i className="fas fa-clock mr-2 text-primary"></i>
                        {new Date(row.created_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={(e) => handleEditLead(row, e)}
                          className="bg-purple-600 text-white px-3 py-2 rounded-lg hover:bg-purple-700 transition-colors duration-200 flex items-center"
                          title="Edit Lead"
                        >
                          <i className="fas fa-edit mr-2"></i>
                          Edit Lead
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleAssignLead(row)
                          }}
                          className="bg-blue-500 text-white p-2 rounded-lg hover:bg-blue-600 transition-colors duration-200 flex items-center"
                          title="Assign Lead"
                        >
                          <i className="fas fa-user-plus"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Lead Modal */}
      {showEditModal && editingLead && (
        <EditLeadModal
          lead={editingLead}
          onClose={() => {
            setShowEditModal(false)
            setEditingLead(null)
          }}
          onSave={handleUpdateLead}
        />
      )}

      {/* Assign Lead Modal */}
      {showAssignModal && assigningLead && (
        <AssignLeadModal
          lead={assigningLead}
          assignableUsers={assignableUsers}
          loadingUsers={loadingUsers}
          onClose={() => {
            setShowAssignModal(false)
            setAssigningLead(null)
          }}
          onAssign={handleAssignLeadToUser}
        />
      )}
        </>
      )}
    </div>
  )
}

// Edit Lead Modal Component
function EditLeadModal({ 
  lead, 
  onClose, 
  onSave 
}: { 
  lead: LeadRow
  onClose: () => void
  onSave: (updatedLead: LeadRow) => void
}) {
  const [formData, setFormData] = useState({
    salutation: lead.salutation || '',
    first_name: lead.first_name || '',
    last_name: lead.last_name || '',
    company: lead.company || '',
    email: lead.email || '',
    phone: lead.phone || '',
    lead_source: lead.lead_source || '',
    status: lead.status || 'Not Contacted',
    industry: lead.industry || ''
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const updatedLead = {
      ...lead,
      ...formData
    }
    onSave(updatedLead)
  }

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-purple-50 to-purple-100 rounded-t-xl">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center mr-3">
              <i className="fas fa-edit text-white"></i>
            </div>
            <h2 className="text-xl font-semibold text-gray-900">Edit Lead</h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors duration-200 p-2 hover:bg-gray-100 rounded-lg"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Salutation */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Salutation
              </label>
              <select
                value={formData.salutation}
                onChange={(e) => handleChange('salutation', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              >
                <option value="">Select Salutation</option>
                <option value="Mr.">Mr.</option>
                <option value="Mrs.">Mrs.</option>
                <option value="Ms.">Ms.</option>
                <option value="Dr.">Dr.</option>
                <option value="Prof.">Prof.</option>
              </select>
            </div>

            {/* First Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                First Name *
              </label>
              <input
                type="text"
                value={formData.first_name}
                onChange={(e) => handleChange('first_name', e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>

            {/* Last Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Last Name *
              </label>
              <input
                type="text"
                value={formData.last_name}
                onChange={(e) => handleChange('last_name', e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>

            {/* Company */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Company
              </label>
              <input
                type="text"
                value={formData.company}
                onChange={(e) => handleChange('company', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email *
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Phone
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>

            {/* Lead Source */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Lead Source
              </label>
              <select
                value={formData.lead_source}
                onChange={(e) => handleChange('lead_source', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              >
                <option value="">Select Source</option>
                <option value="Google Ads">Google Ads</option>
                <option value="Facebook Ads">Facebook Ads</option>
                <option value="LinkedIn Ads">LinkedIn Ads</option>
                <option value="X Ads">X Ads</option>
                <option value="Website">Website</option>
                <option value="Referral">Referral</option>
                <option value="Cold Call">Cold Call</option>
                <option value="Email">Email</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => handleChange('status', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              >
                <option value="Not Contacted">Not Contacted</option>
                <option value="Contacted">Contacted</option>
                <option value="Qualified">Qualified</option>
                <option value="Unqualified">Unqualified</option>
                <option value="Converted">Converted</option>
                <option value="Lost">Lost</option>
              </select>
            </div>

            {/* Industry */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Industry
              </label>
              <input
                type="text"
                value={formData.industry}
                onChange={(e) => handleChange('industry', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end space-x-3 pt-6 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 transition-colors duration-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-3 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-lg hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors duration-200 flex items-center"
            >
              <i className="fas fa-save mr-2"></i>
              Update Lead
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Assign Lead Modal Component
function AssignLeadModal({ 
  lead, 
  assignableUsers,
  loadingUsers,
  onClose, 
  onAssign 
}: { 
  lead: LeadRow
  assignableUsers: any[]
  loadingUsers: boolean
  onClose: () => void
  onAssign: (userId: string, userName: string) => void
}) {
  const [selectedUserId, setSelectedUserId] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUserId) return

    const selectedUser = assignableUsers.find(user => user.id === selectedUserId)
    if (selectedUser) {
      onAssign(selectedUserId, selectedUser.name)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
        <div className="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-blue-100 rounded-t-xl">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center mr-3">
              <i className="fas fa-user-plus text-white"></i>
            </div>
            <h2 className="text-xl font-semibold text-gray-900">Assign Lead</h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors duration-200 p-2 hover:bg-gray-100 rounded-lg"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">
              Assign "{lead.first_name} {lead.last_name}"
            </h3>
            <p className="text-gray-600 text-sm">
              Select a user or sub-admin to assign this lead to:
            </p>
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select User *
            </label>
            {loadingUsers ? (
              <div className="flex items-center justify-center p-4 border border-gray-300 rounded-lg">
                <i className="fas fa-spinner fa-spin text-blue-600 mr-2"></i>
                <span className="text-gray-600">Loading users...</span>
              </div>
            ) : assignableUsers.length === 0 ? (
              <div className="p-4 border border-gray-300 rounded-lg text-center">
                <i className="fas fa-users text-gray-400 text-2xl mb-2"></i>
                <p className="text-gray-600">No users available for assignment</p>
              </div>
            ) : (
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a user...</option>
                {assignableUsers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} ({user.email}) - {user.role === 'sub_admin' ? 'Sub Admin' : 'User'}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 transition-colors duration-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedUserId || loadingUsers}
              className="px-6 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors duration-200 flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i className="fas fa-user-plus mr-2"></i>
              Assign Lead
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}