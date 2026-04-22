import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { Notice, CreateNoticeData, NoticeType } from '../types/hrms'

export class NoticeService {
    constructor(private user: CrmUserProfile) { }

    /**
     * Get all active notices for an organization
     */
    async getActiveNotices(organizationId: string, noticeType?: NoticeType): Promise<Notice[]> {
        try {
            const now = new Date().toISOString()
            let query = supabase
                .from('notices')
                .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .or(`expires_at.is.null,expires_at.gt.${now}`)
                .order('created_at', { ascending: false })

            if (noticeType) {
                query = query.eq('notice_type', noticeType)
            }

            const { data, error } = await query

            if (error) {
                console.error('Error fetching notices:', error)
                throw new Error(`Failed to fetch notices: ${error.message}`)
            }

            return (data as Notice[]) || []
        } catch (error) {
            console.error('Error in getActiveNotices:', error)
            throw error
        }
    }

    /**
     * Get all notices managed by an HR/Organization (including inactive/expired)
     */
    async getAllNotices(organizationId: string): Promise<Notice[]> {
        try {
            const { data, error } = await supabase
                .from('notices')
                .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
                .eq('organization_id', organizationId)
                .order('created_at', { ascending: false })

            if (error) {
                console.error('Error fetching all notices:', error)
                throw new Error(`Failed to fetch notices: ${error.message}`)
            }

            return (data as Notice[]) || []
        } catch (error) {
            console.error('Error in getAllNotices:', error)
            throw error
        }
    }

    /**
     * Create a new notice (HR or Organization only)
     */
    async createNotice(organizationId: string, data: CreateNoticeData): Promise<Notice> {
        try {
            // Permission check
            if (this.user.role !== 'hr' && this.user.role !== 'organization' && this.user.role !== 'administrator') {
                throw new Error('You do not have permission to create notices')
            }

            const { data: notice, error } = await supabase
                .from('notices')
                .insert({
                    organization_id: organizationId,
                    author_id: this.user.id,
                    title: data.title,
                    content: data.content,
                    priority: data.priority || 'medium',
                    notice_type: data.notice_type || 'notice',
                    celebrant_name: data.celebrant_name || null,
                    image_url: data.image_url || null,
                    expires_at: data.expires_at || null,
                    is_active: data.is_active ?? true
                })
                .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
                .single()

            if (error) {
                console.error('Error creating notice:', error)
                throw new Error(`Failed to create notice: ${error.message}`)
            }

            return notice as Notice
        } catch (error) {
            console.error('Error in createNotice:', error)
            throw error
        }
    }

    /**
     * Update a notice
     */
    async updateNotice(noticeId: string, data: Partial<CreateNoticeData>): Promise<Notice> {
        try {
            // Permission check
            if (this.user.role !== 'hr' && this.user.role !== 'organization' && this.user.role !== 'administrator') {
                throw new Error('You do not have permission to update notices')
            }

            const { data: notice, error } = await supabase
                .from('notices')
                .update({
                    ...data,
                    updated_at: new Date().toISOString()
                })
                .eq('id', noticeId)
                .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
                .single()

            if (error) {
                console.error('Error updating notice:', error)
                throw new Error(`Failed to update notice: ${error.message}`)
            }

            return notice as Notice
        } catch (error) {
            console.error('Error in updateNotice:', error)
            throw error
        }
    }

    /**
     * Delete a notice
     */
    async deleteNotice(noticeId: string): Promise<void> {
        try {
            // Permission check
            if (this.user.role !== 'hr' && this.user.role !== 'organization' && this.user.role !== 'administrator') {
                throw new Error('You do not have permission to delete notices')
            }

            const { error } = await supabase
                .from('notices')
                .delete()
                .eq('id', noticeId)

            if (error) {
                console.error('Error deleting notice:', error)
                throw new Error(`Failed to delete notice: ${error.message}`)
            }
        } catch (error) {
            console.error('Error in deleteNotice:', error)
            throw error
        }
    }
}
