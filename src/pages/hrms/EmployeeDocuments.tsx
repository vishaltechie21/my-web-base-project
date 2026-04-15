import { useState, useEffect, useMemo } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { DocumentService } from '../../services/documentService'
import { supabase } from '../../../supabase/lib/supabase'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import Swal from 'sweetalert2'
import type { HRMSDocument, DocumentType } from '../../types/hrms'
import Loader from '../../components/Loader'
import { validateInputLength, sanitizeTitleInput, validateTitleInput, MAX_TITLE_LENGTH } from '../../utils/inputSanitizers'
import { format, parseISO } from 'date-fns'

export default function EmployeeDocuments() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [documents, setDocuments] = useState<HRMSDocument[]>([])
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [uploadForm, setUploadForm] = useState({
    document_type: '' as DocumentType,
    title: '',
    file: null as File | null,
    expiry_date: ''
  })
  const [titleError, setTitleError] = useState<string | null>(null)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)

  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  // Debounce search term
  const useDebounce = <T,>(value: T, delay: number): T => {
    const [debouncedValue, setDebouncedValue] = useState<T>(value)
    useEffect(() => {
      const handler = setTimeout(() => setDebouncedValue(value), delay)
      return () => clearTimeout(handler)
    }, [value, delay])
    return debouncedValue
  }

  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  // Document type filter state for stat cards
  const [selectedDocTypeFilter, setSelectedDocTypeFilter] = useState<string>('all')

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const documentService = new DocumentService(profile)

        // Determine which documents to load based on role
        let userIds: string[] = []

        if (profile.role === 'manager') {
          // Manager can see their team's documents and their own
          const { data: teamData, error: teamError } = await supabase
            .from('users')
            .select('*')
            .eq('parent_id', profile.id)
            .eq('role', 'agent')
            .order('name')

          if (!teamError && teamData) {
            const teamMemberIds = teamData.map(m => m.id)
            userIds = [profile.id, ...teamMemberIds]
          } else {
            userIds = [profile.id]
          }
        } else {
          // Agent and other roles can only see their own documents
          userIds = [profile.id]
        }

        // Load documents
        if (userIds.length > 0) {
          try {
            // For agents/other roles, pass single userId (not array) to match permission check
            const docs = profile.role === 'agent' || profile.role === 'other'
              ? await documentService.getDocuments(profile.id)
              : await documentService.getDocuments(userIds)
            setDocuments(docs)
          } catch (error) {
            console.error('Error loading documents:', error)
            setDocuments([])
          }
        } else {
          setDocuments([])
        }
      } catch (error) {
        console.error('Error loading documents:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  // Calculate document counts
  const documentCounts = useMemo(() => {
    return {
      total: documents.length,
      offer_letter: documents.filter(doc => doc.document_type === 'offer_letter').length,
      id_proof: documents.filter(doc => doc.document_type === 'id_proof').length,
      policy: documents.filter(doc => doc.document_type === 'policy').length,
      other: documents.filter(doc => ['address_proof', 'experience_certificate', 'salary_slip', 'other'].includes(doc.document_type)).length,
    }
  }, [documents])

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters)
    if (!isAutoApply) {
      setShowFilters(false)
    }
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
  }

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0
    return zohoFilters.fieldFilters.filter(f => {
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      return f.active && f.value
    }).length
  }, [zohoFilters])

  // Apply filters to documents
  const filteredDocuments = useMemo(() => {
    let filtered = [...documents]

    // Apply search filter
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter(doc => {
        const title = doc.title?.toLowerCase() || ''
        const docType = doc.document_type?.toLowerCase().replace(/_/g, ' ') || ''
        const fileName = doc.file_name?.toLowerCase() || ''

        return title.includes(searchLower) ||
          docType.includes(searchLower) ||
          fileName.includes(searchLower)
      })
    }

    // Apply document type filter from stat cards
    if (selectedDocTypeFilter !== 'all') {
      filtered = filtered.filter(doc => doc.document_type === selectedDocTypeFilter)
    }

    // Apply Zoho filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          if (filter.field === 'document_type') {
            const match = filter.operator === 'include'
              ? filtered.filter(d => filterValues.includes(d.document_type))
              : filtered.filter(d => !filterValues.includes(d.document_type))
            filtered = match
          }
        } else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
          const fromDate = filter.value.from ? new Date(filter.value.from) : null
          const toDate = filter.value.to ? new Date(filter.value.to) : null

          if (fromDate || toDate) {
            filtered = filtered.filter(d => {
              const docDate = new Date(d.created_at)
              if (fromDate && docDate < fromDate) return false
              if (toDate && docDate > toDate) return false
              return true
            })
          }
        }
      })
    }

    return filtered
  }, [documents, zohoFilters, selectedDocTypeFilter, debouncedSearchTerm])


  const handleDownload = async (documentId: string) => {
    if (!profile) return
    try {
      const documentService = new DocumentService(profile)
      const blob = await documentService.downloadDocument(documentId)
      
      const docData = filteredDocuments.find(d => d.id === documentId)
      let fileName = docData?.title || docData?.file_name || 'document'
      
      // Ensure file has correct extension
      if (docData?.file_name || docData?.file_path) {
        const sourceName = docData.file_path || docData.file_name || ''
        const extMatch = sourceName.match(/\.([a-zA-Z0-9]+)$/)
        if (extMatch && !fileName.toLowerCase().endsWith(`.${extMatch[1].toLowerCase()}`)) {
          fileName += `.${extMatch[1]}`
        }
      }

      // Open in new tab or download
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error downloading document:', error)
      await Swal.fire({
        title: 'Download Failed',
        text: error instanceof Error ? error.message : 'Failed to download document',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handlePreview = async (document: HRMSDocument) => {
    if (!profile) return
    try {
      const documentService = new DocumentService(profile)
      const dataUrl = await documentService.getDocumentDataUrl(document.id)

      const { previewDocument } = await import('../../utils/documentPreview')
      await previewDocument(dataUrl, document.mime_type, document.title || document.file_name || 'Document Preview')
    } catch (error) {
      console.error('Error previewing document:', error)
      await Swal.fire({
        title: 'Preview Failed',
        text: error instanceof Error ? error.message : 'Failed to preview document',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleUpload = async () => {
    if (!profile || !uploadForm.file) return
    try {
      const documentService = new DocumentService(profile)
      const targetUserId = profile.id // Employees upload for themselves

      await documentService.uploadDocument(
        targetUserId,
        uploadForm.file,
        uploadForm.document_type,
        {
          title: uploadForm.title,
          expiry_date: uploadForm.expiry_date || undefined
        }
      )

      await Swal.fire({
        title: 'Success!',
        text: 'Document uploaded successfully',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowUploadForm(false)
      setUploadForm({
        document_type: '' as DocumentType,
        title: '',
        file: null,
        expiry_date: ''
      })
      setHasUnsavedChanges(false)
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error uploading document:', error)
      await Swal.fire({
        title: 'Upload Failed',
        text: error instanceof Error ? error.message : 'Failed to upload document',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleCloseUploadModal = async () => {
    if (!hasUnsavedChanges) {
      setShowUploadForm(false)
      setUploadForm({
        document_type: '' as DocumentType,
        title: '',
        file: null,
        expiry_date: ''
      })
      setTitleError(null)
      return
    }

    const result = await Swal.fire({
      title: 'Unsaved changes',
      text: 'You have unsaved changes. Do you want to discard them or save changes?',
      icon: 'warning',
      showDenyButton: true,
      denyButtonText: 'Save changes',
      confirmButtonText: 'Discard',
    })

    if (result.isConfirmed) {
      setShowUploadForm(false)
      setUploadForm({
        document_type: '' as DocumentType,
        title: '',
        file: null,
        expiry_date: ''
      })
      setTitleError(null)
      setHasUnsavedChanges(false)
    } else if (result.isDenied) {
      await handleUpload()
    }
  }

  // Determine if user can upload
  const canUpload = profile?.role === 'manager' || profile?.role === 'agent' || profile?.role === 'other'

  if (loading) {
    return <Loader />
  }

  return (
    <div className="flex min-h-full">
      {/* Filter Sidebar */}
      {showFilters && (
        <div
          className="w-80 flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative"
        >
          <FilterSlidebar
            entityType="documents"
            userRole={profile?.role || 'agent'}
            userId={profile?.id || ''}
            organizationId={profile?.role === 'administrator' ? undefined : profile?.organization_id || undefined}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            activeFilterCount={activeFilterCount}
            isCollapsed={false}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1">
        <div className="mx-auto w-full max-w-7xl p-6">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-file text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Documents</h1>
                  <p className="text-neutral-600 text-lg">View and download your documents</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-3">
                {/* Search Bar */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search by title or type..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2.5 border-2 border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64 text-sm font-medium transition-all duration-200 focus:border-primary"
                  />
                </div>

                {/* Filter Toggle Button */}
                <div className="flex items-center gap-2">
                  {activeFilterCount > 0 && (
                    <button
                      onClick={handleClearFilters}
                      className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-error/10 text-error hover:bg-error/20"
                      title="Clear all active filters"
                    >
                      <i className="fas fa-times mr-1.5"></i>
                      Clear
                    </button>
                  )}
                  <button
                    data-filter-toggle="true"
                    onClick={(e) => {
                      e.stopPropagation()
                      setShowFilters(!showFilters)
                    }}
                    className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 border-2 ${showFilters
                      ? 'bg-primary text-white border-primary'
                      : 'bg-white text-primary border-primary hover:bg-primary/5'
                      } relative`}
                  >
                    <i className={`fas fa-filter mr-2 ${showFilters ? 'text-white' : 'text-primary'}`}></i>
                    {showFilters ? 'Hide Filters' : 'Show Filters'}
                    {activeFilterCount > 0 && (
                      <span className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${showFilters ? 'bg-white text-primary' : 'bg-primary text-white'}`}>
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>

                {/* Upload Button - Show if user can upload */}
                {canUpload && (
                  <button
                    onClick={() => setShowUploadForm(true)}
                    className="px-4 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-all duration-200 shadow-md hover:shadow-lg font-semibold text-sm"
                  >
                    <i className="fas fa-upload mr-2"></i>
                    Upload Document
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Active Filters Indicator */}
          {activeFilterCount > 0 && (
            <ActiveFiltersIndicator
              filterCount={activeFilterCount}
              onClear={handleClearFilters}
              onToggleFilters={() => setShowFilters(!showFilters)}
              filtersVisible={showFilters}
            />
          )}

          {/* Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
            {/* Total Documents Card */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setSelectedDocTypeFilter('all')
              }}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${selectedDocTypeFilter === 'all'
                ? 'border-primary shadow-xl scale-105'
                : 'border-transparent hover:border-primary/30 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black mb-1">Total Documents</p>
                  <p className="text-3xl font-bold text-black cursor-pointer">{documentCounts.total}</p>
                </div>
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                  <i className="fas fa-file text-black text-xl"></i>
                </div>
              </div>
            </button>

            {/* Offer Letters Card */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setSelectedDocTypeFilter('offer_letter')
              }}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${selectedDocTypeFilter === 'offer_letter'
                ? 'border-blue-500 shadow-xl scale-105'
                : 'border-transparent hover:border-blue-300 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black mb-1">Offer Letters</p>
                  <p className="text-3xl font-bold text-black cursor-pointer">{documentCounts.offer_letter}</p>
                </div>
                <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                  <i className="fas fa-file-contract text-black text-xl"></i>
                </div>
              </div>
            </button>

            {/* ID Proofs Card */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setSelectedDocTypeFilter('id_proof')
              }}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${selectedDocTypeFilter === 'id_proof'
                ? 'border-green-500 shadow-xl scale-105'
                : 'border-transparent hover:border-green-300 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black mb-1">ID Proofs</p>
                  <p className="text-3xl font-bold text-black cursor-pointer">{documentCounts.id_proof}</p>
                </div>
                <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
                  <i className="fas fa-id-card text-black text-xl"></i>
                </div>
              </div>
            </button>

            {/* Policies Card */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setSelectedDocTypeFilter('policy')
              }}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${selectedDocTypeFilter === 'policy'
                ? 'border-purple-500 shadow-xl scale-105'
                : 'border-transparent hover:border-purple-300 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black mb-1">Policies</p>
                  <p className="text-3xl font-bold text-black cursor-pointer">{documentCounts.policy}</p>
                </div>
                <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
                  <i className="fas fa-file-alt text-black text-xl"></i>
                </div>
              </div>
            </button>

            {/* Others Card */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setSelectedDocTypeFilter('other')
              }}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${selectedDocTypeFilter === 'other'
                ? 'border-orange-500 shadow-xl scale-105'
                : 'border-transparent hover:border-orange-300 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black mb-1">Others</p>
                  <p className="text-3xl font-bold text-black cursor-pointer">{documentCounts.other}</p>
                </div>
                <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center">
                  <i className="fas fa-folder text-black text-xl"></i>
                </div>
              </div>
            </button>
          </div>

          {/* Documents Table Container */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                <i className="fas fa-file-alt mr-2 text-primary"></i>
                Documents
              </h2>
              {filteredDocuments.length > 0 && (
                <div className="text-sm text-neutral-600">
                  Total: {filteredDocuments.length}
                </div>
              )}
            </div>
            {filteredDocuments.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <i className="fas fa-file text-neutral-400 text-2xl"></i>
                </div>
                <p className="text-neutral-600 text-lg mb-2">No documents found</p>
                {canUpload && (
                  <button
                    onClick={() => setShowUploadForm(true)}
                    className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
                  >
                    <i className="fas fa-upload mr-2"></i>
                    Upload Your First Document
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-neutral-200">
                      {profile?.role === 'manager' && (
                        <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Employee</th>
                      )}
                      <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Document</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Type</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Date</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Size</th>
                      <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDocuments.map((doc) => {
                      const documentWithUser = doc as HRMSDocument & { user?: { name?: string; email?: string } }
                      const isExpiringSoon = doc.expiry_date && new Date(doc.expiry_date) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) && new Date(doc.expiry_date) > new Date()
                      const isExpired = doc.expiry_date && new Date(doc.expiry_date) < new Date()
                      const employeeName = documentWithUser.user?.name || 'Unknown'
                      const employeeEmail = documentWithUser.user?.email || ''

                      return (
                        <tr key={doc.id} className="border-b border-neutral-100 hover:bg-neutral-50 transition-colors">
                          {profile?.role === 'manager' && (
                            <td className="py-3 px-4">
                              <div className="flex flex-col">
                                <span className="font-medium text-neutral-900">{employeeName}</span>
                                <span className="text-xs text-neutral-500">{employeeEmail}</span>
                              </div>
                            </td>
                          )}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              {doc.is_confidential && (
                                <i className="fas fa-lock text-error text-xs" title="Confidential"></i>
                              )}
                              <span className="font-medium text-neutral-900">{doc.title}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="capitalize text-neutral-700 text-sm">
                              {doc.document_type.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-col">
                              <span className="text-sm text-neutral-700">
                                {format(parseISO(doc.created_at), 'dd MMM yyyy')}
                              </span>
                              {isExpired ? (
                                <span className="text-[10px] text-error font-semibold uppercase">Expired</span>
                              ) : isExpiringSoon ? (
                                <span className="text-[10px] text-warning font-semibold uppercase">Expiring Soon</span>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-sm text-neutral-500">
                            {(doc.file_size / 1024).toFixed(1)} KB
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-2">
                              {(doc.mime_type.startsWith('image/') || doc.mime_type === 'application/pdf') && (
                                <button
                                  onClick={() => handlePreview(doc)}
                                  className="w-10 h-10 flex items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary hover:!text-white transition-all shadow-sm"
                                  title="View document"
                                >
                                  <i className="fas fa-eye text-sm"></i>
                                </button>
                              )}
                              <button
                                onClick={() => handleDownload(doc.id)}
                                className="w-10 h-10 flex items-center justify-center rounded-full bg-success/10 text-success hover:bg-success hover:!text-white transition-all shadow-sm"
                                title="Download document"
                              >
                                <i className="fas fa-download text-sm"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload Form Modal */}
      {showUploadForm && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={async () => {
            await handleCloseUploadModal()
          }}
        >
          <div
            className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-neutral-900">Upload Document</h2>
              <button
                type="button"
                onClick={async () => {
                  await handleCloseUploadModal()
                }}
                className="text-neutral-500 hover:text-neutral-700"
                aria-label="Close upload form"
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Document Type <span className="text-error">*</span></label>
                <select
                  value={uploadForm.document_type}
                  onChange={(e) => {
                    setUploadForm({ ...uploadForm, document_type: e.target.value as DocumentType })
                    if (!hasUnsavedChanges) {
                      setHasUnsavedChanges(true)
                    }
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">Select type</option>
                  <option value="offer_letter">Offer Letter</option>
                  <option value="id_proof">ID Proof</option>
                  <option value="address_proof">Address Proof</option>
                  <option value="experience_certificate">Experience Certificate</option>
                  <option value="salary_slip">Salary Slip</option>
                  <option value="policy">Policy</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Title <span className="text-error">*</span></label>
                <input
                  type="text"
                  value={uploadForm.title}
                  onChange={(e) => {
                    const original = e.target.value
                    const sanitized = sanitizeTitleInput(original)
                    const lengthMsg = validateInputLength(sanitized, 'title')
                    const invalidMsg = validateTitleInput(original)
                    setTitleError(lengthMsg || invalidMsg)
                    setUploadForm({ ...uploadForm, title: sanitized })
                    if (!hasUnsavedChanges) {
                      setHasUnsavedChanges(true)
                    }
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="Enter document title"
                  maxLength={MAX_TITLE_LENGTH}
                  required
                />
                {titleError && (
                  <p className="mt-1 text-xs text-error">{titleError}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">File <span className="text-error">*</span></label>
                <input
                  type="file"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null
                    const derivedTitle = file ? (uploadForm.title || file.name) : uploadForm.title
                    const sanitizedTitle = derivedTitle ? sanitizeTitleInput(derivedTitle) : derivedTitle
                    const lengthMsg = sanitizedTitle ? validateInputLength(sanitizedTitle, 'title') : null
                    const invalidMsg = derivedTitle ? validateTitleInput(derivedTitle) : null
                    setTitleError(lengthMsg || invalidMsg)
                    setUploadForm({
                      ...uploadForm,
                      file,
                      title: sanitizedTitle || ''
                    })
                    if (!hasUnsavedChanges) {
                      setHasUnsavedChanges(true)
                    }
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
                {uploadForm.file && (
                  <p className="mt-1 text-xs text-neutral-500">
                    Selected: {uploadForm.file.name} ({(uploadForm.file.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Expiry Date (Optional)</label>
                <input
                  type="date"
                  value={uploadForm.expiry_date}
                  onChange={(e) => {
                    setUploadForm({ ...uploadForm, expiry_date: e.target.value })
                    if (!hasUnsavedChanges) {
                      setHasUnsavedChanges(true)
                    }
                  }}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                <button
                  onClick={async () => {
                    await handleCloseUploadModal()
                  }}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpload}
                  disabled={!uploadForm.file || !uploadForm.document_type || !uploadForm.title || !!titleError}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Upload
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

