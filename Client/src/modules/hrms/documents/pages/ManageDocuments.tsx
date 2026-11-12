import { useState, useEffect, useMemo, useRef, type DragEvent } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { DocumentService } from '@shared/api/documentService'
import { EmployeeService } from '@shared/api/employeeService'
import { useActivityLog } from '@shared/hooks/useActivityLog'
import FilterSlidebar, {
  type ZohoFilterData,
  type FieldFilter,
  type ZohoStyleFilterPanelHandle
} from '@shared/components/filters/FilterSlidebar'
import { pageAgentsFromUserRows } from '@shared/utils/pageAgentOptions'
import ActiveFiltersIndicator from '@shared/components/filters/ActiveFiltersIndicator'
import Swal from 'sweetalert2'
import type { HRMSDocument, DocumentType } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import Loader from '@shared/components/Loader'
import {
  validateInputLength,
  sanitizeTitleInput,
  validateTitleInput
} from '@shared/utils/inputSanitizers'
import { StatCard } from '@shared/components/StatCards'

type StatVariant = React.ComponentProps<typeof StatCard>['variant']

interface UploadFormState {
  employee_id: string
  document_type: DocumentType
  title: string
  file: File | null
  is_confidential: boolean
  expiry_date: string
}

const EMPTY_UPLOAD_FORM: UploadFormState = {
  employee_id: '',
  document_type: '' as DocumentType,
  title: '',
  file: null,
  is_confidential: false,
  expiry_date: ''
}

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

const DEFAULT_CARD_ORDER = ['total', 'offer_letter', 'id_proof', 'policy', 'other']
const STORAGE_PREFIX = 'hrms_manage_documents_metrics_order'

// The "Others" card groups several types together
const OTHER_TYPES = ['address_proof', 'experience_certificate', 'salary_slip', 'other']

const matchesTypeFilter = (type: string, filter: string) => {
  if (filter === 'all') return true
  if (filter === 'other') return OTHER_TYPES.includes(type)
  return type === filter
}

const STAT_CARDS: Record<string, { title: string; icon: string; variant: StatVariant; filter: string }> = {
  total: { title: 'Total Documents', icon: 'fas fa-file', variant: 'primary', filter: 'all' },
  offer_letter: { title: 'Offer Letters', icon: 'fas fa-file-contract', variant: 'info', filter: 'offer_letter' },
  id_proof: { title: 'ID Proofs', icon: 'fas fa-id-card', variant: 'success', filter: 'id_proof' },
  policy: { title: 'Policies', icon: 'fas fa-file-alt', variant: 'primary', filter: 'policy' },
  other: { title: 'Others', icon: 'fas fa-folder', variant: 'warning', filter: 'other' }
}

// text-base on mobile stops iOS from zooming into the field on focus
const inputClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm'

const formatDocType = (type: string) => type.replace(/_/g, ' ')
const formatSize = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value)
  useEffect(() => {
    const handler = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])
  return debounced
}

/* ============================================================================
 * Hook: draggable stat card order (persisted per role)
 * ========================================================================== */

function useStatCardOrder(role?: string) {
  const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_CARD_ORDER)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!role) return
    const saved = localStorage.getItem(`${STORAGE_PREFIX}_${role}`)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (
          Array.isArray(parsed) &&
          parsed.length === DEFAULT_CARD_ORDER.length &&
          parsed.every((k) => DEFAULT_CARD_ORDER.includes(k))
        ) {
          setCardOrder(parsed)
          return
        }
      } catch (e) {
        console.error('Error loading manage documents metrics card order:', e)
      }
    }
    setCardOrder(DEFAULT_CARD_ORDER)
  }, [role])

  const getDragProps = (index: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      setDraggedIndex(index)
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', index.toString())
    },
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      if (draggedIndex === null || draggedIndex === index) return
      if (dragOverIndex !== index) setDragOverIndex(index)
    },
    onDragEnd: () => {
      setDraggedIndex(null)
      setDragOverIndex(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      if (draggedIndex === null) return
      const next = [...cardOrder]
      const [moved] = next.splice(draggedIndex, 1)
      next.splice(index, 0, moved)
      setCardOrder(next)
      if (role) localStorage.setItem(`${STORAGE_PREFIX}_${role}`, JSON.stringify(next))
      setDraggedIndex(null)
      setDragOverIndex(null)
    },
    isDragging: draggedIndex === index,
    isDragOver: dragOverIndex === index
  })

  return { cardOrder, getDragProps }
}

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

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

