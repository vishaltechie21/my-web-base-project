import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { HRMSDocument, DocumentType } from '../types/hrms'

export class DocumentService {
  constructor(private user: CrmUserProfile) {}

  /**
   * Upload document to Supabase Storage and create metadata record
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
        // Manager can only upload for their team members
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

      // Generate unique file path
      const fileExt = file.name.split('.').pop()
      const fileName = `${userId}/${documentType}/${Date.now()}.${fileExt}`
      const filePath = `hrms-documents/${fileName}`

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('hrms-documents')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false
        })

      if (uploadError) {
        console.error('Error uploading file:', uploadError)
        throw new Error(`Failed to upload document: ${uploadError.message}`)
      }

      // Create document record
      const { data: document, error: dbError } = await supabase
        .from('hrms_documents')
        .insert({
          user_id: userId,
          document_type: documentType,
          title: metadata?.title || file.name,
          file_path: filePath,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type,
          uploaded_by: this.user.id,
          is_confidential: metadata?.is_confidential || false,
          expiry_date: metadata?.expiry_date || null,
          metadata: metadata?.metadata || {}
        })
        .select()
        .single()

      if (dbError) {
        // Clean up uploaded file if DB insert fails
        await supabase.storage.from('hrms-documents').remove([filePath])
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
        // Manager can only view documents for their team
        if (Array.isArray(userId)) {
          // Check if all user IDs are in manager's team
          const { data: teamMembers } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', this.user.id)
            .eq('role', 'agent')
            .in('id', userId)
          
          const teamMemberIds = teamMembers?.map(m => m.id) || []
          const invalidIds = userId.filter(id => !teamMemberIds.includes(id))
          if (invalidIds.length > 0) {
            throw new Error('You can only view documents for your team members')
          }
        } else {
          // Check if single user is in manager's team
          const { data: teamMember } = await supabase
            .from('users')
            .select('id')
            .eq('id', userId)
            .eq('parent_id', this.user.id)
            .eq('role', 'agent')
            .single()
          
          if (!teamMember) {
            throw new Error('You can only view documents for your team members')
          }
        }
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

      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from('hrms-documents')
        .remove([document.file_path])

      if (storageError) {
        console.error('Error deleting file from storage:', storageError)
        // Continue with DB deletion even if storage deletion fails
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
   * Get document download URL
   */
  async getDocumentUrl(documentId: string): Promise<string> {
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

      // Get signed URL (valid for 1 hour)
      const { data: urlData, error: urlError } = await supabase.storage
        .from('hrms-documents')
        .createSignedUrl(document.file_path, 3600)

      if (urlError || !urlData) {
        console.error('Error generating document URL:', urlError)
        throw new Error('Failed to generate document URL')
      }

      return urlData.signedUrl
    } catch (error) {
      console.error('Error in getDocumentUrl:', error)
      throw error
    }
  }

  /**
   * Download document (returns blob)
   */
  async downloadDocument(documentId: string): Promise<Blob> {
    try {
      const url = await this.getDocumentUrl(documentId)

      const response = await fetch(url)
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

