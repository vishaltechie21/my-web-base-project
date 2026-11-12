import { useState, useEffect, useMemo, useCallback } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { DocumentService } from '@shared/api/documentService'
import { UserService } from '@shared/api/userService'
import { useActivityLog } from '@shared/hooks/useActivityLog'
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
import { hasTeamVisibility } from '@shared/utils/teamVisibility'

type StatVariant = React.ComponentProps<typeof StatCard>['variant']

type TeamDocument = HRMSDocument & {
  user?: { id: string; name: string; email?: string } | null
}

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

// The "Others" card groups several types together
const OTHER_TYPES = ['address_proof', 'experience_certificate', 'salary_slip', 'other']

const matchesTypeFilter = (type: string, filter: string) => {
  if (filter === 'all') return true
  if (filter === 'other') return OTHER_TYPES.includes(type)
  return type === filter
}

const STAT_CARDS: { key: string; title: string; icon: string; variant: StatVariant }[] = [
  { key: 'total', title: 'Total Documents', icon: 'fas fa-file', variant: 'primary' },
  { key: 'offer_letter', title: 'Offer Letters', icon: 'fas fa-file-contract', variant: 'info' },
  { key: 'id_proof', title: 'ID Proofs', icon: 'fas fa-id-card', variant: 'success' },
  { key: 'policy', title: 'Policies', icon: 'fas fa-file-alt', variant: 'primary' },
  { key: 'other', title: 'Others', icon: 'fas fa-folder', variant: 'warning' }
]

// text-base on mobile stops iOS from zooming into the field on focus
const inputClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm'

const formatDocType = (type: string) => type.replace(/_/g, ' ')
const formatSize = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

function getDocumentEmployee(
  doc: TeamDocument,
  teamMembers: CrmUserProfile[]
): { name?: string; email?: string } | null {
  const member = teamMembers.find((m) => m.id === doc.user_id)
  if (member) return { name: member.name, email: member.email }
  if (doc.user) return { name: doc.user.name, email: doc.user.email }
  return null
}

