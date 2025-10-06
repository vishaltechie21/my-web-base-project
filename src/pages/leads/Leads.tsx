import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import './LeadsTable.css'

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function Leads() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<LeadRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    let isMounted = true
    ;(async () => {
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
  }, [])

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
    <div className="mx-auto w-full max-w-7xl max-h-screen flex flex-col">
      {/* Header */}
      <div className="mb-8 flex-shrink-0">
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
      <div className="bg-white rounded-lg shadow-lg border overflow-hidden flex-1 flex flex-col h-96 relative">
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
          <div className="overflow-x-auto overflow-y-auto h-full scroll-smooth scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100 hover:scrollbar-thumb-gray-400 relative">
            <table className="min-w-max divide-y divide-gray-200 table-auto">
              <thead className="bg-gray-50 sticky top-0 z-30">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50 z-40 w-56">
                    <div className="flex items-center">
                      <i className="fas fa-user mr-2"></i>
                      <span>Name</span>
                    </div>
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
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredRows.map((row) => (
                  <tr 
                    key={row.id} 
                    className="hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
                    onClick={() => handleRowClick(row.id)}
                  >
                    <td className="px-6 py-4 whitespace-nowrap sticky left-0 bg-white z-10 w-56">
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}