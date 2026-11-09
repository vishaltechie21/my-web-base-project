import { useState, useEffect, useMemo } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { DocumentService } from '@hrms/documents/api/documentService'
import { UserService } from '@shared/api/userService'
import { useActivityLog } from '@shared/hooks/useActivityLog'
import Swal from 'sweetalert2'
import type { HRMSDocument, DocumentType } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import Loader from '@shared/components/Loader'
import { validateInputLength, sanitizeTitleInput, validateTitleInput } from '@shared/utils/inputSanitizers'
import { StatCard } from '@hrms/dashboard/components/StatCard'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'

type TeamDocument = HRMSDocument & {
    user?: { id: string; name: string; email?: string } | null
}

function getDocumentEmployee(
    doc: TeamDocument,
    teamMembers: CrmUserProfile[]
): { name?: string; email?: string } | null {
    const member = teamMembers.find(m => m.id === doc.user_id)
    if (member) {
        return { name: member.name, email: member.email }
    }
    if (doc.user) {
        return { name: doc.user.name, email: doc.user.email }
    }
    return null
}

async function fetchTeamDocuments(
    profile: CrmUserProfile,
    documentService: DocumentService,
    options: {
        selectedEmployee: string | null
        teamMembers: CrmUserProfile[]
    }
): Promise<TeamDocument[]> {
    const { selectedEmployee, teamMembers } = options
    const isOrgOrAdmin = profile.role === 'organization' || profile.role === 'administrator'

    if (selectedEmployee) {
        return documentService.getDocuments(selectedEmployee)
    }
    if (isOrgOrAdmin) {
        const orgId = profile.organization_id || profile.id
        return documentService.getDocuments(undefined, undefined, orgId)
    }
    if (profile.role === 'manager') {
        return documentService.getDocuments(undefined, undefined, undefined, profile.id)
    }
    if (teamMembers.length > 0) {
        return documentService.getDocuments(teamMembers.map(m => m.id))
    }
    if (hasTeamVisibility(profile)) {
        return documentService.getDocuments()
    }
    return []
}

