import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { HRMSDocument, DocumentType } from '../types/hrms'

export class DocumentService {
  constructor(private user: CrmUserProfile) {}

  /**
   * Convert file to base64 string
   */
  private async fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          // Remove data URL prefix (e.g., "data:image/png;base64,")
          const base64 = reader.result.split(',')[1]
          resolve(base64)
        } else {
          reject(new Error('Failed to convert file to base64'))
        }
      }
      reader.onerror = () => reject(new Error('Error reading file'))
      reader.readAsDataURL(file)
    })
  }

  /**
   * Upload document as base64 to database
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
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You can only upload documents for yourself')
      } else if (this.user.role === 'manager') {
        // Manager can upload for themselves or their team members
        if (this.user.id === userId) {
          // Manager uploading for themselves - allow it
        } else {
          // Manager uploading for someone else - check if it's a team member
          const { data: teamMember } = await supabase
            .from('users')
            .select('id')
            .eq('id', userId)
            .eq('parent_id', this.user.id)
            .eq('role', 'agent')
            .single()
          
          if (!teamMember) {
            throw new Error('You can only upload documents for your team members')
          }
        }
      }

      // Validate file size (limit to 10MB for base64 storage)
      const maxSize = 10 * 1024 * 1024 // 10MB
      if (file.size > maxSize) {
        throw new Error('File size exceeds 10MB limit. Please use a smaller file.')
      }

      // Convert file to base64
      const fileData = await this.fileToBase64(file)

      // Create document record with base64 data
      const { data: document, error: dbError } = await supabase
        .from('hrms_documents')
        .insert({
          user_id: userId,
          document_type: documentType,
          title: metadata?.title || file.name,
          file_path: null, // Not using storage anymore
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type,
          file_data: fileData,
          uploaded_by: this.user.id,
          is_confidential: metadata?.is_confidential || false,
          expiry_date: metadata?.expiry_date || null,
          metadata: metadata?.metadata || {}
        })
        .select()
        .single()

      if (dbError) {
        console.error('Error creating document record:', dbError)
        throw new Error(`Failed to create document record: ${dbError.message}`)
      }

      return document as HRMSDocument
    } catch (error) {
      console.error('Error in uploadDocument:', error)
      throw error
    }
  }

  /**
   * Get documents for user(s)
   */
  async getDocuments(
    userId: string | string[],
    documentType?: DocumentType
  ): Promise<HRMSDocument[]> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        if (Array.isArray(userId) || this.user.id !== userId) {
          throw new Error('You can only view your own documents')
        }
      } else if (this.user.role === 'manager') {
        // Manager can view documents for their team and themselves
        if (Array.isArray(userId)) {
          // Check if all user IDs are in manager's team or are the manager themselves
          const { data: teamMembers } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', this.user.id)
            .eq('role', 'agent')
            .in('id', userId)
          
          const teamMemberIds = teamMembers?.map(m => m.id) || []
          // Allow manager's own ID
          const allowedIds = [...teamMemberIds, this.user.id]
          const invalidIds = userId.filter(id => !allowedIds.includes(id))
          if (invalidIds.length > 0) {
            throw new Error('You can only view documents for your team members or yourself')
          }
        } else {
          // Check if single user is in manager's team or is the manager themselves
          if (userId === this.user.id) {
            // Manager viewing their own documents - allowed
          } else {
            const { data: teamMember } = await supabase
              .from('users')
              .select('id')
              .eq('id', userId)
              .eq('parent_id', this.user.id)
              .eq('role', 'agent')
              .single()
            
            if (!teamMember) {
              throw new Error('You can only view documents for your team members or yourself')
            }
          }
        }
      } else if (this.user.role === 'organization' || this.user.role === 'hr') {
        // Organization and HR can view documents for their organization's employees
        const organizationId = this.user.role === 'organization' ? this.user.id : this.user.organization_id
        
        if (!organizationId) {
          throw new Error('Organization ID not found')
        }

        if (Array.isArray(userId)) {
          // Verify all user IDs belong to the organization
          const { data: orgUsers } = await supabase
            .from('users')
            .select('id')
            .eq('organization_id', organizationId)
            .in('id', userId)
          
          const orgUserIds = orgUsers?.map(u => u.id) || []
          const invalidIds = userId.filter(id => !orgUserIds.includes(id))
          if (invalidIds.length > 0) {
            throw new Error('You can only view documents for your organization employees')
          }
        } else {
          // Verify single user belongs to the organization
          const { data: orgUser } = await supabase
            .from('users')
            .select('id')
            .eq('id', userId)
            .eq('organization_id', organizationId)
            .single()
          
          if (!orgUser) {
            throw new Error('You can only view documents for your organization employees')
          }
        }
      } else if (this.user.role === 'administrator') {
        // Administrator can view all documents - no restrictions
        // Allow access to any user IDs
      }

      let query = supabase
        .from('hrms_documents')
        .select(
          `
          *,
          uploaded_by_user:users!hrms_documents_uploaded_by_fkey (id, name),
          user:users!hrms_documents_user_id_fkey (id, name, email)
        `
        )

      // Handle single user or multiple users
      if (Array.isArray(userId)) {
        if (userId.length === 0) {
          return []
        }
        query = query.in('user_id', userId)
      } else {
        query = query.eq('user_id', userId)
      }

      if (documentType) {
        query = query.eq('document_type', documentType)
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching documents:', error)
        throw new Error(`Failed to fetch documents: ${error.message}`)
      }

      return (data as HRMSDocument[]) || []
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
      // Get document to check permissions
      const { data: document, error: fetchError } = await supabase
        .from('hrms_documents')
        .select('*')
        .eq('id', documentId)
        .single()

      if (fetchError || !document) {
        throw new Error('Document not found')
      }

      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== document.user_id) {
        throw new Error('You do not have permission to delete this document')
      } else if (this.user.role === 'manager') {
        // Managers cannot delete documents
        throw new Error('Managers cannot delete documents')
      }

      // Delete from storage if file_path exists (for backward compatibility)
      if (document.file_path) {
        const { error: storageError } = await supabase.storage
          .from('hrms-documents')
          .remove([document.file_path])

        if (storageError) {
          console.error('Error deleting file from storage:', storageError)
          // Continue with DB deletion even if storage deletion fails
        }
      }

      // Delete from database
      const { error: dbError } = await supabase
        .from('hrms_documents')
        .delete()
        .eq('id', documentId)

      if (dbError) {
        console.error('Error deleting document record:', dbError)
        throw new Error(`Failed to delete document: ${dbError.message}`)
      }
    } catch (error) {
      console.error('Error in deleteDocument:', error)
      throw error
    }
  }

  /**
   * Get document data URL (for base64 documents)
   */
  async getDocumentDataUrl(documentId: string): Promise<string> {
    try {
      // Get document
      const { data: document, error: fetchError } = await supabase
        .from('hrms_documents')
        .select('*')
        .eq('id', documentId)
        .single()

      if (fetchError || !document) {
        throw new Error('Document not found')
      }

      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== document.user_id) {
        throw new Error('You do not have permission to access this document')
      }

      // If document has base64 data, return data URL
      if (document.file_data) {
        return `data:${document.mime_type};base64,${document.file_data}`
      }

      // Fallback to storage URL if file_path exists (for backward compatibility)
      if (document.file_path) {
        const { data: urlData, error: urlError } = await supabase.storage
          .from('hrms-documents')
          .createSignedUrl(document.file_path, 3600)

        if (urlError || !urlData) {
          console.error('Error generating document URL:', urlError)
          throw new Error('Failed to generate document URL')
        }

        return urlData.signedUrl
      }

      throw new Error('Document has no file data')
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

      // If it's a data URL (base64), convert to blob
      if (dataUrl.startsWith('data:')) {
        const response = await fetch(dataUrl)
        return await response.blob()
      }

      // Otherwise, fetch from URL
      const response = await fetch(dataUrl)
      if (!response.ok) {
        throw new Error('Failed to download document')
      }

      return await response.blob()
    } catch (error) {
      console.error('Error in downloadDocument:', error)
      throw error
    }
  }

  /**
   * Get documents expiring soon (for reminders)
   */
  async getDocumentsExpiringSoon(
    organizationId: string,
    daysAhead: number = 30
  ): Promise<HRMSDocument[]> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to view expiring documents')
      }

      // Get all users in organization
      const { data: orgUsers } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId)
        .in('role', ['manager', 'agent'])

      const userIds = orgUsers?.map((u) => u.id) || []
      if (userIds.length === 0) {
        return []
      }

      const today = new Date()
      const futureDate = new Date()
      futureDate.setDate(today.getDate() + daysAhead)

      const { data, error } = await supabase
        .from('hrms_documents')
        .select('*')
        .in('user_id', userIds)
        .not('expiry_date', 'is', null)
        .gte('expiry_date', today.toISOString().split('T')[0])
        .lte('expiry_date', futureDate.toISOString().split('T')[0])
        .order('expiry_date', { ascending: true })

      if (error) {
        console.error('Error fetching expiring documents:', error)
        throw new Error(`Failed to fetch expiring documents: ${error.message}`)
      }

      return (data as HRMSDocument[]) || []
    } catch (error) {
      console.error('Error in getDocumentsExpiringSoon:', error)
      throw error
    }
  }
}