function DocIcon({ mime }: { mime?: string }) {
  return (
    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500">
      <i
        className={`fas ${
          mime?.includes('pdf')
            ? 'fa-file-pdf text-error'
            : mime?.includes('image')
              ? 'fa-file-image text-primary'
              : 'fa-file-alt'
        }`}
      ></i>
    </div>
  )
}

function DocActions({
  onPreview,
  onDownload,
  onDelete,
  align = 'start'
}: {
  onPreview: () => void
  onDownload: () => void
  onDelete: () => void
  align?: 'start' | 'end'
}) {
  const btn =
    'flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-all cursor-pointer'
  return (
    <div className={`flex items-center gap-2 ${align === 'end' ? 'justify-end' : ''}`}>
      <button
        onClick={onPreview}
        className={`${btn} bg-primary/10 text-primary hover:text-primary-dark`}
        title="View document"
        aria-label="View document"
      >
        <i className="fas fa-eye text-sm"></i>
      </button>
      <button
        onClick={onDownload}
        className={`${btn} bg-success/10 text-success hover:text-success-dark`}
        title="Download document"
        aria-label="Download document"
      >
        <i className="fas fa-download text-sm"></i>
      </button>
      <button
        onClick={onDelete}
        className={`${btn} bg-error/10 text-error hover:text-error-dark`}
        title="Delete document"
        aria-label="Delete document"
      >
        <i className="fas fa-trash text-sm"></i>
      </button>
    </div>
  )
}

function PagerButton({
  onClick,
  disabled,
  children,
  hideOnMobile = false
}: {
  onClick: () => void
  disabled: boolean
  children: React.ReactNode
  hideOnMobile?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${
        hideOnMobile ? 'hidden sm:inline-flex' : 'inline-flex'
      } cursor-pointer items-center justify-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {children}
    </button>
  )
}

