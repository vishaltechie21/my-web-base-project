import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { HRMSDocument, DocumentType } from '@hrms/types'
import EmployeeTimelineService from '@hrms/employees/api/employeeTimelineService'
import { UploadService } from '@shared/api/uploadService'

export class DocumentService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Upload document
   */
  async uploadDocument(
    userId: string,
    file: File,
    documentType: DocumentType,
    metadata?: {
      title?: string
      is_confidential?: boolean
      expiry_date?: string
      metadata?: Record<string, unknown>
    }
  ): Promise<HRMSDocument> {
    if (!userId || !documentType || !file) {
      throw new Error('User ID, Document Type, and File are required')
    }
    try {
      // 1. Upload file to Cloudinary via backend upload service
      const cloudinaryUrl = await UploadService.uploadFile(file, 'documents')

      // 2. Create document record via backend HRMS Document API
      const response = await fetch(`${API_BASE_URL}/api/hrms-documents`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          user_id: userId,
          document_type: documentType,
          title: metadata?.title || file.name,
          file_path: cloudinaryUrl,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type,
          uploaded_by: this.user.id,
          is_confidential: metadata?.is_confidential || false,
          expiry_date: metadata?.expiry_date || null,
          metadata: metadata?.metadata || {}
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create document record')
      }

      const result = await response.json()
      const document = result.data as HRMSDocument

      // 3. Create timeline event
      try {
        const timelineService = new EmployeeTimelineService(this.user)
        await timelineService.createTimelineEvent({
          employee_id: userId,
          event_type: 'document_uploaded',
          title: 'Document Uploaded',
          description: `Uploaded document: ${metadata?.title || file.name}`,
          metadata: {
            document_id: document.id,
            document_type: documentType,
            file_name: file.name
          }
        })
      } catch (timelineError) {
        console.error('Error creating timeline event for document upload:', timelineError)
      }

      return document
    } catch (error) {
      console.error('Error in uploadDocument:', error)
      throw error
    }
  }

  /**
   * Get documents for user(s)
   */
  async getDocuments(
    userId?: string | string[],
    documentType?: DocumentType,
    organizationId?: string,
    managerId?: string
  ): Promise<HRMSDocument[]> {
    try {
      const params = new URLSearchParams()
      
      if (organizationId) {
        params.append('organizationId', organizationId)
      } else if (managerId) {
        params.append('managerId', managerId)
      } else if (userId) {
        if (Array.isArray(userId)) {
          userId
            .filter(id => {
              if (!id || typeof id !== 'string') return false;
              if (id === '[object Object]' || id.includes('[object')) return false;
              // Ensure it looks like a UUID (approximate check)
              return id.length > 30; 
            })
            .forEach(id => params.append('userId', id))
        } else if (typeof userId === 'string' && userId.length > 30 && userId !== '[object Object]') {
          params.append('userId', userId)
        }
      }
      
      if (documentType) params.append('documentType', documentType)

      const response = await fetch(`${API_BASE_URL}/api/hrms-documents?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        console.error('Document API Error Details:', error)
        throw new Error(error.error || 'Failed to fetch documents')
      }

      const result = await response.json()
      return (result.data as HRMSDocument[]) || []
    } catch (error) {
      console.error('Error in getDocuments:', error)
      throw error
    }
  }

  /**
   * Delete document
   */
  async deleteDocument(documentId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/hrms-documents/${documentId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete document')
      }
    } catch (error) {
      console.error('Error in deleteDocument:', error)
      throw error
    }
  }

  /**
   * Get document data URL (for base64/Cloudinary documents)
   */
  async getDocumentDataUrl(documentId: string): Promise<string> {
    try {
      // Fetch document from backend
      const response = await fetch(`${API_BASE_URL}/api/hrms-documents?id=${documentId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch document details')
      const result = await response.json()
      const documents = result.data as HRMSDocument[]
      const document = documents.find(d => d.id === documentId)

      if (!document) throw new Error('Document not found')

      // Return base64 data URL if file_data exists
      if (document.file_data) {
        return `data:${document.mime_type || 'application/octet-stream'};base64,${document.file_data}`
      }

      // Return Cloudinary URL if exists
      if (document.file_path && document.file_path.startsWith('http')) {
        return document.file_path
      }

      throw new Error('Document has no file path or file data')
    } catch (error) {
      console.error('Error in getDocumentDataUrl:', error)
      throw error
    }
  }

  /**
   * Download document (returns blob)
   */
  async downloadDocument(documentId: string): Promise<Blob> {
    try {
      const dataUrl = await this.getDocumentDataUrl(documentId)
      const response = await fetch(dataUrl)
      if (!response.ok) throw new Error('Failed to download document')
      return await response.blob()
    } catch (error) {
      console.error('Error in downloadDocument:', error)
      throw error
    }
  }

  /**
   * Get documents expiring soon
   */
  async getDocumentsExpiringSoon(
    organizationId: string,
    daysAhead: number = 30
  ): Promise<HRMSDocument[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/hrms-documents/expiring?organizationId=${organizationId}&daysAhead=${daysAhead}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch expiring documents')
      }

      const result = await response.json()
      return (result.data as HRMSDocument[]) || []
    } catch (error) {
      console.error('Error in getDocumentsExpiringSoon:', error)
      throw error
    }
  }
}