async function fetchTeamDocuments(
  profile: CrmUserProfile,
  documentService: DocumentService,
  options: { selectedEmployee: string | null; teamMembers: CrmUserProfile[] }
): Promise<TeamDocument[]> {
  const { selectedEmployee, teamMembers } = options
  const isOrgOrAdmin = profile.role === 'organization' || profile.role === 'administrator'

  if (selectedEmployee) return documentService.getDocuments(selectedEmployee)
  if (isOrgOrAdmin) {
    const orgId = profile.organization_id || profile.id
    return documentService.getDocuments(undefined, undefined, orgId)
  }
  if (profile.role === 'manager') {
    return documentService.getDocuments(undefined, undefined, undefined, profile.id)
  }
  if (teamMembers.length > 0) return documentService.getDocuments(teamMembers.map((m) => m.id))
  if (hasTeamVisibility(profile)) return documentService.getDocuments()
  return []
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
  onDelete
}: {
  onPreview: () => void
  onDownload: () => void
  onDelete: () => void
}) {
  const btn =
    'flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-all cursor-pointer'
  return (
    <div className="flex items-center gap-2">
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

export default function TeamDocuments() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { logActivity, flushLogs } = useActivityLog()
  const [loading, setLoading] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null)
  const [documents, setDocuments] = useState<TeamDocument[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedDocTypeFilter, setSelectedDocTypeFilter] = useState<string>('all')

  const [showUploadForm, setShowUploadForm] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadForm, setUploadForm] = useState<UploadFormState>({ ...EMPTY_UPLOAD_FORM })
  const [titleError, setTitleError] = useState<string | null>(null)

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  /* ----------------------------- Data ----------------------------- */

  useEffect(() => {
    if (!profile) return
    const fetchTeam = async () => {
      try {
        const team = await UserService.listMyTeam()
        setTeamMembers(team || [])
      } catch (error) {
        console.error('Error fetching team members:', error)
      }
    }
    void fetchTeam()
  }, [profile])

  const loadDocs = useCallback(async () => {
    if (!profile) return
    setLoading(true)
    try {
      const documentService = new DocumentService(profile)
      const docs = await fetchTeamDocuments(profile, documentService, { selectedEmployee, teamMembers })
      setDocuments(docs)
    } catch (error) {
      console.error('Error fetching team documents:', error)
      setDocuments([])
    } finally {
      setLoading(false)
      setHasLoaded(true)
    }
  }, [profile, selectedEmployee, teamMembers])

  useEffect(() => {
    void loadDocs()
  }, [loadDocs])

  /* ----------------------------- Derived ----------------------------- */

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

    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      filtered = filtered.filter((doc) => {
        const memberName = getDocumentEmployee(doc, teamMembers)?.name?.toLowerCase() || ''
        const title = doc.title?.toLowerCase() || ''
        const docType = doc.document_type?.toLowerCase() || ''
        const fileName = doc.file_name?.toLowerCase() || ''
        return (
          memberName.includes(term) ||
          title.includes(term) ||
          docType.includes(term) ||
          fileName.includes(term)
        )
      })
    }

    return filtered.filter((doc) => matchesTypeFilter(doc.document_type, selectedDocTypeFilter))
  }, [documents, searchTerm, selectedDocTypeFilter, teamMembers])

  const totalPages = Math.max(1, Math.ceil(filteredDocuments.length / itemsPerPage))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedDocuments = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage
    return filteredDocuments.slice(start, start + itemsPerPage)
  }, [filteredDocuments, safePage, itemsPerPage])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, selectedDocTypeFilter, selectedEmployee, itemsPerPage])

  /* ----------------------------- Handlers ----------------------------- */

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
    !!uploadForm.employee_id &&
    !titleError

  const handleUpload = async () => {
    if (!profile || !uploadForm.file || !uploadForm.document_type || !uploadForm.title) return
    const targetUserId = uploadForm.employee_id
    if (!targetUserId) {
      await Swal.fire({
        title: 'Selection Required',
        text: 'Please select a team member to upload the document for',
        icon: 'warning',
        confirmButtonText: 'OK'
      })
      return
    }

    setIsUploading(true)
    try {
      const documentService = new DocumentService(profile)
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
        title: uploadForm.title,
        employee_id: targetUserId,
        uploaded_by_manager: profile.id
      })
      await flushLogs()

      resetUploadForm()
      await loadDocs()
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
      confirmButtonColor: 'var(--color-error)'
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

      await loadDocs()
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

  // Full-page loader only for the first load; later reloads show inside the list
  if (profileLoading || (loading && !hasLoaded)) {
    return <Loader />
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:p-6">
      {/* Header */}
      <div className="mb-5 flex flex-col gap-4 sm:mb-8 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg sm:h-12 sm:w-12">
            <i className="fas fa-folder-open text-lg text-white sm:text-xl"></i>
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
              My Team Documents
            </h1>
            <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">
              View and manage documents uploaded by your team members
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
            <input
              type="text"
              placeholder="Search team files..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-10 pr-4 text-base text-neutral-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm"
            />
          </div>

          <button
            onClick={() => setShowUploadForm(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 cursor-pointer sm:w-auto"
          >
            <i className="fas fa-upload"></i>
            Upload File
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {STAT_CARDS.map((card) => {
          const filterKey = card.key === 'total' ? 'all' : card.key
          return (
            <StatCard
              key={card.key}
              title={card.title}
              value={documentCounts[card.key as keyof typeof documentCounts]}
              icon={card.icon}
              onClick={() => setSelectedDocTypeFilter(filterKey)}
              isActive={selectedDocTypeFilter === filterKey}
              variant={card.variant}
              minimal={true}
            />
          )
        })}
      </div>

      {/* Team member selector */}
      <div className="mb-5 rounded-xl border bg-background-secondary p-4 shadow-lg sm:mb-6 sm:p-6">
        <label className="mb-1.5 block text-sm font-semibold text-neutral-700">Select Team Member</label>
        <select
          value={selectedEmployee || ''}
          onChange={(e) => setSelectedEmployee(e.target.value || null)}
          className={`${inputClass} md:max-w-md`}
        >
          <option value="">All Team Members</option>
          {teamMembers.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.name} ({emp.role})
            </option>
          ))}
        </select>
      </div>

      {/* Documents */}
      <div className="overflow-hidden rounded-xl border bg-background-secondary shadow-lg">
        <div className="flex flex-col gap-3 border-b border-neutral-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-neutral-900">Documents List</h2>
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
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-neutral-500">
            <i className="fas fa-circle-notch fa-spin mb-2 text-2xl"></i>
            <p>Loading documents...</p>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100">
              <i className="fas fa-file text-2xl text-neutral-400"></i>
            </div>
            <p className="text-lg text-neutral-600">No team documents found</p>
          </div>
        ) : (
          <>
            {/* Mobile: cards */}
            <div className="divide-y divide-neutral-100 bg-white md:hidden">
              {paginatedDocuments.map((doc) => {
                const employee = getDocumentEmployee(doc, teamMembers)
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
                        <p className="text-xs text-neutral-500">Upload Date</p>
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
                    <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Upload Date</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Size</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedDocuments.map((doc) => {
                    const employee = getDocumentEmployee(doc, teamMembers)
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

        {totalPages > 1 && !loading && (
          <div className="border-t border-neutral-200 bg-background-secondary px-4 py-3 sm:px-6 sm:py-4">
            <Pagination currentPage={safePage} totalPages={totalPages} onChange={setCurrentPage} />
          </div>
        )}
      </div>

      {/* Upload modal: bottom sheet on mobile, centered dialog on desktop */}
      {showUploadForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={resetUploadForm}
        >
          <div
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-w-md sm:rounded-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-4 sm:px-6">
              <h2 className="text-xl font-bold text-neutral-900 sm:text-2xl">Upload Team Document</h2>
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
              <FormField label="Team Member" required>
                <select
                  value={uploadForm.employee_id}
                  onChange={(e) => setUploadForm({ ...uploadForm, employee_id: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Select team member</option>
                  {teamMembers.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </FormField>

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