function Pagination({
  currentPage,
  totalPages,
  onChange
}: {
  currentPage: number
  totalPages: number
  onChange: (page: number) => void
}) {
  const atStart = currentPage === 1
  const atEnd = currentPage === totalPages

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <PagerButton hideOnMobile onClick={() => onChange(1)} disabled={atStart}>
          <i className="fas fa-angle-double-left"></i>
          First
        </PagerButton>
        <PagerButton onClick={() => onChange(Math.max(1, currentPage - 1))} disabled={atStart}>
          <i className="fas fa-angle-left"></i>
          <span className="hidden sm:inline">Previous</span>
          <span className="sm:hidden">Prev</span>
        </PagerButton>
      </div>

      <span className="whitespace-nowrap text-sm text-neutral-600">
        Page {currentPage} of {totalPages}
      </span>

      <div className="flex items-center gap-2">
        <PagerButton onClick={() => onChange(Math.min(totalPages, currentPage + 1))} disabled={atEnd}>
          Next
          <i className="fas fa-angle-right"></i>
        </PagerButton>
        <PagerButton hideOnMobile onClick={() => onChange(totalPages)} disabled={atEnd}>
          Last
          <i className="fas fa-angle-double-right"></i>
        </PagerButton>
      </div>
    </div>
  )
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function ManageDocuments() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const { logActivity, flushLogs } = useActivityLog()
  const [loading, setLoading] = useState(false)
  const hasInitiallyLoadedRef = useRef(false)
  const loadedForProfileOrgRef = useRef<string>('')
  const isLoadingRef = useRef(false)
  // Bump this to refetch after upload/delete (instead of a full page reload)
  const [reloadKey, setReloadKey] = useState(0)

  const [documents, setDocuments] = useState<HRMSDocument[]>([])
  const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadForm, setUploadForm] = useState<UploadFormState>({ ...EMPTY_UPLOAD_FORM })
  const [titleError, setTitleError] = useState<string | null>(null)

  const filterPanelRef = useRef<ZohoStyleFilterPanelHandle>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const debouncedSearchTerm = useDebounce(searchTerm, 300)
  const [selectedDocTypeFilter, setSelectedDocTypeFilter] = useState<string>('all')

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  const { cardOrder, getDragProps } = useStatCardOrder(profile?.role)

  // Only administrator, organization and HR can access this page
  const hasAccess = Boolean(
    profile &&
      (profile.role === 'administrator' || profile.role === 'organization' || profile.role === 'hr')
  )

  /* ----------------------------- Data loading ----------------------------- */

  useEffect(() => {
    const needsOrganizationLoading = profile?.role === 'administrator'

    if (profileLoading || (needsOrganizationLoading && organizationLoading)) return

    if (!profile || !hasAccess) {
      setLoading(false)
      hasInitiallyLoadedRef.current = true
      loadedForProfileOrgRef.current = ''
      isLoadingRef.current = false
      return
    }

    let effectiveOrgId: string | null
    if (profile.role === 'administrator') {
      if (organizationId === undefined) {
        setLoading(false)
        return
      }
      effectiveOrgId = organizationId || null
    } else {
      effectiveOrgId = profile.organization_id || profile.id
    }

    const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}-${selectedEmployee || 'all'}-${reloadKey}`

    if (loadedForProfileOrgRef.current === currentLoadKey && hasInitiallyLoadedRef.current) {
      setLoading(false)
      isLoadingRef.current = false
      return
    }

    if (isLoadingRef.current) {
      setLoading(false)
      return
    }

    const loadData = async () => {
      isLoadingRef.current = true
      if (!hasInitiallyLoadedRef.current) setLoading(true)

      try {
        const documentService = new DocumentService(profile)
        const employeeService = new EmployeeService(profile)

        let loadedEmployees: CrmUserProfile[] = []
        if (effectiveOrgId) {
          const roles =
            profile.role === 'hr'
              ? ['manager', 'agent', 'hr', 'other']
              : ['manager', 'agent', 'hr', 'organization', 'other']
          // HR only sees assigned employees (filtered inside the service)
          loadedEmployees = await employeeService.getEmployeesByOrganization(effectiveOrgId, {
            roles: roles as Parameters<typeof employeeService.getEmployeesByOrganization>[1] extends {
              roles?: infer R
            }
              ? R
              : never
          })
        }
        setEmployees(loadedEmployees)

        try {
          const docsOrgId =
            profile.role === 'organization'
              ? profile.id
              : profile.role === 'administrator'
                ? effectiveOrgId
                : profile.organization_id

          if (selectedEmployee) {
            setDocuments(await documentService.getDocuments(selectedEmployee))
          } else if (docsOrgId) {
            setDocuments(await documentService.getDocuments(undefined, undefined, docsOrgId))
          } else {
            setDocuments(await documentService.getDocuments(profile.id))
          }
        } catch (error) {
          console.error('Error loading documents:', error)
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

    void loadData()
  }, [profile, profileLoading, organizationId, organizationLoading, selectedEmployee, hasAccess, reloadKey])

  /* ----------------------------- Derived ----------------------------- */

  const employeeMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees])

  const documentCounts = useMemo(
    () => ({
      total: documents.length,
      offer_letter: documents.filter((d) => d.document_type === 'offer_letter').length,
      id_proof: documents.filter((d) => d.document_type === 'id_proof').length,
      policy: documents.filter((d) => d.document_type === 'policy').length,
      other: documents.filter((d) => OTHER_TYPES.includes(d.document_type)).length
    }),
    [documents]
  )

  const filteredDocuments = useMemo(() => {
    let filtered = [...documents]

    if (debouncedSearchTerm) {
      const q = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter((doc) => {
        const employeeName = employeeMap.get(doc.user_id)?.name?.toLowerCase() || ''
        const title = doc.title?.toLowerCase() || ''
        const docType = doc.document_type?.toLowerCase() || ''
        const fileName = doc.file_name?.toLowerCase() || ''
        return (
          employeeName.includes(q) || title.includes(q) || docType.includes(q) || fileName.includes(q)
        )
      })
    }

    filtered = filtered.filter((doc) => matchesTypeFilter(doc.document_type, selectedDocTypeFilter))

    if (zohoFilters?.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const values = filter.value as string[]
          if (filter.field === 'user_id') {
            filtered = filtered.filter((d) =>
              filter.operator === 'include' ? values.includes(d.user_id) : !values.includes(d.user_id)
            )
          } else if (filter.field === 'document_type') {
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
  }, [documents, zohoFilters, debouncedSearchTerm, employeeMap, selectedDocTypeFilter])

  const totalPages = Math.max(1, Math.ceil(filteredDocuments.length / itemsPerPage))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedDocuments = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage
    return filteredDocuments.slice(start, start + itemsPerPage)
  }, [filteredDocuments, safePage, itemsPerPage])

  const pageAgentOptions = useMemo(
    () => pageAgentsFromUserRows(paginatedDocuments),
    [paginatedDocuments]
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearchTerm, selectedDocTypeFilter, zohoFilters, selectedEmployee, itemsPerPage])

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

  /* ----------------------------- Handlers ----------------------------- */

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters)
    if (!isAutoApply) setShowFilters(false)
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
    localStorage.removeItem('filters-documents')
    filterPanelRef.current?.clearFilters()
  }

  const resetUploadForm = () => {
    setShowUploadForm(false)
    setUploadForm({ ...EMPTY_UPLOAD_FORM })
    setTitleError(null)
  }

  const canSubmitUpload =
    !isUploading &&
    !!uploadForm.file &&
    !!uploadForm.document_type &&
    !!uploadForm.title &&
    !titleError &&
    !(employees.length > 0 && !uploadForm.employee_id)

  const handleUpload = async () => {
    if (!profile || !uploadForm.file) return

    if (employees.length > 0 && !uploadForm.employee_id) {
      await Swal.fire({
        title: 'Selection Required',
        text: 'Please select an employee to upload the document for',
        icon: 'warning',
        confirmButtonText: 'OK'
      })
      return
    }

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
        title: uploadForm.title || uploadForm.file?.name,
        employee_id: targetUserId
      })
      await flushLogs()

      resetUploadForm()
      setReloadKey((k) => k + 1)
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

  const handleDownload = async (documentId: string) => {
    if (!profile) return
    try {
      const documentService = new DocumentService(profile)
      const blob = await documentService.downloadDocument(documentId)

      const doc = documents.find((d) => d.id === documentId)
      let filename = doc?.file_name || doc?.title || 'document'
      if (doc && !filename.includes('.') && doc.mime_type) {
        const ext = doc.mime_type.split('/')[1]
        if (ext) filename += `.${ext}`
      }

      const url = window.URL.createObjectURL(blob)
      const a = window.document.createElement('a')
      a.href = url
      a.download = filename
      window.document.body.appendChild(a)
      a.click()
      window.document.body.removeChild(a)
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

      setReloadKey((k) => k + 1)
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

  /* ----------------------------- Render ----------------------------- */

  if (profile && !hasAccess) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:p-6">
        <div className="py-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error/10">
            <i className="fas fa-ban text-2xl text-error"></i>
          </div>
          <h2 className="mb-2 text-xl font-bold text-neutral-900 sm:text-2xl">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to manage documents.</p>
        </div>
      </div>
    )
  }

  const isHooksLoading = profileLoading || (profile?.role === 'administrator' && organizationLoading)
  if (isHooksLoading || (loading && !hasInitiallyLoadedRef.current)) {
    return <Loader />
  }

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
              ref={filterPanelRef}
              entityType="documents"
              userRole={profile?.role || 'agent'}
              userId={profile?.id || ''}
              organizationId={
                profile?.role === 'administrator'
                  ? organizationId || undefined
                  : profile?.organization_id || undefined
              }
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleClearFilters}
              activeFilterCount={activeFilterCount}
              isCollapsed={false}
              onClose={() => setShowFilters(false)}
              pageAgentOptions={pageAgentOptions}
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
                  <i className="fas fa-folder-open text-lg text-white sm:text-xl"></i>
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
                    Manage Documents
                  </h1>
                  <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">
                    Manage and organize employee documents
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative w-full sm:w-72">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search by name, type, employee..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 py-2.5 pl-10 pr-4 text-base focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm"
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
                        : 'border-primary bg-white text-primary hover:bg-primary-50'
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

                <button
                  onClick={() => setShowUploadForm(true)}
                  className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 cursor-pointer"
                >
                  <i className="fas fa-upload mr-2"></i>
                  Upload Document
                </button>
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
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {cardOrder.map((key, index) => {
              const card = STAT_CARDS[key]
              if (!card) return null
              return (
                <StatCard
                  key={key}
                  title={card.title}
                  value={documentCounts[key as keyof typeof documentCounts]}
                  icon={card.icon}
                  onClick={() => setSelectedDocTypeFilter(card.filter)}
                  isActive={selectedDocTypeFilter === card.filter}
                  variant={card.variant}
                  minimal={true}
                  {...getDragProps(index)}
                />
              )
            })}
          </div>

          {/* Employee selector */}
          {employees.length > 0 && (
            <div className="mb-5 rounded-xl border bg-background-secondary p-4 shadow-lg sm:mb-6 sm:p-6">
              <label className="mb-1.5 block text-sm font-medium text-neutral-700">Employee</label>
              <select
                value={selectedEmployee || ''}
                onChange={(e) => setSelectedEmployee(e.target.value || null)}
                className={`${inputClass} md:max-w-md`}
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

          {/* Documents */}
          <div className="overflow-hidden rounded-xl border bg-background-secondary shadow-lg">
            <div className="flex flex-col gap-3 border-b border-neutral-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-neutral-900">Documents</h2>
                {filteredDocuments.length > 0 && (
                  <span className="text-sm text-neutral-500">({filteredDocuments.length})</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-neutral-600">Show:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => setItemsPerPage(Number(e.target.value))}
                  className="cursor-pointer rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value={5}>5 items</option>
                  <option value={10}>10 items</option>
                  <option value={20}>20 items</option>
                  <option value={50}>50 items</option>
                </select>
              </div>
            </div>

            {filteredDocuments.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100">
                  <i className="fas fa-file text-2xl text-neutral-400"></i>
                </div>
                <p className="mb-2 text-lg text-neutral-600">No documents found</p>
                <button
                  onClick={() => setShowUploadForm(true)}
                  className="mt-4 rounded-lg bg-primary px-4 py-2.5 text-sm text-white transition-colors hover:bg-primary/90 cursor-pointer"
                >
                  <i className="fas fa-upload mr-2"></i>
                  Upload Document
                </button>
              </div>
            ) : (
              <>
                {/* Mobile: cards */}
                <div className="divide-y divide-neutral-100 bg-white md:hidden">
                  {paginatedDocuments.map((doc) => {
                    const employee = employeeMap.get(doc.user_id)
                    return (
                      <div key={doc.id} className="space-y-3 p-4">
                        <div className="flex items-start gap-3">
                          <DocIcon mime={doc.mime_type} />
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                              {doc.is_confidential && (
                                <i className="fas fa-lock flex-shrink-0 text-xs text-error" title="Confidential"></i>
                              )}
                              <span className="truncate">{doc.title}</span>
                            </p>
                            <p className="text-xs capitalize text-neutral-500">{formatDocType(doc.document_type)}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 p-3 text-sm">
                          <div className="col-span-2 min-w-0">
                            <p className="text-xs text-neutral-500">Employee</p>
                            <p className="truncate font-medium text-neutral-900">{employee?.name || 'Unknown'}</p>
                            {employee?.email && (
                              <p className="truncate text-xs text-neutral-500">{employee.email}</p>
                            )}
                          </div>
                          <div>
                            <p className="text-xs text-neutral-500">Date</p>
                            <p className="text-neutral-700">{new Date(doc.created_at).toLocaleDateString()}</p>
                          </div>
                          <div>
                            <p className="text-xs text-neutral-500">Size</p>
                            <p className="text-neutral-700">{formatSize(doc.file_size)}</p>
                          </div>
                        </div>

                        <DocActions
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
                  <table className="w-full min-w-[760px]">
                    <thead>
                      <tr className="border-b border-neutral-200">
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Employee</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Document</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Type</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Date</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Size</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedDocuments.map((doc) => {
                        const employee = employeeMap.get(doc.user_id)
                        return (
                          <tr key={doc.id} className="border-b border-neutral-100 hover:bg-neutral-50">
                            <td className="max-w-[220px] px-4 py-3">
                              <p className="truncate font-medium text-neutral-900">{employee?.name || 'Unknown'}</p>
                              <p className="truncate text-sm text-neutral-600">{employee?.email}</p>
                            </td>
                            <td className="max-w-[260px] px-4 py-3">
                              <div className="flex items-center gap-2">
                                {doc.is_confidential && (
                                  <i className="fas fa-lock flex-shrink-0 text-sm text-error" title="Confidential"></i>
                                )}
                                <span className="truncate font-medium text-neutral-900" title={doc.title}>
                                  {doc.title}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="capitalize text-neutral-700">{formatDocType(doc.document_type)}</span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-neutral-700">
                              {new Date(doc.created_at).toLocaleDateString()}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-neutral-700">
                              {formatSize(doc.file_size)}
                            </td>
                            <td className="px-4 py-3">
                              <DocActions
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

            {totalPages > 1 && (
              <div className="border-t border-neutral-200 bg-background-secondary px-4 py-3 sm:px-6 sm:py-4">
                <Pagination currentPage={safePage} totalPages={totalPages} onChange={setCurrentPage} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload modal: bottom sheet on mobile, centered dialog on desktop */}
      {showUploadForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={resetUploadForm}
        >
          <div
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-4 sm:px-6">
              <h2 className="text-xl font-bold text-neutral-900 sm:text-2xl">Upload Document</h2>
              <button
                type="button"
                onClick={resetUploadForm}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
                aria-label="Close upload form"
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              {employees.length > 0 && (
                <FormField label="Employee" required>
                  <select
                    value={uploadForm.employee_id}
                    onChange={(e) => setUploadForm({ ...uploadForm, employee_id: e.target.value })}
                    className={inputClass}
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
                  onChange={(e) =>
                    setUploadForm({ ...uploadForm, document_type: e.target.value as DocumentType })
                  }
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
                  }}
                  className={inputClass}
                  placeholder="Enter document title"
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
                  onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
                  className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary`}
                  required
                />
              </FormField>

              <label className="flex cursor-pointer select-none items-center gap-2 text-sm font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={uploadForm.is_confidential}
                  onChange={(e) => setUploadForm({ ...uploadForm, is_confidential: e.target.checked })}
                  className="h-4 w-4 rounded text-primary focus:ring-primary"
                />
                Mark as confidential
              </label>

              <FormField label="Expiry Date (Optional)">
                <input
                  type="date"
                  value={uploadForm.expiry_date}
                  onChange={(e) => setUploadForm({ ...uploadForm, expiry_date: e.target.value })}
                  className={inputClass}
                />
              </FormField>
            </div>

            <div className="flex flex-shrink-0 flex-col-reverse gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:flex-row sm:justify-end sm:gap-3 sm:px-6 sm:py-4">
              <button
                type="button"
                onClick={resetUploadForm}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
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