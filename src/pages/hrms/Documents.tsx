import { useState, useEffect, useMemo } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { DocumentService } from '../../services/documentService'
import { EmployeeService } from '../../services/employeeService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import { supabase } from '../../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import type { HRMSDocument, DocumentType } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import Loader from '../../components/Loader'
import { validateInputLength, sanitizeTitleInput, validateTitleInput, MAX_TITLE_LENGTH } from '../../utils/inputSanitizers'

// Extended type for documents with joined user relations
interface HRMSDocumentWithRelations extends HRMSDocument {
  user?: { id: string; name: string; email?: string } | null
  uploaded_by_user?: { id: string; name: string }
}

// Import useDebounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => {
      clearTimeout(handler)
    }
  }, [value, delay])

  return debouncedValue
}

export default function Documents() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [documents, setDocuments] = useState<HRMSDocument[]>([])
  const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [uploadForm, setUploadForm] = useState({
    employee_id: '',
    document_type: '' as DocumentType,
    title: '',
    file: null as File | null,
    is_confidential: false,
    expiry_date: ''
  })
  const [titleError, setTitleError] = useState<string | null>(null)

  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [isFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentIndex, setCurrentIndex] = useState(0)
  const [touchStart, setTouchStart] = useState<number | null>(null)
  const [touchEnd, setTouchEnd] = useState<number | null>(null)

  // Document type filter state for stat cards
  const [selectedDocTypeFilter, setSelectedDocTypeFilter] = useState<string>('all')

  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const documentService = new DocumentService(profile)
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        // Load employees based on role
        let loadedEmployees: CrmUserProfile[] = []
        if (profile.role === 'administrator') {
          // Admin can see all organizations - we'll load employees when they select an organization
          loadedEmployees = []
        } else if (profile.role === 'organization') {
          // Organization can see all their employees
          if (organizationId) {
            loadedEmployees = await employeeService.getEmployeesByOrganization(organizationId)
          }
        } else if (profile.role === 'manager') {
          // Manager can see their team (agents under them) and themselves
          const { data: teamData, error: teamError } = await supabase
            .from('users')
            .select('*')
            .eq('parent_id', profile.id)
            .eq('role', 'agent')
            .order('name')

          if (!teamError && teamData) {
            loadedEmployees = teamData as CrmUserProfile[]
          }
          // Include manager themselves in the employees list for document viewing
          loadedEmployees = [profile, ...loadedEmployees]
        } else if (profile.role === 'agent') {
          // Agent can only see themselves
          loadedEmployees = [profile]
        }
        setEmployees(loadedEmployees)

        // Load documents based on role
        let userIds: string[] = []
        if (profile.role === 'administrator') {
          // Admin needs to select an employee or organization first
          if (selectedEmployee) {
            userIds = [selectedEmployee]
          } else {
            // For admin, we might want to show all or nothing
            setDocuments([])
            setLoading(false)
            return
          }
        } else if (profile.role === 'organization') {
          // Organization can see all their employees' documents
          if (selectedEmployee) {
            userIds = [selectedEmployee]
          } else {
            // Get all employee IDs
            userIds = loadedEmployees.map(e => e.id)
          }
        } else if (profile.role === 'manager') {
          // Manager can see their team's documents and their own
          if (selectedEmployee) {
            userIds = [selectedEmployee]
          } else {
            // Include manager's own ID along with team members
            userIds = [profile.id, ...loadedEmployees.map(e => e.id)]
          }
        } else {
          // Agent can only see their own documents
          userIds = [profile.id]
        }

        // Load documents for all user IDs
        if (userIds.length > 0) {
          try {
            const docs = await documentService.getDocuments(userIds)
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
  }, [profile, selectedEmployee])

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

  // Apply filters and search to documents
  const filteredDocuments = useMemo(() => {
    let filtered = [...documents]

    // Apply search filter
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter(doc => {
        const employee = employees.find(e => e.id === doc.user_id)
        const employeeName = employee?.name?.toLowerCase() || ''
        const title = doc.title?.toLowerCase() || ''
        const docType = doc.document_type?.toLowerCase() || ''
        const fileName = doc.file_name?.toLowerCase() || ''

        return employeeName.includes(searchLower) ||
          title.includes(searchLower) ||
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
          if (filter.field === 'user_id') {
            const match = filter.operator === 'include'
              ? filtered.filter(d => filterValues.includes(d.user_id))
              : filtered.filter(d => !filterValues.includes(d.user_id))
            filtered = match
          } else if (filter.field === 'document_type') {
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
  }, [documents, zohoFilters, debouncedSearchTerm, employees, selectedDocTypeFilter])

  // Minimum swipe distance (in pixels)
  const minSwipeDistance = 50

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null)
    setTouchStart(e.targetTouches[0].clientX)
  }

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX)
  }

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return

    const distance = touchStart - touchEnd
    const isLeftSwipe = distance > minSwipeDistance
    const isRightSwipe = distance < -minSwipeDistance

    if (isLeftSwipe && currentIndex < filteredDocuments.length - 1) {
      setCurrentIndex(currentIndex + 1)
    }
    if (isRightSwipe && currentIndex > 0) {
      setCurrentIndex(currentIndex - 1)
    }
  }

  // Reset index when filtered documents change
  useEffect(() => {
    setCurrentIndex(0)
  }, [filteredDocuments.length])

  const handleApplyFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    setShowFilters(false)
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

  const handleUpload = async () => {
    if (!profile || !uploadForm.file) return
    try {
      const documentService = new DocumentService(profile)
      const targetUserId = uploadForm.employee_id || profile.id

      await documentService.uploadDocument(
        targetUserId,
        uploadForm.file,
        uploadForm.document_type,
        {
          title: uploadForm.title,
          is_confidential: uploadForm.is_confidential,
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
        employee_id: '',
        document_type: '' as DocumentType,
        title: '',
        file: null,
        is_confidential: false,
        expiry_date: ''
      })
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

  const handleDownload = async (documentId: string) => {
    if (!profile) return
    try {
      const documentService = new DocumentService(profile)
      const url = await documentService.getDocumentDataUrl(documentId)

      // Open in new tab or download
      const a = document.createElement('a')
      a.href = url
      a.target = '_blank'
      a.download = '' // Let browser decide download behavior
      a.click()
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

      // Check if it's an image or PDF
      const isImage = document.mime_type?.startsWith('image/')
      const isPdf = document.mime_type?.includes('pdf')

      if (isImage || isPdf) {
        // Open in modal for preview
        await Swal.fire({
          title: document.title,
          html: isImage
            ? `<div class="flex justify-center p-2 bg-neutral-100 rounded-lg overflow-hidden">
                 <img src="${dataUrl}" alt="${document.title}" style="max-width: 100%; max-height: 70vh; object-fit: contain; border-radius: 8px;" />
               </div>`
            : `<div class="w-full h-[75vh] rounded-lg overflow-hidden border border-neutral-200">
                 <iframe src="${dataUrl}" style="width: 100%; height: 100%; border: none;"></iframe>
               </div>`,
          width: isPdf ? '90%' : 'auto',
          showCloseButton: true,
          showConfirmButton: false,
          customClass: {
            popup: 'document-preview-modal p-0 overflow-hidden'
          }
        })
      } else {
        // For other file types, show a message instead of auto-downloading
        await Swal.fire({
          title: 'Preview Not Supported',
          text: 'This file type cannot be previewed directly. Would you like to download it instead?',
          icon: 'info',
          showCancelButton: true,
          confirmButtonText: '<i class="fas fa-download mr-2"></i>Download',
          cancelButtonText: 'Cancel',
          confirmButtonColor: '#3b82f6'
        }).then((result) => {
          if (result.isConfirmed) {
            handleDownload(document.id)
          }
        })
      }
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

  const getDocumentPreviewUrl = (document: HRMSDocument): string | null => {
    // If document has base64 data, return data URL
    if (document.file_data) {
      return `data:${document.mime_type};base64,${document.file_data}`
    }
    return null
  }

  const handleDelete = async (documentId: string) => {
    if (!profile) return

    const result = await Swal.fire({
      title: 'Delete Document?',
      text: 'This action cannot be undone',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444'
    })

    if (!result.isConfirmed) return

    try {
      const documentService = new DocumentService(profile)
      await documentService.deleteDocument(documentId)

      await Swal.fire({
        title: 'Deleted!',
        text: 'Document has been deleted',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error deleting document:', error)
      await Swal.fire({
        title: 'Delete Failed',
        text: error instanceof Error ? error.message : 'Failed to delete document',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Determine if user can upload
  const canUpload = profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'agent'

  // Determine if user can delete
  const canDelete = profile?.role === 'administrator' || profile?.role === 'organization'

  if (loading) {
    return <Loader />
  }

  return (
    <div className="">
      {/* Filter Sidebar */}
      {showFilters && (
        <div
          className={`${(isFilterCollapsed && !isFilterHovered) ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <FilterSlidebar
            entityType="documents"
            userRole={profile?.role || 'agent'}
            userId={profile?.id || ''}
            organizationId={profile?.role === 'administrator' ? undefined : profile?.organization_id || undefined}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            activeFilterCount={activeFilterCount}
            isCollapsed={isFilterCollapsed && !isFilterHovered}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        <div className="mx-auto w-full max-w-7xl p-6">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-file text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">Document Management</h1>
                  <p className="text-neutral-600 text-lg">Manage employee documents</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-3">
                {/* Search Bar */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search documents by name, type, employee..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                {/* Filter Toggle Button */}
                <button
                  data-filter-toggle="true"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (activeFilterCount > 0) {
                      setShowFilters(true)
                    } else {
                      setShowFilters(!showFilters)
                    }
                  }}
                  className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50 relative"
                >
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  {activeFilterCount > 0 ? 'Show Filters' : (showFilters ? 'Hide Filters' : 'Show Filters')}
                  {activeFilterCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {/* Upload Button - Only show if user can upload */}
                {canUpload && (
                  <button
                    onClick={() => setShowUploadForm(true)}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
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
            <div
              onClick={() => setSelectedDocTypeFilter('all')}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedDocTypeFilter === 'all'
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
            </div>

            {/* Offer Letters Card */}
            <div
              onClick={() => setSelectedDocTypeFilter('offer_letter')}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedDocTypeFilter === 'offer_letter'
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
            </div>

            {/* ID Proofs Card */}
            <div
              onClick={() => setSelectedDocTypeFilter('id_proof')}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedDocTypeFilter === 'id_proof'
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
            </div>

            {/* Policies Card */}
            <div
              onClick={() => setSelectedDocTypeFilter('policy')}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedDocTypeFilter === 'policy'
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
            </div>

            {/* Others Card */}
            <div
              onClick={() => setSelectedDocTypeFilter('other')}
              className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedDocTypeFilter === 'other'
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
            </div>
          </div>

          {/* Employee Filter - Only for Admin/Organization/Manager */}
          {employees.length > 0 && (profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
              <label className="block text-sm font-medium text-neutral-700 mb-2">Employee</label>
              <select
                value={selectedEmployee || ''}
                onChange={(e) => setSelectedEmployee(e.target.value || null)}
                className="w-full max-w-md px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">All Employees</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                    {emp.email ? ` (${emp.email})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Documents Swipeable Container */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900">Documents</h2>
              {filteredDocuments.length > 0 && (
                <div className="text-sm text-neutral-600">
                  {currentIndex + 1} / {filteredDocuments.length}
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
              <div
                className="relative overflow-hidden"
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
              >
                <div
                  className="flex transition-transform duration-300 ease-in-out"
                  style={{ transform: `translateX(-${currentIndex * 100}%)` }}
                >
                  {filteredDocuments.map((doc) => {
                    // Get employee name from joined data or employees list
                    const docWithRelations = doc as HRMSDocumentWithRelations
                    const employeeName = docWithRelations.user?.name ||
                      employees.find(e => e.id === doc.user_id)?.name ||
                      (doc.user_id === profile?.id ? profile?.name : 'Unknown')
                    const uploadedByName = docWithRelations.uploaded_by_user?.name || 'Unknown'
                    const isExpiringSoon = doc.expiry_date && new Date(doc.expiry_date) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) && new Date(doc.expiry_date) > new Date()
                    const isExpired = doc.expiry_date && new Date(doc.expiry_date) < new Date()

                    return (
                      <div
                        key={doc.id}
                        className="w-full flex-shrink-0 px-2"
                      >
                        <div className="border border-neutral-200 rounded-lg p-6 hover:shadow-md transition-shadow bg-white max-w-2xl mx-auto">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center flex-1">
                              {/* Show image preview if available, otherwise show icon */}
                              {getDocumentPreviewUrl(doc) && doc.mime_type.startsWith('image/') ? (
                                <div className="w-16 h-16 rounded-lg overflow-hidden mr-3 flex-shrink-0 border border-neutral-200">
                                  <img
                                    src={getDocumentPreviewUrl(doc)!}
                                    alt={doc.title}
                                    className="w-full h-full object-cover cursor-pointer hover:opacity-80 transition-opacity"
                                    onClick={() => handlePreview(doc)}
                                  />
                                </div>
                              ) : (
                                <div className={`w-12 h-12 rounded-lg flex items-center justify-center mr-3 ${doc.is_confidential ? 'bg-error/10' : 'bg-primary/10'
                                  }`}>
                                  <i className={`fas fa-file text-2xl ${doc.is_confidential ? 'text-error' : 'text-primary'
                                    }`}></i>
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <h3 className="font-semibold text-neutral-900 truncate" title={doc.title}>{doc.title}</h3>
                                <p className="text-sm text-neutral-600 capitalize">{doc.document_type.replace(/_/g, ' ')}</p>
                                {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                                  <p className="text-xs text-neutral-500 mt-1">
                                    <i className="fas fa-user mr-1"></i>
                                    {employeeName}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              {doc.is_confidential && (
                                <i className="fas fa-lock text-error text-sm" title="Confidential"></i>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 pt-3 border-t border-neutral-200">
                            <div className="flex items-center justify-between text-xs text-neutral-500 mb-2">
                              <span>{new Date(doc.created_at).toLocaleDateString()}</span>
                              <span>{(doc.file_size / 1024).toFixed(1)} KB</span>
                            </div>
                            {(profile?.role === 'administrator' || profile?.role === 'organization') && (
                              <p className="text-xs text-neutral-500 mb-2">
                                Uploaded by: {uploadedByName}
                              </p>
                            )}
                            {isExpired && (
                              <div className="mb-2 px-2 py-1 bg-error/10 text-error rounded text-xs">
                                <i className="fas fa-exclamation-circle mr-1"></i>
                                Expired: {new Date(doc.expiry_date!).toLocaleDateString()}
                              </div>
                            )}
                            {isExpiringSoon && !isExpired && (
                              <div className="mb-2 px-2 py-1 bg-warning/10 text-warning rounded text-xs">
                                <i className="fas fa-exclamation-triangle mr-1"></i>
                                Expires: {new Date(doc.expiry_date!).toLocaleDateString()}
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              {(getDocumentPreviewUrl(doc) && (doc.mime_type.startsWith('image/') || doc.mime_type === 'application/pdf')) ? (
                                <button
                                  onClick={() => handlePreview(doc)}
                                  className="flex-1 px-3 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm"
                                >
                                  <i className="fas fa-eye mr-1"></i>
                                  Preview
                                </button>
                              ) : null}
                              <button
                                onClick={() => handleDownload(doc.id)}
                                className={`px-3 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm ${(getDocumentPreviewUrl(doc) && (doc.mime_type.startsWith('image/') || doc.mime_type === 'application/pdf'))
                                  ? ''
                                  : 'flex-1'
                                  }`}
                              >
                                <i className="fas fa-download mr-1"></i>
                                Download
                              </button>
                              {canDelete && (
                                <button
                                  onClick={() => handleDelete(doc.id)}
                                  className="px-3 py-2 bg-error text-white rounded-lg hover:bg-error/90 transition-colors text-sm"
                                  title="Delete document"
                                >
                                  <i className="fas fa-trash"></i>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Navigation Buttons */}
                {filteredDocuments.length > 1 && (
                  <div className="flex items-center justify-center gap-4 mt-6">
                    <button
                      onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))}
                      disabled={currentIndex === 0}
                      className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-chevron-left mr-2"></i>
                      Previous
                    </button>

                    {/* Pagination Dots */}
                    <div className="flex items-center gap-2">
                      {filteredDocuments.map((_, index) => (
                        <button
                          key={index}
                          onClick={() => setCurrentIndex(index)}
                          className={`w-2 h-2 rounded-full transition-all ${index === currentIndex ? 'bg-primary w-8' : 'bg-neutral-300'
                            }`}
                          aria-label={`Go to document ${index + 1}`}
                        />
                      ))}
                    </div>

                    <button
                      onClick={() => setCurrentIndex(Math.min(filteredDocuments.length - 1, currentIndex + 1))}
                      disabled={currentIndex === filteredDocuments.length - 1}
                      className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Next
                      <i className="fas fa-chevron-right ml-2"></i>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload Form Modal */}
      {showUploadForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold text-neutral-900 mb-4">Upload Document</h2>
            <div className="space-y-4">
              {/* Employee Selection - Only for Admin/Organization/Manager */}
              {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && employees.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">Employee</label>
                  <select
                    value={uploadForm.employee_id}
                    onChange={(e) => setUploadForm({ ...uploadForm, employee_id: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="">{profile?.role === 'manager' ? 'Self (My Documents)' : 'Select employee'}</option>
                    {employees
                      .filter(emp => profile?.role === 'manager' ? emp.id !== profile.id : true)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>{emp.name}</option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Document Type <span className="text-error">*</span></label>
                <select
                  value={uploadForm.document_type}
                  onChange={(e) => setUploadForm({ ...uploadForm, document_type: e.target.value as DocumentType })}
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

              {/* Additional options for Admin/Organization */}
              {(profile?.role === 'administrator' || profile?.role === 'organization') && (
                <>
                  <div className="flex items-center">
                    <input
                      type="checkbox"
                      checked={uploadForm.is_confidential}
                      onChange={(e) => setUploadForm({ ...uploadForm, is_confidential: e.target.checked })}
                      className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                    />
                    <label className="ml-2 text-sm text-neutral-700">Mark as confidential</label>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">Expiry Date (Optional)</label>
                    <input
                      type="date"
                      value={uploadForm.expiry_date}
                      onChange={(e) => setUploadForm({ ...uploadForm, expiry_date: e.target.value })}
                      min={new Date().toISOString().split('T')[0]}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                <button
                  onClick={() => {
                    setShowUploadForm(false)
                    setUploadForm({
                      employee_id: '',
                      document_type: '' as DocumentType,
                      title: '',
                      file: null,
                      is_confidential: false,
                      expiry_date: ''
                    })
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
