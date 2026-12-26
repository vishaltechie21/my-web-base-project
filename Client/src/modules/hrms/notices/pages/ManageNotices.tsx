import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { NoticeService } from '@hrms/notices/api/noticeService'
import Swal from 'sweetalert2'
import type { Notice } from '@hrms/types'
import Loader from '@shared/components/Loader'
import { format } from 'date-fns'
import { PageHeader } from '@shared/components/ui/PageHeader'

export default function ManageNotices() {
    const navigate = useNavigate()
    const { data: profile, loading: profileLoading } = useProfile()
    const [loading, setLoading] = useState(false)
    const [notices, setNotices] = useState<Notice[]>([])
    const [searchTerm, setSearchTerm] = useState('')


    // Pagination state
    const [currentPage, setCurrentPage] = useState(1)
    const [itemsPerPage, setItemsPerPage] = useState(10)
    const organizationId = profile?.organization_id || profile?.id

    useEffect(() => {
        if (!profile || !organizationId) return

        const loadNotices = async () => {
            setLoading(true)
            try {
                const noticeService = new NoticeService(profile)
                const data = await noticeService.getAllNotices(organizationId)
                setNotices(data)
            } catch (error) {
                console.error('Error loading notices:', error)
            } finally {
                setLoading(false)
            }
        }

        loadNotices()
    }, [profile, organizationId])

    const handleDelete = async (id: string) => {
        if (!profile) return

        const result = await Swal.fire({
            title: 'Are you sure?',
            text: "This notice will be permanently deleted!",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Yes, delete it!'
        })

        if (result.isConfirmed) {
            try {
                const noticeService = new NoticeService(profile)
                await noticeService.deleteNotice(id)
                setNotices(notices.filter(n => n.id !== id))
                await Swal.fire('Deleted!', 'Notice has been deleted.', 'success')
            } catch (error) {
                console.error('Error deleting notice:', error)
                await Swal.fire('Error', 'Failed to delete notice', 'error')
            }
        }
    }

    const toggleStatus = async (notice: Notice) => {
        if (!profile) return
        try {
            const noticeService = new NoticeService(profile)
            const updated = await noticeService.updateNotice(notice.id, { is_active: !notice.is_active })
            setNotices(notices.map(n => n.id === notice.id ? updated : n))
        } catch (error) {
            console.error('Error updating status:', error)
            await Swal.fire('Error', 'Failed to update status', 'error')
        }
    }

    const filteredNotices = notices.filter(n => {
        const searchLower = searchTerm.toLowerCase().trim()
        if (!searchLower) return true
        return n.title.toLowerCase().includes(searchLower) || 
               n.content.toLowerCase().includes(searchLower) ||
               (n.celebrant_name?.toLowerCase().includes(searchLower) ?? false)
    })

    // Pagination logic
    const totalPages = Math.ceil(filteredNotices.length / itemsPerPage)
    const paginatedNotices = filteredNotices.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    )

    useEffect(() => {
        setCurrentPage(1)
    }, [searchTerm, itemsPerPage])

    if (profileLoading || loading) return <Loader />

    return (
        <div className="mx-auto w-full max-w-7xl pb-6 pt-2">
            {/* Header */}
            <PageHeader
                title="Notice Management"
                subtitle="Create and manage company-wide announcements"
                icon="fa-solid fa-bullhorn"
                breadcrumbs={[
                    { label: 'Workforce', href: '/hrms' },
                    { label: 'Notices' }
                ]}
                actions={
                    <button
                        onClick={() => navigate('/hr/notices/create')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-primary hover:bg-primary-dark rounded-lg shadow-2xs transition-colors cursor-pointer"
                    >
                        <i className="fas fa-plus text-xs"></i>
                        <span>Add Notice / Birthday</span>
                    </button>
                }
            />

            <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:w-80">
                    <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs"></i>
                    <input
                        type="text"
                        placeholder="Search notices and birthdays..."
                        className="w-full rounded-lg border border-neutral-300 bg-white py-1.5 pl-8 pr-8 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 shadow-2xs"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                        <button
                            onClick={() => setSearchTerm('')}
                            className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-neutral-400 hover:text-neutral-600"
                        >
                            <i className="fas fa-times-circle text-xs"></i>
                        </button>
                    )}
                </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/80 shadow-2xs">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                        <i className="fas fa-list-ul mr-2 text-neutral-600"></i>
                        Recent Notices & Birthdays
                    </h2>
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
                            <option value={50}>50 items</option>
                        </select>
                    </div>
                </div>

                {notices.length === 0 ? (
                    <div className="text-center py-12">
                        <div className="mx-auto w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                            <i className="fas fa-bullhorn text-neutral-400 text-2xl"></i>
                        </div>
                        <h3 className="text-lg font-medium text-neutral-900 mb-2">No notices found</h3>
                        <p className="text-neutral-600 text-sm">Create your first notice or birthday message using the button above.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-neutral-200 text-left">
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700">Notice</th>
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700">Image</th>
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700">Type</th>
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700">Priority</th>
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700">Expiry</th>
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700">Status</th>
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700">Created At</th>
                                    <th className="py-3 px-4 text-sm font-semibold text-neutral-700 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedNotices.map((notice) => (
                                    <tr key={notice.id} className="border-b border-neutral-100 hover:bg-neutral-50 transition-colors">
                                        <td className="py-4 px-4">
                                            <div>
                                                <p className="font-semibold text-neutral-800">
                                                    {notice.notice_type === 'birthday' ? notice.celebrant_name || notice.title : notice.title}
                                                </p>
                                                <p className="text-sm text-neutral-600 line-clamp-1">{notice.content}</p>
                                            </div>
                                        </td>
                                        <td className="py-4 px-4">
                                            {notice.image_url ? (
                                                <div className="w-12 h-12 rounded-lg overflow-hidden border border-neutral-200">
                                                    <img src={notice.image_url} alt="Notice" className="w-full h-full object-cover" />
                                                </div>
                                            ) : (
                                                <div className="w-12 h-12 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-400">
                                                    <i className="fas fa-image"></i>
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-4 px-4">
                                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${notice.notice_type === 'birthday' ? 'bg-info/10 text-info' : 'bg-primary/10 text-primary-700'}`}>
                                                {notice.notice_type === 'birthday' ? 'Birthday' : 'Notice'}
                                            </span>
                                        </td>
                                        <td className="py-4 px-4">
                                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${notice.notice_type === 'birthday' ? 'bg-neutral-100 text-neutral-600' :
                                                notice.priority === 'high' ? 'bg-error/10 text-error' :
                                                    notice.priority === 'medium' ? 'bg-warning/10 text-warning' :
                                                        'bg-success/10 text-success'
                                                }`}>
                                                {notice.notice_type === 'birthday' ? 'N/A' : notice.priority.toUpperCase()}
                                            </span>
                                        </td>
                                        <td className="py-4 px-4 text-sm text-neutral-600">
                                            {notice.expires_at ? format(new Date(notice.expires_at), 'dd MMM yyyy') : 'No expiry'}
                                        </td>
                                        <td className="py-4 px-4">
                                            <button
                                                onClick={() => toggleStatus(notice)}
                                                className={`px-2 py-1 rounded text-xs font-semibold cursor-pointer ${notice.is_active ? 'bg-success text-white' : 'bg-neutral-300 text-neutral-600'
                                                    }`}
                                            >
                                                {notice.is_active ? 'Active' : 'Inactive'}
                                            </button>
                                        </td>
                                        <td className="py-4 px-4 text-sm text-neutral-600">
                                            {format(new Date(notice.created_at), 'dd MMM yyyy')}
                                        </td>
                                        <td className="py-4 px-4 text-right">
                                            <button
                                                onClick={() => handleDelete(notice.id)}
                                                className="text-error hover:text-error/80 cursor-pointer p-2"
                                                title={notice.notice_type === 'birthday' ? 'Delete Birthday' : 'Delete Notice'}
                                            >
                                                <i className="fas fa-trash"></i>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pagination Controls */}
                {totalPages > 0 && (
                    <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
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
                            </div>

                            <div className="flex items-center space-x-2">
                                <span className="text-sm text-neutral-600">
                                    Page {currentPage} of {totalPages}
                                </span>
                            </div>

                            <div className="flex items-center space-x-2">
                                <button
                                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                    disabled={currentPage === totalPages || totalPages === 0}
                                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    Next
                                    <i className="fas fa-angle-right ml-1"></i>
                                </button>
                                <button
                                    onClick={() => setCurrentPage(totalPages)}
                                    disabled={currentPage === totalPages || totalPages === 0}
                                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    Last
                                    <i className="fas fa-angle-double-right ml-1"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
