import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { NoticeService } from '../../services/noticeService'
import Swal from 'sweetalert2'
import type { Notice, NoticePriority, NoticeType } from '../../types/hrms'
import Loader from '../../components/Loader'
import { format } from 'date-fns'

const ALPHABET_REGEX = /[A-Za-z]/
const BIRTHDAY_NAME_MAX_LENGTH = 30
const BIRTHDAY_MESSAGE_MAX_LENGTH_WITHOUT_SPACES = 200

export default function ManageNotices() {
    const { data: profile, loading: profileLoading } = useProfile()
    const [loading, setLoading] = useState(false)
    const [notices, setNotices] = useState<Notice[]>([])
    const [searchTerm, setSearchTerm] = useState('')

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1)
    const [itemsPerPage, setItemsPerPage] = useState(10)
    const [showAddModal, setShowAddModal] = useState(false)
    const [formData, setFormData] = useState({
        notice_type: 'notice' as NoticeType,
        title: '',
        content: '',
        priority: 'medium' as NoticePriority,
        celebrant_name: '',
        expires_at: '',
        is_active: true
    })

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

    const handleCreate = async () => {
        if (!profile || !organizationId) return
        const trimmedTitle = formData.title.trim()
        const trimmedContent = formData.content.trim()
        const trimmedCelebrantName = formData.celebrant_name.trim()

        if (!trimmedTitle || !trimmedContent) {
            await Swal.fire('Error', formData.notice_type === 'birthday' ? 'Name and custom message are required' : 'Title and content are required', 'error')
            return
        }

        if (formData.notice_type === 'birthday') {
            if (!ALPHABET_REGEX.test(trimmedCelebrantName)) {
                await Swal.fire('Error', 'Birthday name must include at least one alphabet', 'error')
                return
            }

            if (trimmedCelebrantName.length > BIRTHDAY_NAME_MAX_LENGTH) {
                await Swal.fire('Error', `Birthday name must be at most ${BIRTHDAY_NAME_MAX_LENGTH} characters`, 'error')
                return
            }

            if (!ALPHABET_REGEX.test(trimmedContent)) {
                await Swal.fire('Error', 'Custom message must include at least one alphabet', 'error')
                return
            }

            const messageLengthWithoutSpaces = trimmedContent.replace(/\s+/g, '').length
            if (messageLengthWithoutSpaces > BIRTHDAY_MESSAGE_MAX_LENGTH_WITHOUT_SPACES) {
                await Swal.fire('Error', `Custom message must be at most ${BIRTHDAY_MESSAGE_MAX_LENGTH_WITHOUT_SPACES} characters excluding spaces`, 'error')
                return
            }
        }

        if (formData.notice_type === 'notice' && !ALPHABET_REGEX.test(trimmedTitle)) {
            await Swal.fire('Error', 'Title must include at least one alphabet', 'error')
            return
        }

        try {
            const noticeService = new NoticeService(profile)
            await noticeService.createNotice(organizationId, {
                title: trimmedTitle,
                content: trimmedContent,
                priority: formData.priority,
                notice_type: formData.notice_type,
                celebrant_name: formData.notice_type === 'birthday' ? trimmedCelebrantName : null,
                expires_at: formData.expires_at || null,
                is_active: formData.is_active
            })

            await Swal.fire({
                title: 'Success!',
                text: formData.notice_type === 'birthday' ? 'Birthday created successfully' : 'Notice created successfully',
                icon: 'success',
                timer: 1500,
                showConfirmButton: false
            })

            setShowAddModal(false)
            setFormData({
                notice_type: 'notice',
                title: '',
                content: '',
                priority: 'medium',
                celebrant_name: '',
                expires_at: '',
                is_active: true
            })

            // Reload notices
            const data = await noticeService.getAllNotices(organizationId)
            setNotices(data)
        } catch (error) {
            console.error('Error creating notice:', error)
            await Swal.fire('Error', 'Failed to create notice', 'error')
        }
    }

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
        <div className="mx-auto w-full max-w-7xl p-6">
            {/* Header */}
            <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center">
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                        <i className="fas fa-bullhorn text-white text-xl"></i>
                    </div>
                    <div>
                        <h1 className="text-4xl font-bold text-neutral-800 mb-2">Notice Management</h1>
                        <p className="text-neutral-600 text-lg">Create and manage company-wide announcements</p>
                    </div>
                </div>

                <div className="flex items-center gap-4 w-full md:w-auto">
                    <div className="relative flex-1 md:w-64 lg:w-80">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <i className="fas fa-search text-neutral-400"></i>
                        </div>
                        <input
                            type="text"
                            placeholder="Search notices and birthdays..."
                            className="w-full pl-10 pr-10 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm('')}
                                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                            >
                                <i className="fas fa-times-circle"></i>
                            </button>
                        )}
                    </div>
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark transition-all shadow-md font-bold whitespace-nowrap cursor-pointer flex items-center"
                    >
                        <i className="fas fa-plus mr-2"></i>
                        Add Notice/Birthday
                    </button>
                </div>
            </div>

            {/* Notices List */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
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
                                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${notice.notice_type === 'birthday' ? 'bg-info/10 text-info' : 'bg-primary/10 text-primary'}`}>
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

            {/* Add Notice Modal */}
            {showAddModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-neutral-50">
                            <h2 className="text-xl font-bold text-neutral-800">
                                {formData.notice_type === 'birthday' ? 'Add New Birthday' : 'Add New Notice'}
                            </h2>
                            <button onClick={() => setShowAddModal(false)} className="text-neutral-400 hover:text-neutral-600 cursor-pointer">
                                <i className="fas fa-times text-lg"></i>
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-semibold text-neutral-700 mb-2">Post Type</label>
                                <div className="inline-flex rounded-xl border border-neutral-300 p-1 bg-neutral-50 w-full">
                                    <button
                                        type="button"
                                        className={`flex-1 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${formData.notice_type === 'notice' ? 'bg-primary text-white' : 'text-neutral-700 hover:bg-neutral-100'}`}
                                        onClick={() =>
                                            setFormData({
                                                ...formData,
                                                notice_type: 'notice',
                                                celebrant_name: '',
                                                priority: formData.priority || 'medium'
                                            })
                                        }
                                    >
                                        Notice
                                    </button>
                                    <button
                                        type="button"
                                        className={`flex-1 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${formData.notice_type === 'birthday' ? 'bg-primary text-white' : 'text-neutral-700 hover:bg-neutral-100'}`}
                                        onClick={() =>
                                            setFormData({
                                                ...formData,
                                                notice_type: 'birthday',
                                                priority: 'medium'
                                            })
                                        }
                                    >
                                        Birthday
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                                    {formData.notice_type === 'birthday' ? 'Birthday Name' : 'Title'}
                                </label>
                                <input
                                    type="text"
                                    value={formData.title}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            title: e.target.value,
                                            celebrant_name: formData.notice_type === 'birthday' ? e.target.value : formData.celebrant_name
                                        })
                                    }
                                    className="w-full px-4 py-2 border border-neutral-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                                    placeholder={formData.notice_type === 'birthday' ? 'Enter birthday name' : 'Enter notice title'}
                                    maxLength={formData.notice_type === 'birthday' ? BIRTHDAY_NAME_MAX_LENGTH : 100}
                                />
                                {formData.notice_type === 'birthday' && (
                                    <p className="text-xs text-neutral-500 mt-1">
                                        Use at least one alphabet, maximum {BIRTHDAY_NAME_MAX_LENGTH} characters.
                                    </p>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                                    {formData.notice_type === 'birthday' ? 'Custom Message' : 'Content'}
                                </label>
                                <textarea
                                    value={formData.content}
                                    onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                                    className="w-full px-4 py-2 border border-neutral-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all min-h-[120px]"
                                    placeholder={formData.notice_type === 'birthday' ? 'Enter custom birthday message...' : 'Enter notice details...'}
                                    maxLength={200}
                                />
                                {formData.notice_type === 'birthday' && (
                                    <p className="text-xs text-neutral-500 mt-1">
                                        Use at least one alphabet, maximum {BIRTHDAY_MESSAGE_MAX_LENGTH_WITHOUT_SPACES} characters excluding spaces.
                                    </p>
                                )}
                            </div>
                            <div className={`grid ${formData.notice_type === 'birthday' ? 'grid-cols-1' : 'grid-cols-2'} gap-4`}>
                                {formData.notice_type === 'notice' && (
                                    <div>
                                        <label className="block text-sm font-semibold text-neutral-700 mb-1">Priority</label>
                                        <select
                                            value={formData.priority}
                                            onChange={(e) => setFormData({ ...formData, priority: e.target.value as NoticePriority })}
                                            className="w-full px-4 py-2 border border-neutral-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary appearance-none bg-no-repeat bg-[right_1rem_center]"
                                        >
                                            <option value="low">Low</option>
                                            <option value="medium">Medium</option>
                                            <option value="high">High</option>
                                        </select>
                                    </div>
                                )}
                                <div>
                                    <label className="block text-sm font-semibold text-neutral-700 mb-1">Expiry Date (Optional)</label>
                                    <input
                                        type="date"
                                        value={formData.expires_at}
                                        onChange={(e) => setFormData({ ...formData, expires_at: e.target.value })}
                                        className="w-full px-4 py-2 border border-neutral-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                                    />
                                </div>
                            </div>
                            <div className="flex items-center">
                                <input
                                    type="checkbox"
                                    id="is_active"
                                    checked={formData.is_active}
                                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                                    className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                                />
                                <label htmlFor="is_active" className="ml-2 text-sm text-neutral-700 font-medium">Post visibility immediate</label>
                            </div>
                        </div>
                        <div className="p-6 bg-neutral-50 border-t border-neutral-100 flex justify-end gap-3">
                            <button
                                onClick={() => setShowAddModal(false)}
                                className="px-6 py-2 border border-neutral-300 rounded-xl text-neutral-700 font-medium hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleCreate}
                                className="px-6 py-2 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 shadow-lg shadow-primary/20 transition-all cursor-pointer"
                            >
                                {formData.notice_type === 'birthday' ? 'Publish Birthday' : 'Publish Notice'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