export default function TeamDocuments() {
    const { data: profile, loading: profileLoading } = useProfile()
    const { logActivity, flushLogs } = useActivityLog()
    const [loading, setLoading] = useState(false)
    const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
    const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null)
    const [documents, setDocuments] = useState<TeamDocument[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedDocTypeFilter, setSelectedDocTypeFilter] = useState<string>('all')

    const [showUploadForm, setShowUploadForm] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [uploadForm, setUploadForm] = useState({
        employee_id: '',
        document_type: '' as DocumentType,
        title: '',
        file: null as File | null,
        is_confidential: false,
        expiry_date: ''
    })
    const [titleError, setTitleError] = useState<string | null>(null)

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1)
    const [itemsPerPage, setItemsPerPage] = useState(10)

    // Load team members
    useEffect(() => {
        if (!profile) return

        const fetchTeam = async () => {
            try {
                const team = await UserService.listMyTeam()
                // Filter to keep only active agents/other users who are reports
                setTeamMembers(team || [])
            } catch (error) {
                console.error('Error fetching team members:', error)
            }
        }
        void fetchTeam()
    }, [profile])

    // Load documents for team
    useEffect(() => {
        if (!profile) return

        const loadDocs = async () => {
            setLoading(true)
            try {
                const documentService = new DocumentService(profile)
                const docs = await fetchTeamDocuments(profile, documentService, {
                    selectedEmployee,
                    teamMembers,
                })
                setDocuments(docs)
            } catch (error) {
                console.error('Error fetching team documents:', error)
                setDocuments([])
            } finally {
                setLoading(false)
            }
        }
        void loadDocs()
    }, [profile, teamMembers, selectedEmployee])

    // Document type summary counts
    const documentCounts = useMemo(() => {
        return {
            total: documents.length,
            offer_letter: documents.filter(doc => doc.document_type === 'offer_letter').length,
            id_proof: documents.filter(doc => doc.document_type === 'id_proof').length,
            policy: documents.filter(doc => doc.document_type === 'policy').length,
            other: documents.filter(doc => ['address_proof', 'experience_certificate', 'salary_slip', 'other'].includes(doc.document_type)).length,
        }
    }, [documents])

    // Filtered documents list
    const filteredDocuments = useMemo(() => {
        let filtered = [...documents]

        if (searchTerm) {
            const term = searchTerm.toLowerCase()
            filtered = filtered.filter(doc => {
                const employee = getDocumentEmployee(doc, teamMembers)
                const memberName = employee?.name?.toLowerCase() || ''
                const title = doc.title?.toLowerCase() || ''
                const docType = doc.document_type?.toLowerCase() || ''
                const fileName = doc.file_name?.toLowerCase() || ''

                return memberName.includes(term) ||
                    title.includes(term) ||
                    docType.includes(term) ||
                    fileName.includes(term)
            })
        }

        if (selectedDocTypeFilter !== 'all') {
            filtered = filtered.filter(doc => doc.document_type === selectedDocTypeFilter)
        }

        return filtered
    }, [documents, searchTerm, selectedDocTypeFilter, teamMembers])

    // Pagination
    const totalPages = Math.ceil(filteredDocuments.length / itemsPerPage)
    const paginatedDocuments = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage
        return filteredDocuments.slice(startIndex, startIndex + itemsPerPage)
    }, [filteredDocuments, currentPage, itemsPerPage])

    useEffect(() => {
        setCurrentPage(1)
    }, [searchTerm, selectedDocTypeFilter, selectedEmployee, itemsPerPage])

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

            logActivity('document_uploaded', 'action', {
                document_type: uploadForm.document_type,
                title: uploadForm.title,
                employee_id: targetUserId,
                uploaded_by_manager: profile.id
            })
            await flushLogs()

            setShowUploadForm(false)
            setUploadForm({
                employee_id: '',
                document_type: '' as DocumentType,
                title: '',
                file: null,
                is_confidential: false,
                expiry_date: ''
            })

            // Reload documents
            const docs = await fetchTeamDocuments(profile, documentService, {
                selectedEmployee,
                teamMembers,
            })
            setDocuments(docs)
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
            const doc = documents.find(d => d.id === documentId)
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

    const handlePreview = async (document: HRMSDocument) => {
        if (!profile) return
        try {
            const documentService = new DocumentService(profile)
            const dataUrl = await documentService.getDocumentDataUrl(document.id)
            const { previewDocument } = await import('@hrms/documents/utils/documentPreview')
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

            const deletedDoc = documents.find(d => d.id === documentId)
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

            // Reload documents
            const docs = await fetchTeamDocuments(profile, documentService, {
                selectedEmployee,
                teamMembers,
            })
            setDocuments(docs)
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

    if (profileLoading || loading) {
        return <Loader />
    }

    return (
        <div className="mx-auto w-full max-w-7xl p-6">
            {/* Page Header */}
            <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <div className="flex items-center mb-2">
                        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                            <i className="fas fa-folder-open text-white text-xl"></i>
                        </div>
                        <h1 className="text-4xl font-bold text-neutral-800">My Team Documents</h1>
                    </div>
                    <p className="text-neutral-600 text-lg">View and manage documents uploaded by your team members</p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                    <div className="relative w-full sm:w-64">
                        <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                        <input
                            type="text"
                            placeholder="Search team files..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800"
                        />
                    </div>

                    <button
                        onClick={() => setShowUploadForm(true)}
                        className="w-full sm:w-auto px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 font-medium"
                    >
                        <i className="fas fa-upload"></i>
                        Upload File
                    </button>
                </div>
            </div>

            {/* Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-4">
                <StatCard
                    title="Total Documents"
                    value={documentCounts.total}
                    icon="fas fa-file"
                    onClick={() => setSelectedDocTypeFilter('all')}
                    isActive={selectedDocTypeFilter === 'all'}
                    variant="primary"
                    minimal={true}
                />
                <StatCard
                    title="Offer Letters"
                    value={documentCounts.offer_letter}
                    icon="fas fa-file-contract"
                    onClick={() => setSelectedDocTypeFilter('offer_letter')}
                    isActive={selectedDocTypeFilter === 'offer_letter'}
                    variant="info"
                    minimal={true}
                />
                <StatCard
                    title="ID Proofs"
                    value={documentCounts.id_proof}
                    icon="fas fa-id-card"
                    onClick={() => setSelectedDocTypeFilter('id_proof')}
                    isActive={selectedDocTypeFilter === 'id_proof'}
                    variant="success"
                    minimal={true}
                />
                <StatCard
                    title="Policies"
                    value={documentCounts.policy}
                    icon="fas fa-file-alt"
                    onClick={() => setSelectedDocTypeFilter('policy')}
                    isActive={selectedDocTypeFilter === 'policy'}
                    variant="primary"
                    minimal={true}
                />
                <StatCard
                    title="Others"
                    value={documentCounts.other}
                    icon="fas fa-folder"
                    onClick={() => setSelectedDocTypeFilter('other')}
                    isActive={selectedDocTypeFilter === 'other'}
                    variant="warning"
                    minimal={true}
                />
            </div>

            {/* Selector Section */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
                <label className="block text-sm font-semibold text-neutral-700 mb-2">
                    Select Team Member
                </label>
                <select
                    value={selectedEmployee || ''}
                    onChange={(e) => setSelectedEmployee(e.target.value || null)}
                    className="w-full max-w-md px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800"
                >
                    <option value="">All Team Members</option>
                    {teamMembers.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.role})
                        </option>
                    ))}
                </select>
            </div>

            {/* Documents Table */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-neutral-900">Documents List</h2>
                    <div className="flex items-center space-x-2">
                        <span className="text-sm text-neutral-600">Show:</span>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => setItemsPerPage(Number(e.target.value))}
                            className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
                        >
                            <option value={5}>5 items</option>
                            <option value={10}>10 items</option>
                            <option value={20}>20 items</option>
                        </select>
                    </div>
                </div>

                {filteredDocuments.length === 0 ? (
                    <div className="text-center py-12">
                        <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <i className="fas fa-file text-neutral-400 text-2xl"></i>
                        </div>
                        <p className="text-neutral-600 text-lg">No team documents found</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-neutral-200">
                                    <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Employee</th>
                                    <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Document</th>
                                    <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Type</th>
                                    <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Upload Date</th>
                                    <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Size</th>
                                    <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedDocuments.map((doc) => {
                                    const employee = getDocumentEmployee(doc, teamMembers)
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
                                                        className="w-9 h-9 flex items-center justify-center rounded-full bg-primary/10 text-primary hover:text-primary-dark cursor-pointer transition-all shadow-sm"
                                                        title="View document"
                                                    >
                                                        <i className="fas fa-eye text-sm"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleDownload(doc.id)}
                                                        className="w-9 h-9 flex items-center justify-center rounded-full bg-success/10 text-success hover:text-success-dark cursor-pointer transition-all shadow-sm"
                                                        title="Download document"
                                                    >
                                                        <i className="fas fa-download text-sm"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(doc.id)}
                                                        className="w-9 h-9 flex items-center justify-center rounded-full bg-error/10 text-error hover:text-error-dark cursor-pointer transition-all shadow-sm"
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

                {/* Pagination Controls */}
                {totalPages > 1 && (
                    <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
                        <div className="flex items-center justify-between">
                            <button
                                onClick={() => setCurrentPage(1)}
                                disabled={currentPage === 1}
                                className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                <i className="fas fa-angle-double-left mr-1"></i>
                                First
                            </button>
                            <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                <i className="fas fa-angle-left mr-1"></i>
                                Previous
                            </button>
                            <span className="text-sm text-neutral-600">
                                Page {currentPage} of {totalPages}
                            </span>
                            <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                Next
                                <i className="fas fa-angle-right ml-1"></i>
                            </button>
                            <button
                                onClick={() => setCurrentPage(totalPages)}
                                disabled={currentPage === totalPages}
                                className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                Last
                                <i className="fas fa-angle-double-right ml-1"></i>
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Upload Modal */}
            {showUploadForm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto shadow-2xl">
                        <h2 className="text-2xl font-bold text-neutral-900 mb-4">Upload Team Document</h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">Team Member <span className="text-error">*</span></label>
                                <select
                                    value={uploadForm.employee_id}
                                    onChange={(e) => setUploadForm({ ...uploadForm, employee_id: e.target.value })}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800"
                                >
                                    <option value="">Select team member</option>
                                    {teamMembers.map((emp) => (
                                        <option key={emp.id} value={emp.id}>{emp.name}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">Document Type <span className="text-error">*</span></label>
                                <select
                                    value={uploadForm.document_type}
                                    onChange={(e) => setUploadForm({ ...uploadForm, document_type: e.target.value as DocumentType })}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800"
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
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800"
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
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800"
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
                                <label htmlFor="is_confidential" className="text-sm text-neutral-700 select-none">Mark as confidential</label>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">Expiry Date (Optional)</label>
                                <input
                                    type="date"
                                    value={uploadForm.expiry_date}
                                    onChange={(e) => setUploadForm({ ...uploadForm, expiry_date: e.target.value })}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800"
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
                                    disabled={isUploading || !uploadForm.file || !uploadForm.document_type || !uploadForm.title || !uploadForm.employee_id || !!titleError}
                                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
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
                </div>
            )}
        </div>
    )
}
