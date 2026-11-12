import { useState, useEffect, useMemo, useCallback } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { DocumentService } from '@shared/api/documentService'
import { EmployeeService } from '@shared/api/employeeService'
import { useActivityLog } from '@shared/hooks/useActivityLog'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '@shared/components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '@shared/components/filters/ActiveFiltersIndicator'
import Swal from 'sweetalert2'
import type { HRMSDocument, DocumentType } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import Loader from '@shared/components/Loader'
import {
  validateInputLength,
  sanitizeTitleInput,
  validateTitleInput,
  MAX_TITLE_LENGTH
} from '@shared/utils/inputSanitizers'
import { format, parseISO } from 'date-fns'
import { StatCard } from '@shared/components/StatCards'

type StatVariant = React.ComponentProps<typeof StatCard>['variant']
type DocWithUser = HRMSDocument & { user?: { name?: string; email?: string } }

interface UploadFormState {
  employee_id: string
  document_type: DocumentType
  title: string
  file: File | null
  expiry_date: string
  is_confidential: boolean
}

const EMPTY_UPLOAD_FORM: UploadFormState = {
  employee_id: '',
  document_type: '' as DocumentType,
  title: '',
  file: null,
  expiry_date: '',
  is_confidential: false
}

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

// The "Others" card groups several types together
const OTHER_TYPES = ['address_proof', 'experience_certificate', 'salary_slip', 'other']

const matchesTypeFilter = (type: string, filter: string) => {
  if (filter === 'all') return true
  if (filter === 'other') return OTHER_TYPES.includes(type)
  return type === filter
}

const STAT_CARDS: { key: string; title: string; icon: string; variant: StatVariant }[] = [
  { key: 'all', title: 'Total Documents', icon: 'fas fa-file', variant: 'primary' },
  { key: 'offer_letter', title: 'Offer Letters', icon: 'fas fa-file-contract', variant: 'info' },
  { key: 'id_proof', title: 'ID Proofs', icon: 'fas fa-id-card', variant: 'success' },
  { key: 'policy', title: 'Policies', icon: 'fas fa-file-alt', variant: 'primary' },
  { key: 'other', title: 'Others', icon: 'fas fa-folder', variant: 'warning' }
]

// text-base on mobile stops iOS from zooming into the field on focus
const inputClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm'

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value)
  useEffect(() => {
    const handler = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])
  return debounced
}

const getExpiryState = (doc: HRMSDocument): 'expired' | 'soon' | null => {
  if (!doc.expiry_date) return null
  const expiry = new Date(doc.expiry_date)
  const now = new Date()
  if (expiry < now) return 'expired'
  if (expiry <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)) return 'soon'
  return null
}

const formatDocType = (type: string) => type.replace(/_/g, ' ')
const formatSize = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function ExpiryBadge({ state }: { state: 'expired' | 'soon' | null }) {
  if (!state) return null
  return state === 'expired' ? (
    <span className="text-[10px] font-semibold uppercase text-error">Expired</span>
  ) : (
    <span className="text-[10px] font-semibold uppercase text-warning">Expiring Soon</span>
  )
}

function DocActions({
  doc,
  canDelete,
  onPreview,
  onDownload,
  onDelete
}: {
  doc: HRMSDocument
  canDelete: boolean
  onPreview: () => void
  onDownload: () => void
  onDelete: () => void
}) {
  const btn =
    'flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-all cursor-pointer'
  const canPreview = doc.mime_type.startsWith('image/') || doc.mime_type === 'application/pdf'

  return (
    <div className="flex items-center justify-end gap-2">
      {canPreview && (
        <button
          onClick={onPreview}
          className={`${btn} bg-primary/10 text-primary hover:text-primary-dark`}
          title="View document"
          aria-label="View document"
        >
          <i className="fas fa-eye text-sm"></i>
        </button>
      )}
      <button
        onClick={onDownload}
        className={`${btn} bg-success/10 text-success hover:text-success-dark`}
        title="Download document"
        aria-label="Download document"
      >
        <i className="fas fa-download text-sm"></i>
      </button>
      {canDelete && (
        <button
          onClick={onDelete}
          className={`${btn} bg-error/10 text-error hover:text-error-dark`}
          title="Delete document"
          aria-label="Delete document"
        >
          <i className="fas fa-trash text-sm"></i>
        </button>
      )}
    </div>
  )
}

