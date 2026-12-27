import { useState, useEffect } from 'react'
import { NoticeService } from '@hrms/notices/api/noticeService'
import type { Notice } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import { format } from 'date-fns'

interface NoticeBoardProps {
    profile: CrmUserProfile
}

export default function NoticeBoard({ profile }: NoticeBoardProps) {
    const [notices, setNotices] = useState<Notice[]>([])
    const [loading, setLoading] = useState(true)
    const organizationId = profile.organization_id || profile.id

    useEffect(() => {
        if (!organizationId) return

        const fetchNotices = async () => {
            try {
                const noticeService = new NoticeService(profile)
                const data = await noticeService.getActiveNotices(organizationId, 'notice')
                setNotices(data)
            } catch (error) {
                console.error('Error fetching notices:', error)
            } finally {
                setLoading(false)
            }
        }

        fetchNotices()
    }, [organizationId, profile])

    if (loading) {
        return (
            <div className="rounded-xl border border-neutral-200 bg-white shadow-2xs p-3 sm:p-4 mb-8 animate-pulse">
                <div className="h-6 w-48 bg-neutral-200 rounded mb-6"></div>
                <div className="space-y-4">
                    <div className="h-20 bg-neutral-100 rounded"></div>
                    <div className="h-20 bg-neutral-100 rounded"></div>
                </div>
            </div>
        )
    }

    if (notices.length === 0) return null

    return (
        <div className="bg-white p-6 rounded-lg shadow-lg border-2 border-primary/20 mb-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                <i className="fas fa-bullhorn text-6xl text-primary transform rotate-12"></i>
            </div>

            <h2 className="text-xl font-bold text-neutral-900 flex items-center mb-6">
                <i className="fas fa-bullhorn w-6 h-6 mr-3 text-primary"></i>
                Announcements & Notices
            </h2>

            <div className="space-y-4">
                {notices.map((notice) => (
                    <div
                        key={notice.id}
                        className={`p-4 rounded-xl border-l-4 shadow-sm transition-all hover:shadow-md ${notice.priority === 'high' ? 'border-error bg-error/5' :
                                notice.priority === 'medium' ? 'border-warning bg-warning/5' :
                                    'border-success bg-success/5'
                            }`}
                    >
                        <div className="flex justify-between items-start mb-2">
                            <h3 className="font-bold text-neutral-800 text-lg">{notice.title}</h3>
                            <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${notice.priority === 'high' ? 'bg-error text-white' :
                                    notice.priority === 'medium' ? 'bg-warning text-white' :
                                        'bg-success text-white'
                                }`}>
                                {notice.priority}
                            </span>
                        </div>
                        <p className="text-neutral-700 whitespace-pre-wrap mb-3">{notice.content}</p>
                        <div className="flex items-center text-xs text-neutral-500 font-medium">
                            <i className="fas fa-user-circle mr-1.5"></i>
                            <span>{notice.author?.name || 'Admin'}</span>
                            <span className="mx-2 font-bold opacity-30">•</span>
                            <i className="fas fa-clock mr-1.5"></i>
                            <span>{format(new Date(notice.created_at), 'dd MMM yyyy')}</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
