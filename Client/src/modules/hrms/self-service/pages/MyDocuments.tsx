import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { DocumentService } from '@shared/api/documentService'
import type { HRMSDocument, DocumentType } from '@shared/types/hrms'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import FormField from '@shared/components/ui/FormField'
import ConfirmDialog from '@shared/components/ui/ConfirmDialog'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { toast } from 'sonner'

const DOCUMENT_CATEGORIES: { label: string; value: DocumentType | 'all' }[] = [
  { label: 'All Documents', value: 'all' },
  { label: 'Identity Proof', value: 'id_proof' },
  { label: 'Address Proof', value: 'address_proof' },
  { label: 'Offer Letter', value: 'offer_letter' },
  { label: 'Experience Cert.', value: 'experience_certificate' },
  { label: 'Policies', value: 'policy' },
  { label: 'Other', value: 'other' },
]

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

function getFileIcon(fileName: string, mimeType?: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || ''
  if (['pdf'].includes(ext) || mimeType?.includes('pdf')) return 'fa-regular fa-file-pdf text-rose-500'
  if (['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext) || mimeType?.includes('image')) return 'fa-regular fa-file-image text-emerald-500'
  if (['doc', 'docx'].includes(ext) || mimeType?.includes('word')) return 'fa-regular fa-file-word text-blue-500'
  if (['xls', 'xlsx', 'csv'].includes(ext) || mimeType?.includes('sheet')) return 'fa-regular fa-file-excel text-emerald-600'
  return 'fa-regular fa-file-lines text-neutral-400'
}

export default function MyDocuments() {
  const { data: profile } = useProfile()
  const queryClient = useQueryClient()

  const [selectedCategory, setSelectedCategory] = useState<DocumentType | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<HRMSDocument | null>(null)

  // Upload Form State
  const [uploadTitle, setUploadTitle] = useState('')
  const [uploadType, setUploadType] = useState<DocumentType>('id_proof')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isConfidential, setIsConfidential] = useState(false)

  const documentService = useMemo(() => {
    return profile ? new DocumentService(profile) : null
  }, [profile])

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['my-documents', profile?.id],
    queryFn: async () => {
      if (!profile || !documentService) return []
      return await documentService.getDocuments(profile.id)
    },
    enabled: !!profile?.id && !!documentService,
  })

  // Filtered documents
  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      const matchesCategory = selectedCategory === 'all' || doc.document_type === selectedCategory
      const matchesSearch =
        searchQuery.trim() === '' ||
        doc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.file_name.toLowerCase().includes(searchQuery.toLowerCase())
      return matchesCategory && matchesSearch
    })
  }, [documents, selectedCategory, searchQuery])

  // Summary Stats
  const stats = useMemo(() => {
    const total = documents.length
    const idCount = documents.filter((d) => ['id_proof', 'address_proof'].includes(d.document_type)).length
    const lettersCount = documents.filter((d) => ['offer_letter', 'experience_certificate'].includes(d.document_type)).length
    const otherCount = documents.filter((d) => ['policy', 'salary_slip', 'other'].includes(d.document_type)).length
    return { total, idCount, lettersCount, otherCount }
  }, [documents])

  // Upload Mutation
  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!documentService || !profile) throw new Error('Document service unavailable')
      if (!selectedFile) {
        throw new Error('Please select a file to upload')
      }
      return await documentService.uploadDocument(profile.id, selectedFile, uploadType, {
        title: uploadTitle.trim() || selectedFile.name,
        is_confidential: isConfidential,
      })
    },
    onSuccess: () => {
      toast.success('Document uploaded successfully')
      setIsUploadOpen(false)
      setSelectedFile(null)
      setUploadTitle('')
      setUploadType('id_proof')
      setIsConfidential(false)
      queryClient.invalidateQueries({ queryKey: ['my-documents'] })
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to upload document')
    },
  })

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: async (docId: string) => {
      if (!documentService) throw new Error('Document service unavailable')
      await documentService.deleteDocument(docId)
    },
    onSuccess: () => {
      toast.success('Document deleted')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['my-documents'] })
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to delete document')
    },
  })

  // Table Columns
  const columns: DataTableColumn<HRMSDocument>[] = [
    {
      key: 'name',
      header: 'Document Name',
      cell: (row: HRMSDocument) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center shrink-0">
            <i className={`${getFileIcon(row.file_name, row.mime_type)} text-lg`} />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm truncate">{row.title}</p>
            <p className="text-xs text-neutral-400 truncate">{row.file_name}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row: HRMSDocument) => {
        const catMap: Record<DocumentType, { label: string; tone: 'teal' | 'neutral' | 'blue' | 'purple' }> = {
          id_proof: { label: 'ID Proof', tone: 'teal' },
          address_proof: { label: 'Address Proof', tone: 'teal' },
          offer_letter: { label: 'Offer Letter', tone: 'blue' },
          experience_certificate: { label: 'Experience Cert.', tone: 'purple' },
          salary_slip: { label: 'Salary Slip', tone: 'neutral' },
          policy: { label: 'Policy Document', tone: 'neutral' },
          other: { label: 'General / Other', tone: 'neutral' },
        }
        const info = catMap[row.document_type] || { label: row.document_type, tone: 'neutral' }
        return <StatusBadge label={info.label} tone={info.tone} />
      },
    },
    {
      key: 'size',
      header: 'Size',
      cell: (row: HRMSDocument) => <span className="text-xs text-neutral-500 font-mono">{formatBytes(row.file_size)}</span>,
    },
    {
      key: 'uploaded',
      header: 'Uploaded On',
      cell: (row: HRMSDocument) => (
        <span className="text-xs text-neutral-600 dark:text-neutral-300">
          {new Date(row.created_at).toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (row: HRMSDocument) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.file_path && (
            <a
              href={row.file_path}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-neutral-600 dark:text-neutral-300 hover:text-teal-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
              title="Preview / Open in new tab"
            >
              <i className="fa-regular fa-eye text-sm" />
            </a>
          )}
          {row.file_path && (
            <a
              href={row.file_path}
              download={row.file_name}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-neutral-600 dark:text-neutral-300 hover:text-teal-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
              title="Download file"
            >
              <i className="fa-solid fa-download text-sm" />
            </a>
          )}
          {row.uploaded_by === profile?.id && (
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
              title="Delete document"
            >
              <i className="fa-regular fa-trash-can text-sm" />
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="My Documents"
        subtitle="Manage and access your official employment documents, letters, and identity proofs."
        icon="fa-regular fa-folder-open"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: 'My Documents' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => setIsUploadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700 transition shadow-sm active:scale-95 cursor-pointer"
          >
            <i className="fa-solid fa-cloud-arrow-up" />
            <span>Upload Document</span>
          </button>
        }
      />

      {/* Stat Cards */}
      <StatCardRow
        items={[
          {
            key: 'total',
            title: 'Total Documents',
            value: stats.total,
            icon: 'fa-regular fa-file',
            variant: 'primary',
            subtext: 'Available in your repository',
          },
          {
            key: 'identity',
            title: 'Identity Proofs',
            value: stats.idCount,
            icon: 'fa-regular fa-id-card',
            variant: 'info',
            subtext: 'Government & address proofs',
          },
          {
            key: 'letters',
            title: 'Letters & Contracts',
            value: stats.lettersCount,
            icon: 'fa-regular fa-file-lines',
            variant: 'success',
            subtext: 'Offer letters & experience',
          },
          {
            key: 'other',
            title: 'Other & Policies',
            value: stats.otherCount,
            icon: 'fa-regular fa-folder-closed',
            variant: 'warning',
            subtext: 'Certificates & guidelines',
          },
        ]}
      />

      {/* Filter and Table Container */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 sm:p-6 space-y-4">
        {/* Category Pills & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
            {DOCUMENT_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.value
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  {cat.label}
                </button>
              )
            })}
          </div>

          <div className="relative w-full md:w-64">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              placeholder="Search documents..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none focus:ring-2 focus:ring-teal-500 text-neutral-800 dark:text-neutral-200 placeholder-neutral-400"
            />
          </div>
        </div>

        {/* DataTable */}
        <DataTable
          columns={columns}
          data={filteredDocs}
          loading={isLoading}
          keyExtractor={(item: HRMSDocument) => item.id}
          emptyState={
            <EmptyState
              icon="fa-regular fa-folder-open"
              title="No documents found"
              description={
                selectedCategory !== 'all'
                  ? 'No documents under this category. Upload one to get started.'
                  : 'You have not uploaded or received any documents yet.'
              }
              actionLabel="Upload Document"
              onAction={() => setIsUploadOpen(true)}
            />
          }
        />
      </div>

      {/* Upload Document Responsive Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-neutral-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Upload Document</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Upload personal identity documents, certificates, or letters.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                uploadMutation.mutate()
              }}
              className="space-y-4 pt-4"
            >
              <FormField label="Document Title" required hint="e.g. Aadhaar Card, Passport, Degree Certificate">
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Enter document title"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </FormField>

              <FormField label="Category / Document Type" required>
                <select
                  value={uploadType}
                  onChange={(e) => setUploadType(e.target.value as DocumentType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                >
                  <option value="id_proof">Identity Proof (Aadhaar / Passport / Voter ID)</option>
                  <option value="address_proof">Address Proof (Utility Bill / Rent Agreement)</option>
                  <option value="experience_certificate">Experience / Relieving Certificate</option>
                  <option value="offer_letter">Offer Letter</option>
                  <option value="other">Other Document</option>
                </select>
              </FormField>

              <FormField label="Select File" required hint="Supported formats: PDF, PNG, JPG (Max 10MB)">
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null
                    setSelectedFile(file)
                    if (file && !uploadTitle) {
                      setUploadTitle(file.name.replace(/\.[^/.]+$/, ''))
                    }
                  }}
                  required
                  className="w-full text-xs text-neutral-600 dark:text-neutral-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                />
              </FormField>

              <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isConfidential}
                  onChange={(e) => setIsConfidential(e.target.checked)}
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 border-neutral-300 dark:border-neutral-700"
                />
                <span className="text-xs text-neutral-700 dark:text-neutral-300">
                  Mark as Confidential (visible only to you and HR administrators)
                </span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadMutation.isPending || !selectedFile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 disabled:opacity-50 transition cursor-pointer"
                >
                  {uploadMutation.isPending && <i className="fa-solid fa-circle-notch fa-spin text-xs" />}
                  <span>{uploadMutation.isPending ? 'Uploading...' : 'Upload Document'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Document"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
