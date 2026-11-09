// Notices & Announcements
export type NoticePriority = 'low' | 'medium' | 'high'
export type NoticeType = 'notice' | 'birthday'

export interface Notice {
  id: string
  organization_id: string
  author_id: string
  title: string
  content: string
  priority: NoticePriority
  notice_type: NoticeType
  celebrant_name: string | null
  image_url: string | null
  is_active: boolean
  expires_at: string | null
  created_at: string
  updated_at: string
  // Joined data
  author?: { id: string; name: string; email: string; role: string }
}

export interface CreateNoticeData {
  title: string
  content: string
  priority?: NoticePriority
  notice_type?: NoticeType
  celebrant_name?: string | null
  image_url?: string | null
  expires_at?: string | null
  is_active?: boolean
}
