import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { DocumentService } from '../../services/documentService'
import { EmployeeService } from '../../services/employeeService'
import type { HRMSDocument, DocumentType } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'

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
    file: null as File | null
  })

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const documentService = new DocumentService(profile)
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const emps = await employeeService.getEmployeesByOrganization(organizationId)
          setEmployees(emps)
        }

        const userId = selectedEmployee || profile.id
        const docs = await documentService.getDocuments(userId)
        setDocuments(docs)
      } catch (error) {
        console.error('Error loading documents:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, selectedEmployee])

  const handleUpload = async () => {
    if (!profile || !uploadForm.file) return
    try {
      const documentService = new DocumentService(profile)
      await documentService.uploadDocument(
        uploadForm.employee_id || profile.id,
        uploadForm.file,
        uploadForm.document_type,
        { title: uploadForm.title }
      )
      setShowUploadForm(false)
      setUploadForm({ employee_id: '', document_type: '' as DocumentType, title: '', file: null })
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error uploading document:', error)
      alert('Failed to upload document')
    }
  }

  const handleDownload = async (documentId: string) => {
    if (!profile) return
    try {
      const documentService = new DocumentService(profile)
      const blob = await documentService.downloadDocument(documentId)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `document-${documentId}`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error downloading document:', error)
      alert('Failed to download document')
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading documents...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-file text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Document Management</h1>
            <p className="text-neutral-600 text-lg">Manage employee documents</p>
          </div>
        </div>
        <button
          onClick={() => setShowUploadForm(true)}
          className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
        >
          <i className="fas fa-upload mr-2"></i>
          Upload Document
        </button>
      </div>

      {/* Filters */}
      {employees.length > 0 && (profile?.role === 'administrator' || profile?.role === 'organization') && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
          <label className="block text-sm font-medium text-neutral-700 mb-2">Employee</label>
          <select
            value={selectedEmployee || ''}
            onChange={(e) => setSelectedEmployee(e.target.value || null)}
            className="w-full max-w-md px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">My Documents</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Documents Grid */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Documents</h2>
        {documents.length === 0 ? (
          <p className="text-neutral-600">No documents found</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {documents.map((doc) => (
              <div key={doc.id} className="border border-neutral-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center flex-1">
                    <i className="fas fa-file text-primary text-2xl mr-3"></i>
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-900">{doc.title}</h3>
                      <p className="text-sm text-neutral-600">{doc.document_type}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-4">
                  <p className="text-xs text-neutral-500">{new Date(doc.created_at).toLocaleDateString()}</p>
                  <button
                    onClick={() => handleDownload(doc.id)}
                    className="text-primary hover:text-primary/80 text-sm"
                  >
                    <i className="fas fa-download mr-1"></i>
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upload Form Modal */}
      {showUploadForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h2 className="text-2xl font-bold text-neutral-900 mb-4">Upload Document</h2>
            <div className="space-y-4">
              {employees.length > 0 && (profile?.role === 'administrator' || profile?.role === 'organization') && (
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
                <label className="block text-sm font-medium text-neutral-700 mb-2">Document Type</label>
                <select
                  value={uploadForm.document_type}
                  onChange={(e) => setUploadForm({ ...uploadForm, document_type: e.target.value as DocumentType })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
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
                <label className="block text-sm font-medium text-neutral-700 mb-2">Title</label>
                <input
                  type="text"
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">File</label>
                <input
                  type="file"
                  onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowUploadForm(false)}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpload}
                  disabled={!uploadForm.file || !uploadForm.document_type}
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

