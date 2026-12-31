import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { Notice, CreateNoticeData } from '@hrms/types'

const activeNoticesCache: Record<string, { data: Notice[]; timestamp: number } | undefined> = {}
const activeNoticesInFlight: Record<string, Promise<Notice[]> | undefined> = {}
const NOTICES_TTL_MS = 60000

export class NoticeService {
    constructor(private user: CrmUserProfile) { }

    private getHeaders() {
        return getAuthHeaders()
    }

    /**
     * Get the active notices of an organization, or only those of one type.
     * Every caller shares one request, so the type is picked after loading.
     */
    async getActiveNotices(organizationId: string, noticeType?: 'notice' | 'birthday'): Promise<Notice[]> {
        const notices = await this.loadActiveNotices(organizationId)
        return noticeType ? notices.filter((notice) => (notice.notice_type ?? 'notice') === noticeType) : notices
    }

    private async loadActiveNotices(organizationId: string): Promise<Notice[]> {
        const cached = activeNoticesCache[organizationId]
        if (cached && Date.now() - cached.timestamp < NOTICES_TTL_MS) {
            return cached.data
        }

        const inFlight = activeNoticesInFlight[organizationId]
        if (inFlight) {
            return inFlight
        }

        activeNoticesInFlight[organizationId] = (async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/api/notices/active/${organizationId}`, {
                    headers: this.getHeaders()
                })

                if (!response.ok) {
                    const error = await response.json()
                    throw new Error(error.error || 'Failed to fetch active notices')
                }

                const result = await response.json()
                const data = (result.data as Notice[]) || []
                activeNoticesCache[organizationId] = { data, timestamp: Date.now() }
                return data
            } catch (error) {
                console.error('Error in getActiveNotices:', error)
                throw error
            } finally {
                delete activeNoticesInFlight[organizationId]
            }
        })()

        return activeNoticesInFlight[organizationId]
    }

    /**
     * Get all notices managed by an HR/Organization (including inactive/expired)
     */
    async getAllNotices(organizationId: string): Promise<Notice[]> {
        try {
            const response = await fetch(`${API_BASE_URL}/api/notices/all/${organizationId}`, {
                headers: this.getHeaders()
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to fetch all notices')
            }

            const result = await response.json()
            return (result.data as Notice[]) || []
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

            const response = await fetch(`${API_BASE_URL}/api/notices`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({
                    organization_id: organizationId,
                    author_id: this.user.id,
                    ...data
                })
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to create notice')
            }

            const result = await response.json()
            return result.data as Notice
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

            const response = await fetch(`${API_BASE_URL}/api/notices/${noticeId}`, {
                method: 'PUT',
                headers: this.getHeaders(),
                body: JSON.stringify(data)
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to update notice')
            }

            const result = await response.json()
            return result.data as Notice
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

            const response = await fetch(`${API_BASE_URL}/api/notices/${noticeId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to delete notice')
            }
        } catch (error) {
            console.error('Error in deleteNotice:', error)
            throw error
        }
    }
}