function FormField({
  label,
  required,
  hint,
  children
}: {
  label: string
  required?: boolean
  hint?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-neutral-700">
        {label} {required && <span className="text-error">*</span>}
      </label>
      {children}
      {hint}
    </div>
  )
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function EmployeeDocuments() {
  const { data: profile } = useProfile()
  const { logActivity, flushLogs } = useActivityLog()
  const [loading, setLoading] = useState(true)
  const [documents, setDocuments] = useState<HRMSDocument[]>([])
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadForm, setUploadForm] = useState<UploadFormState>({ ...EMPTY_UPLOAD_FORM })
  const [titleError, setTitleError] = useState<string | null>(null)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)

  const [showFilters, setShowFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const debouncedSearchTerm = useDebounce(searchTerm, 300)
  const [selectedDocTypeFilter, setSelectedDocTypeFilter] = useState<string>('all')

  const isOrgOrAdmin = profile?.role === 'organization' || profile?.role === 'administrator'
  const showEmployeeColumn = isOrgOrAdmin || profile?.role === 'manager'
  const canUpload =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'manager' ||
    profile?.role === 'agent' ||
    profile?.role === 'other'
  const canDelete = isOrgOrAdmin

  /* ----------------------------- Data ----------------------------- */

  const loadData = useCallback(async () => {
    if (!profile) return
    setLoading(true)
    try {
      const documentService = new DocumentService(profile)
      const employeeService = new EmployeeService(profile)

      if (profile.role === 'organization' || profile.role === 'administrator') {
        const orgId = profile.organization_id || profile.id
        if (orgId) {
          const loaded = await employeeService.getEmployeesByOrganization(orgId, {
            roles: ['manager', 'agent', 'hr', 'organization', 'other']
          })
          setEmployees(loaded)
        }
      }

      let docs: HRMSDocument[] = []
      if (profile.role === 'organization') {
        const orgId = profile.organization_id || profile.id
        docs = await documentService.getDocuments(undefined, undefined, orgId)
      } else if (profile.role === 'administrator') {
        docs = await documentService.getDocuments()
      } else if (profile.role === 'manager') {
        // Manager sees own + team documents
        try {
          const teamData = await employeeService.getEmployeesByOrganization(
            profile.organization_id || profile.id,
            { reporting_manager_id: profile.id, roles: ['agent'] }
          )
          const userIds = [profile.id, ...teamData.map((m) => m.id)]
          docs = await documentService.getDocuments(userIds)
        } catch (teamError) {
          console.error('Error loading team member IDs:', teamError)
          docs = await documentService.getDocuments(profile.id)
        }
      } else {
        docs = await documentService.getDocuments(profile.id)
      }
      setDocuments(docs)
    } catch (error) {
      console.error('Error loading documents:', error)
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    void loadData()
  }, [loadData])

  /* ----------------------------- Derived ----------------------------- */

  const documentCounts = useMemo(
    () => ({
      all: documents.length,
      offer_letter: documents.filter((d) => d.document_type === 'offer_letter').length,
      id_proof: documents.filter((d) => d.document_type === 'id_proof').length,
      policy: documents.filter((d) => d.document_type === 'policy').length,
      other: documents.filter((d) => OTHER_TYPES.includes(d.document_type)).length
    }),
    [documents]
  )

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0
    return zohoFilters.fieldFilters.filter((f) => {
      if (f.type === 'multiselect') return f.active && Array.isArray(f.value) && f.value.length > 0
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      return f.active && f.value
    }).length
  }, [zohoFilters])

  const filteredDocuments = useMemo(() => {
    let filtered = [...documents]

    if (debouncedSearchTerm) {
      const q = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter((doc) => {
        const title = doc.title?.toLowerCase() || ''
        const docType = doc.document_type?.toLowerCase().replace(/_/g, ' ') || ''
        const fileName = doc.file_name?.toLowerCase() || ''
        return title.includes(q) || docType.includes(q) || fileName.includes(q)
      })
    }

    filtered = filtered.filter((doc) => matchesTypeFilter(doc.document_type, selectedDocTypeFilter))

    if (zohoFilters?.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const values = filter.value as string[]
          if (filter.field === 'document_type') {
            filtered = filtered.filter((d) =>
              filter.operator === 'include'
                ? values.includes(d.document_type)
                : !values.includes(d.document_type)
            )
          }
        } else if (
          filter.type === 'daterange' &&
          filter.value &&
          typeof filter.value === 'object' &&
          'from' in filter.value &&
          'to' in filter.value
        ) {
          const from = filter.value.from ? new Date(filter.value.from) : null
          const to = filter.value.to ? new Date(filter.value.to) : null
          if (from || to) {
            filtered = filtered.filter((d) => {
              const docDate = new Date(d.created_at)
              if (from && docDate < from) return false
              if (to && docDate > to) return false
              return true
            })
          }
        }
      })
    }

    return filtered
  }, [documents, zohoFilters, selectedDocTypeFilter, debouncedSearchTerm])

  /* ----------------------------- Filter handlers ----------------------------- */

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters)
    if (!isAutoApply) setShowFilters(false)
  }

  const handleClearFilters = () => setZohoFilters(null)

  /* ----------------------------- Document actions ----------------------------- */

  const handleDownload = async (documentId: string) => {
    if (!profile) return
    try {
      const documentService = new DocumentService(profile)
      const blob = await documentService.downloadDocument(documentId)

      const docData = filteredDocuments.find((d) => d.id === documentId)
      let fileName = docData?.title || docData?.file_name || 'document'

      if (docData?.file_name || docData?.file_path) {
        const sourceName = docData.file_path || docData.file_name || ''
        const extMatch = sourceName.match(/\.([a-zA-Z0-9]+)$/)
        if (extMatch && !fileName.toLowerCase().endsWith(`.${extMatch[1].toLowerCase()}`)) {
          fileName += `.${extMatch[1]}`
        }
      }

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

  const handlePreview = async (doc: HRMSDocument) => {
    if (!profile) return
    try {
      const documentService = new DocumentService(profile)
      const dataUrl = await documentService.getDocumentDataUrl(doc.id)

      const { previewDocument } = await import('@hrms/documents/utils/documentPreview')
      await previewDocument(dataUrl, doc.mime_type, doc.title || doc.file_name || 'Document Preview')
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

  const resetUploadForm = () => {
    setShowUploadForm(false)
    setUploadForm({ ...EMPTY_UPLOAD_FORM })
    setTitleError(null)
    setHasUnsavedChanges(false)
  }

  const canSubmitUpload =
    !isUploading &&
    !!uploadForm.file &&
    !!uploadForm.document_type &&
    !!uploadForm.title &&
    !titleError &&
    !(isOrgOrAdmin && !uploadForm.employee_id)

  const handleUpload = async () => {
    if (!profile || !uploadForm.file) return
    try {
      setIsUploading(true)
      const documentService = new DocumentService(profile)
      const targetUserId = uploadForm.employee_id || profile.id

      await documentService.uploadDocument(targetUserId, uploadForm.file, uploadForm.document_type, {
        title: uploadForm.title,
        is_confidential: uploadForm.is_confidential,
        expiry_date: uploadForm.expiry_date || undefined
      })

      await Swal.fire({
        title: 'Success!',
        text: 'Document uploaded successfully',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      logActivity('document_uploaded', 'action', {
        document_type: uploadForm.document_type,
        title: uploadForm.title || uploadForm.file?.name
      })
      await flushLogs()

      resetUploadForm()
      // Refetch instead of a full page reload
      await loadData()
    } catch (error) {
      console.error('Error uploading document:', error)
      await Swal.fire({
        title: 'Upload Failed',
        text: error instanceof Error ? error.message : 'Failed to upload document',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setIsUploading(false)
    }
  }

  const handleCloseUploadModal = async () => {
    if (!hasUnsavedChanges) {
      resetUploadForm()
      return
    }

    const result = await Swal.fire({
      title: 'Unsaved changes',
      text: 'You have unsaved changes. Do you want to discard them or save changes?',
      icon: 'warning',
      showDenyButton: true,
      denyButtonText: 'Save changes',
      confirmButtonText: 'Discard'
    })

    if (result.isConfirmed) {
      resetUploadForm()
    } else if (result.isDenied) {
      if (!canSubmitUpload) {
        await Swal.fire('Incomplete form', 'Please fill in all required fields before saving.', 'info')
        return
      }
      await handleUpload()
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

      const deletedDoc = documents.find((d) => d.id === documentId)
      logActivity('document_deleted', 'action', {
        document_id: documentId,
        title: deletedDoc?.title || 'Unknown',
        document_type: deletedDoc?.document_type || 'unknown'
      })
      await flushLogs()

      await Swal.fire({
        title: 'Deleted!',
        text: 'Document has been deleted',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      await loadData()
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

  const markDirty = () => {
    if (!hasUnsavedChanges) setHasUnsavedChanges(true)
  }

  /* ----------------------------- Render ----------------------------- */

  if (loading) return <Loader />

  const pageTitle = isOrgOrAdmin ? 'Organization Documents' : 'My Documents'
  const pageSubtitle = isOrgOrAdmin
    ? 'View and manage organization documents'
    : 'View and download your documents'

  return (
    <div className="flex min-h-full">
      {/* Filter sidebar: slide-in drawer on mobile, inline column on desktop */}
      {showFilters && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setShowFilters(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-40 w-[88%] max-w-sm overflow-y-auto bg-white shadow-xl lg:static lg:z-auto lg:mr-5 lg:w-80 lg:max-w-none lg:flex-shrink-0 lg:overflow-hidden lg:rounded-lg lg:border-r lg:border-neutral-200 lg:shadow-lg">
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
          </aside>
        </>
      )}

      {/* min-w-0 stops wide content from stretching the page on mobile */}
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:p-6">
          {/* Header */}
          <div className="mb-5 sm:mb-8">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg sm:h-12 sm:w-12">
                  <i className="fas fa-file text-lg text-white sm:text-xl"></i>
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
                    {pageTitle}
                  </h1>
                  <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">{pageSubtitle}</p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative w-full sm:w-64">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search by title or type..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full rounded-lg border-2 border-neutral-200 py-2.5 pl-10 pr-4 text-base font-medium transition-all duration-200 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm"
                  />
                </div>

                <div className="flex items-center gap-2">
                  {activeFilterCount > 0 && (
                    <button
                      onClick={handleClearFilters}
                      className="inline-flex items-center rounded-lg bg-error/10 px-4 py-2.5 text-sm font-semibold text-error transition-all hover:bg-error/20 cursor-pointer"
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
                    className={`relative inline-flex flex-1 items-center justify-center rounded-lg border-2 px-4 py-2.5 text-sm font-semibold transition-all duration-200 cursor-pointer sm:flex-none ${
                      showFilters
                        ? 'border-primary bg-primary text-white'
                        : 'border-primary bg-white text-primary hover:bg-primary/5'
                    }`}
                  >
                    <i className="fas fa-filter mr-2"></i>
                    {showFilters ? 'Hide Filters' : 'Show Filters'}
                    {activeFilterCount > 0 && (
                      <span
                        className={`ml-2 rounded-full px-2 py-0.5 text-xs font-bold ${
                          showFilters ? 'bg-white text-primary' : 'bg-primary text-white'
                        }`}
                      >
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>

                {canUpload && (
                  <button
                    onClick={() => setShowUploadForm(true)}
                    className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-md transition-all duration-200 hover:bg-primary/90 hover:shadow-lg cursor-pointer"
                  >
                    <i className="fas fa-upload mr-2"></i>
                    Upload Document
                  </button>
                )}
              </div>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <div className="mb-4">
              <ActiveFiltersIndicator
                filterCount={activeFilterCount}
                onClear={handleClearFilters}
                onToggleFilters={() => setShowFilters(!showFilters)}
                filtersVisible={showFilters}
              />
            </div>
          )}

          {/* Stat cards */}
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {STAT_CARDS.map((card) => (
              <StatCard
                key={card.key}
                title={card.title}
                value={documentCounts[card.key as keyof typeof documentCounts]}
                icon={card.icon}
                onClick={() => setSelectedDocTypeFilter(card.key)}
                isActive={selectedDocTypeFilter === card.key}
                variant={card.variant}
                minimal={true}
              />
            ))}
          </div>

          {/* Documents */}
          <div className="overflow-hidden rounded-xl border bg-background-secondary shadow-lg">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 px-4 py-4 sm:px-6">
              <h2 className="flex items-center text-lg font-semibold text-neutral-900">
                <i className="fas fa-file-alt mr-2 text-primary"></i>
                Documents
              </h2>
              {filteredDocuments.length > 0 && (
                <span className="text-sm text-neutral-600">Total: {filteredDocuments.length}</span>
              )}
            </div>

            {filteredDocuments.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100">
                  <i className="fas fa-file text-2xl text-neutral-400"></i>
                </div>
                <p className="mb-2 text-lg text-neutral-600">No documents found</p>
                {canUpload && (
                  <button
                    onClick={() => setShowUploadForm(true)}
                    className="mt-4 rounded-lg bg-primary px-4 py-2.5 text-sm text-white transition-colors hover:bg-primary/90 cursor-pointer"
                  >
                    <i className="fas fa-upload mr-2"></i>
                    Upload Your First Document
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile: cards */}
                <div className="divide-y divide-neutral-100 bg-white md:hidden">
                  {filteredDocuments.map((doc) => {
                    const withUser = doc as DocWithUser
                    const expiry = getExpiryState(doc)
                    return (
                      <div key={doc.id} className="space-y-3 p-4">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500">
                            <i
                              className={`fas ${
                                doc.mime_type?.includes('pdf')
                                  ? 'fa-file-pdf text-error'
                                  : doc.mime_type?.includes('image')
                                    ? 'fa-file-image text-primary'
                                    : 'fa-file-alt'
                              }`}
                            ></i>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                              {doc.is_confidential && (
                                <i className="fas fa-lock flex-shrink-0 text-xs text-error" title="Confidential"></i>
                              )}
                              <span className="truncate">{doc.title}</span>
                            </p>
                            <p className="text-xs capitalize text-neutral-500">
                              {formatDocType(doc.document_type)}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 p-3 text-sm">
                          {showEmployeeColumn && (
                            <div className="col-span-2 min-w-0">
                              <p className="text-xs text-neutral-500">Employee</p>
                              <p className="truncate font-medium text-neutral-900">
                                {withUser.user?.name || 'Unknown'}
                              </p>
                              {withUser.user?.email && (
                                <p className="truncate text-xs text-neutral-500">{withUser.user.email}</p>
                              )}
                            </div>
                          )}
                          <div>
                            <p className="text-xs text-neutral-500">Date</p>
                            <p className="text-neutral-700">{format(parseISO(doc.created_at), 'dd MMM yyyy')}</p>
                            <ExpiryBadge state={expiry} />
                          </div>
                          <div>
                            <p className="text-xs text-neutral-500">Size</p>
                            <p className="text-neutral-700">{formatSize(doc.file_size)}</p>
                          </div>
                        </div>

                        <DocActions
                          doc={doc}
                          canDelete={canDelete}
                          onPreview={() => handlePreview(doc)}
                          onDownload={() => handleDownload(doc.id)}
                          onDelete={() => handleDelete(doc.id)}
                        />
                      </div>
                    )
                  })}
                </div>

                {/* Tablet / desktop: table */}
                <div className="hidden overflow-x-auto px-2 pb-2 md:block">
                  <table className="w-full min-w-[720px]">
                    <thead>
                      <tr className="border-b border-neutral-200">
                        {showEmployeeColumn && (
                          <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Employee</th>
                        )}
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Document</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Type</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Date</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Size</th>
                        <th className="px-4 py-3 text-right text-sm font-semibold text-neutral-700">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocuments.map((doc) => {
                        const withUser = doc as DocWithUser
                        const expiry = getExpiryState(doc)
                        return (
                          <tr
                            key={doc.id}
                            className="border-b border-neutral-100 transition-colors hover:bg-neutral-50"
                          >
                            {showEmployeeColumn && (
                              <td className="px-4 py-3">
                                <div className="flex flex-col">
                                  <span className="font-medium text-neutral-900">
                                    {withUser.user?.name || 'Unknown'}
                                  </span>
                                  <span className="text-xs text-neutral-500">{withUser.user?.email || ''}</span>
                                </div>
                              </td>
                            )}
                            <td className="max-w-[260px] px-4 py-3">
                              <div className="flex items-center gap-2">
                                {doc.is_confidential && (
                                  <i className="fas fa-lock flex-shrink-0 text-xs text-error" title="Confidential"></i>
                                )}
                                <span className="truncate font-medium text-neutral-900" title={doc.title}>
                                  {doc.title}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-sm capitalize text-neutral-700">
                                {formatDocType(doc.document_type)}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col">
                                <span className="whitespace-nowrap text-sm text-neutral-700">
                                  {format(parseISO(doc.created_at), 'dd MMM yyyy')}
                                </span>
                                <ExpiryBadge state={expiry} />
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-sm text-neutral-500">
                              {formatSize(doc.file_size)}
                            </td>
                            <td className="px-4 py-3">
                              <DocActions
                                doc={doc}
                                canDelete={canDelete}
                                onPreview={() => handlePreview(doc)}
                                onDownload={() => handleDownload(doc.id)}
                                onDelete={() => handleDelete(doc.id)}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Upload modal: bottom sheet on mobile, centered dialog on desktop */}
      {showUploadForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={handleCloseUploadModal}
        >
          <div
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-4 sm:px-6">
              <h2 className="text-xl font-bold text-neutral-900 sm:text-2xl">Upload Document</h2>
              <button
                type="button"
                onClick={handleCloseUploadModal}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
                aria-label="Close upload form"
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              {isOrgOrAdmin && (
                <FormField label="Employee" required>
                  <select
                    value={uploadForm.employee_id}
                    onChange={(e) => {
                      setUploadForm({ ...uploadForm, employee_id: e.target.value })
                      markDirty()
                    }}
                    className={inputClass}
                    required
                  >
                    <option value="">Select employee</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}

              <FormField label="Document Type" required>
                <select
                  value={uploadForm.document_type}
                  onChange={(e) => {
                    setUploadForm({ ...uploadForm, document_type: e.target.value as DocumentType })
                    markDirty()
                  }}
                  className={inputClass}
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
              </FormField>

              <FormField
                label="Title"
                required
                hint={titleError ? <p className="mt-1 text-xs text-error">{titleError}</p> : undefined}
              >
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
                    markDirty()
                  }}
                  className={inputClass}
                  placeholder="Enter document title"
                  maxLength={MAX_TITLE_LENGTH}
                  required
                />
              </FormField>

              <FormField
                label="File"
                required
                hint={
                  uploadForm.file ? (
                    <p className="mt-1 break-all text-xs text-neutral-500">
                      Selected: {uploadForm.file.name} ({formatSize(uploadForm.file.size)})
                    </p>
                  ) : undefined
                }
              >
                <input
                  type="file"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null
                    const derivedTitle = file ? uploadForm.title || file.name : uploadForm.title
                    const sanitizedTitle = derivedTitle ? sanitizeTitleInput(derivedTitle) : derivedTitle
                    const lengthMsg = sanitizedTitle ? validateInputLength(sanitizedTitle, 'title') : null
                    const invalidMsg = derivedTitle ? validateTitleInput(derivedTitle) : null
                    setTitleError(lengthMsg || invalidMsg)
                    setUploadForm({ ...uploadForm, file, title: sanitizedTitle || '' })
                    markDirty()
                  }}
                  className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary`}
                  required
                />
              </FormField>

              {isOrgOrAdmin && (
                <label className="flex cursor-pointer select-none items-center gap-2 text-sm font-medium text-neutral-700">
                  <input
                    type="checkbox"
                    checked={uploadForm.is_confidential}
                    onChange={(e) => {
                      setUploadForm({ ...uploadForm, is_confidential: e.target.checked })
                      markDirty()
                    }}
                    className="h-4 w-4 rounded text-primary focus:ring-primary"
                  />
                  Mark as confidential
                </label>
              )}

              <FormField label="Expiry Date (Optional)">
                <input
                  type="date"
                  value={uploadForm.expiry_date}
                  onChange={(e) => {
                    setUploadForm({ ...uploadForm, expiry_date: e.target.value })
                    markDirty()
                  }}
                  min={new Date().toISOString().split('T')[0]}
                  className={inputClass}
                />
              </FormField>
            </div>

            <div className="flex flex-shrink-0 flex-col-reverse gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:flex-row sm:justify-end sm:gap-3 sm:px-6 sm:py-4">
              <button
                onClick={handleCloseUploadModal}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleUpload}
                disabled={!canSubmitUpload}
                className="flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Uploading...
                  </>
                ) : (
                  'Upload'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}