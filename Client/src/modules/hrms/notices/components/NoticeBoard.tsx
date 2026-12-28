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
            <div className="rounded-xl border border-neutral-200 bg-white shadow-2xs p-3 sm:p-4 animate-pulse">
                <div className="h-6 w-48 bg-neutral-200 rounded mb-3"></div>
                <div className="space-y-2">
                    <div className="h-12 bg-neutral-100 rounded"></div>
                    <div className="h-12 bg-neutral-100 rounded"></div>
                </div>
            </div>
        )
    }

    if (notices.length === 0) return null

    return (
        <section className="rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs sm:p-4">
            <h2 className="mb-2 text-sm font-semibold text-neutral-900">
                <i className="fas fa-bullhorn mr-2 text-xs text-primary" aria-hidden />
                Announcements & Notices
            </h2>

            <div className="max-h-80 space-y-2 overflow-y-auto">
                {notices.map((notice) => (
                    <div
                        key={notice.id}
                        className={`rounded-lg border-l-4 px-3 py-2 ${notice.priority === 'high' ? 'border-error bg-error/5' :
                                notice.priority === 'medium' ? 'border-warning bg-warning/5' :
                                    'border-success bg-success/5'
                            }`}
                    >
                        <div className="mb-1 flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-neutral-900">{notice.title}</h3>
                            <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${notice.priority === 'high' ? 'bg-error text-white' :
                                    notice.priority === 'medium' ? 'bg-warning text-white' :
                                        'bg-success text-white'
                                }`}>
                                {notice.priority}
                            </span>
                        </div>
                        <p className="mb-1 whitespace-pre-wrap text-sm text-neutral-700">{notice.content}</p>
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
        </section>
    )
}
