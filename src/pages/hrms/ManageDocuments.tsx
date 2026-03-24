import { useState, useEffect, useMemo, useRef } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'
import { DocumentService } from '../../services/documentService'
import { EmployeeService } from '../../services/employeeService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import { supabase } from '../../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import type { HRMSDocument, DocumentType } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import Loader from '../../components/Loader'
import { validateInputLength, sanitizeTitleInput, validateTitleInput } from '../../utils/inputSanitizers'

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

export default function ManageDocuments() {
    const { data: profile, loading: profileLoading } = useProfile()
    const { organizationId, loading: organizationLoading } = useHRMSOrganization()
    const [loading, setLoading] = useState(false)
    const hasInitiallyLoadedRef = useRef(false)
    const loadedForProfileOrgRef = useRef<string>('')
    const isLoadingRef = useRef(false)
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

    // Document type filter state for stat cards
    const [selectedDocTypeFilter, setSelectedDocTypeFilter] = useState<string>('all')

    // Debounce search term
    const debouncedSearchTerm = useDebounce(searchTerm, 300)

    // Role check - Only administrator, organization, and HR can access this page
    const hasAccess = profile && (profile.role === 'administrator' || profile.role === 'organization' || profile.role === 'hr')

    useEffect(() => {
        // For administrators, wait for organization hook to finish loading
        const needsOrganizationLoading = profile?.role === 'administrator'

        // Early return if still loading required data
        if (profileLoading || (needsOrganizationLoading && organizationLoading)) {
            return
        }

        // Profile is required and must have access
        if (!profile || !hasAccess) {
            setLoading(false)
            hasInitiallyLoadedRef.current = true
            loadedForProfileOrgRef.current = ''
            isLoadingRef.current = false
            return
        }

        // Compute effective organization ID when data is ready
        let effectiveOrgId: string | null
        if (profile.role === 'administrator') {
            if (organizationId === undefined) {
                // Still waiting for organizationId to resolve
                setLoading(false)
                return
            }
            effectiveOrgId = organizationId || null
        } else {
            effectiveOrgId = profile.organization_id || profile.id
        }

        const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}-${selectedEmployee || 'all'}`

        // Skip if already loaded this combination
        if (loadedForProfileOrgRef.current === currentLoadKey && hasInitiallyLoadedRef.current) {
            setLoading(false)
            isLoadingRef.current = false
            return
        }

        // Prevent concurrent loads
        if (isLoadingRef.current) {
            setLoading(false)
            return
        }

        const loadData = async () => {
            isLoadingRef.current = true
            if (!hasInitiallyLoadedRef.current) {
                setLoading(true)
            }
            try {
                const documentService = new DocumentService(profile)
                const employeeService = new EmployeeService(profile)

                // Load employees based on role
                let loadedEmployees: CrmUserProfile[] = []
                if (profile.role === 'administrator') {
                    // Administrator can see employees of selected organization
                    if (effectiveOrgId) {
                        loadedEmployees = await employeeService.getEmployeesByOrganization(effectiveOrgId, { roles: ['manager', 'agent', 'hr'] })
                    }
                } else if (profile.role === 'organization') {
                    // Organization can see all their employees
                    if (effectiveOrgId) {
                        loadedEmployees = await employeeService.getEmployeesByOrganization(effectiveOrgId, { roles: ['manager', 'agent', 'hr'] })
                    }
                } else if (profile.role === 'hr') {
                    // HR can see employees assigned to them
                    const { data: hrEmployees, error } = await supabase
                        .from('users')
                        .select('*')
                        .eq('hr_manager_id', profile.id)
                        .in('role', ['manager', 'agent'])

                    if (!error && hrEmployees) {
                        loadedEmployees = hrEmployees as CrmUserProfile[]
                    }
                }
                setEmployees(loadedEmployees)

                // Load documents
                let userIds: string[] = []
                if (selectedEmployee) {
                    userIds = [selectedEmployee]
                } else {
                    // Get all employee IDs
                    userIds = loadedEmployees.map(e => e.id)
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

                loadedForProfileOrgRef.current = currentLoadKey
                hasInitiallyLoadedRef.current = true
            } catch (error) {
                console.error('Error loading documents:', error)
                loadedForProfileOrgRef.current = currentLoadKey
                hasInitiallyLoadedRef.current = true
            } finally {
                setLoading(false)
                isLoadingRef.current = false
            }
        }

        loadData()
    }, [profile?.id, organizationId, selectedEmployee, hasAccess, organizationLoading, profile, profileLoading])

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
            if (employees.length > 0 && !uploadForm.employee_id) {
                await Swal.fire({
                    title: 'Selection Required',
                    text: 'Please select an employee to upload the document for',
                    icon: 'warning',
                    confirmButtonText: 'OK'
                })
                return
            }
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
            const dataUrl = await documentService.getDocumentDataUrl(documentId)

            const a = window.document.createElement('a')
            a.href = dataUrl
            a.target = '_blank'
            a.download = ''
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

    // Show access denied if user doesn't have permission
    if (profile && !hasAccess) {
        return (
            <div className="mx-auto w-full max-w-7xl p-6">
                <div className="text-center py-12">
                    <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
                        <i className="fas fa-ban text-error text-2xl"></i>
                    </div>
                    <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
                    <p className="text-neutral-600">You do not have permission to manage documents.</p>
                </div>
            </div>
        )
    }

    // Show loader during hooks loading OR during initial data fetch
    // Don't show if we've already loaded data (even if empty arrays)
    const isHooksLoading = profileLoading || (profile?.role === 'administrator' && organizationLoading)
    const shouldShowLoader = isHooksLoading || (loading && !hasInitiallyLoadedRef.current)

    if (shouldShowLoader) {
        return <Loader />
    }

    return (
        <div className="flex min-h-screen overflow-hidden">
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
                        organizationId={profile?.role === 'administrator' ? (organizationId || undefined) : (profile?.organization_id || undefined)}
                        onApplyFilters={handleApplyFilters}
                        onClearFilters={handleClearFilters}
                        activeFilterCount={activeFilterCount}
                        isCollapsed={isFilterCollapsed && !isFilterHovered}
                        onClose={() => setShowFilters(false)}
                    />
                </div>
            )}



            {/* Main Content */}
            <div className="flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-7xl p-6">
                    {/* Header */}
                    <div className="mb-8">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center">
                                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                                    <i className="fas fa-folder-open text-white text-xl"></i>
                                </div>
                                <div>
                                    <h1 className="text-4xl font-bold text-neutral-800 mb-2">Manage Documents</h1>
                                    <p className="text-neutral-600 text-lg">Manage and organize employee documents</p>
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

                                {/* Upload Button */}
                                <button
                                    onClick={() => setShowUploadForm(true)}
                                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
                                >
                                    <i className="fas fa-upload mr-2"></i>
                                    Upload Document
                                </button>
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

                    {/* Employee Filter */}
                    {employees.length > 0 && (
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

                    {/* Documents Table */}
                    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-lg font-semibold text-neutral-900">Documents</h2>
                            {filteredDocuments.length > 0 && (
                                <p className="text-sm text-neutral-600">
                                    Showing {filteredDocuments.length} of {documents.length} documents
                                </p>
                            )}
                        </div>
                        {filteredDocuments.length === 0 ? (
                            <div className="text-center py-12">
                                <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <i className="fas fa-file text-neutral-400 text-2xl"></i>
                                </div>
                                <p className="text-neutral-600 text-lg mb-2">No documents found</p>
                                <button
                                    onClick={() => setShowUploadForm(true)}
                                    className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
                                >
                                    <i className="fas fa-upload mr-2"></i>
                                    Upload Document
                                </button>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-neutral-200">
                                            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Employee</th>
                                            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Document</th>
                                            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Type</th>
                                            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Date</th>
                                            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Size</th>
                                            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredDocuments.map((doc) => {
                                            const employee = employees.find(e => e.id === doc.user_id)
                                            return (
                                                <tr key={doc.id} className="border-b border-neutral-100 hover:bg-neutral-50">
                                                    <td className="py-3 px-4">
                                                        <div>
                                                            <p className="font-medium text-neutral-900">{employee?.name || 'Unknown'}</p>
                                                            <p className="text-sm text-neutral-600">{employee?.email}</p>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <div className="flex items-center gap-2">
                                                            {doc.is_confidential && (
                                                                <i className="fas fa-lock text-error text-sm" title="Confidential"></i>
                                                            )}
                                                            <span className="font-medium text-neutral-900">{doc.title}</span>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <span className="capitalize text-neutral-700">{doc.document_type.replace(/_/g, ' ')}</span>
                                                    </td>
                                                    <td className="py-3 px-4 text-neutral-700">
                                                        {new Date(doc.created_at).toLocaleDateString()}
                                                    </td>
                                                    <td className="py-3 px-4 text-neutral-700">
                                                        {(doc.file_size / 1024).toFixed(1)} KB
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <div className="flex items-center gap-3">
                                                            <button
                                                                onClick={() => handlePreview(doc)}
                                                                className="w-9 h-9 flex items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all shadow-sm"
                                                                title="View document"
                                                            >
                                                                <i className="fas fa-eye text-sm"></i>
                                                            </button>
                                                            <button
                                                                onClick={() => handleDownload(doc.id)}
                                                                className="w-9 h-9 flex items-center justify-center rounded-full bg-success/10 text-success hover:bg-success hover:text-white transition-all shadow-sm"
                                                                title="Download document"
                                                            >
                                                                <i className="fas fa-download text-sm"></i>
                                                            </button>
                                                            <button
                                                                onClick={() => handleDelete(doc.id)}
                                                                className="w-9 h-9 flex items-center justify-center rounded-full bg-error/10 text-error hover:bg-error hover:text-white transition-all shadow-sm"
                                                                title="Delete document"
                                                            >
                                                                <i className="fas fa-trash text-sm"></i>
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

            {/* Upload Form Modal - Same as Documents.tsx */}
            {showUploadForm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
                        <h2 className="text-2xl font-bold text-neutral-900 mb-4">Upload Document</h2>
                        <div className="space-y-4">
                            {/* Employee Selection */}
                            {employees.length > 0 && (
                                <div>
                                    <label className="block text-sm font-medium text-neutral-700 mb-2">Employee</label>
                                    <select
                                        value={uploadForm.employee_id}
                                        onChange={(e) => setUploadForm({ ...uploadForm, employee_id: e.target.value })}
                                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                                    >
                                        <option value="">Select employee</option>
                                        {employees.map((emp) => (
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
                                    required
                                />
                                {titleError && (
                                    <p className="text-error text-sm mt-1">{titleError}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">File <span className="text-error">*</span></label>
                                <input
                                    type="file"
                                    onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                                    required
                                />
                            </div>

                            <div className="flex items-center">
                                <input
                                    type="checkbox"
                                    id="is_confidential"
                                    checked={uploadForm.is_confidential}
                                    onChange={(e) => setUploadForm({ ...uploadForm, is_confidential: e.target.checked })}
                                    className="mr-2"
                                />
                                <label htmlFor="is_confidential" className="text-sm text-neutral-700">Mark as confidential</label>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">Expiry Date (Optional)</label>
                                <input
                                    type="date"
                                    value={uploadForm.expiry_date}
                                    onChange={(e) => setUploadForm({ ...uploadForm, expiry_date: e.target.value })}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                                />
                            </div>

                            <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                                <button
                                    type="button"
                                    onClick={() => setShowUploadForm(false)}
                                    className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleUpload}
                                    disabled={!uploadForm.file || !uploadForm.document_type || !uploadForm.title || !!titleError || (employees.length > 0 && !uploadForm.employee_id)}
                                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Upload
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )
            }
        </div >
    )
}
