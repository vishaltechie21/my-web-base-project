import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { NoticeService } from '@hrms/notices/api/noticeService'
import { UploadService } from '@shared/api/uploadService'
import Swal from 'sweetalert2'
import type { NoticePriority, NoticeType } from '@hrms/types'
import Loader from '@shared/components/Loader'
import { PageHeader } from '@shared/components/ui/PageHeader'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'

const ALPHABET_REGEX = /[A-Za-z]/
const BIRTHDAY_NAME_MAX_LENGTH = 30
const BIRTHDAY_MESSAGE_MAX_LENGTH_WITHOUT_SPACES = 200

export default function CreateNotice() {
    const navigate = useNavigate()
    const { data: profile, loading: profileLoading } = useProfile()
    const [loading, setLoading] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [imagePreview, setImagePreview] = useState<string | null>(null)
    const [imageFile, setImageFile] = useState<File | null>(null)

    const [formData, setFormData] = useState({
        notice_type: 'notice' as NoticeType,
        title: '',
        content: '',
        priority: 'medium' as NoticePriority,
        celebrant_name: '',
        expires_at: '',
        is_active: true
    })

    // Navigation guard for unsaved changes
    const hasUnsavedChanges = formData.title !== '' || formData.content !== '' || imageFile !== null
    useUnsavedChangesPrompt({
        active: hasUnsavedChanges,
        source: 'create_notice',
        soft: true,
        message: 'You have unsaved changes. Are you sure you want to leave?'
    })

    const organizationId = profile?.organization_id || profile?.id

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                Swal.fire('Error', 'Image size should be less than 5MB', 'error')
                return
            }
            setImageFile(file)
            const reader = new FileReader()
            reader.onloadend = () => {
                setImagePreview(reader.result as string)
            }
            reader.readAsDataURL(file)
        }
    }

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

        setLoading(true)
        try {
            let imageUrl = null
            if (imageFile) {
                setUploading(true)
                imageUrl = await UploadService.uploadFile(imageFile, 'notices')
                setUploading(false)
            }

            const noticeService = new NoticeService(profile)
            await noticeService.createNotice(organizationId, {
                title: trimmedTitle,
                content: trimmedContent,
                priority: formData.priority,
                notice_type: formData.notice_type,
                celebrant_name: formData.notice_type === 'birthday' ? trimmedCelebrantName : null,
                image_url: imageUrl,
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

            // Navigate back with a flag to refresh or just navigate to manage page
            navigate('/hr/notices')
        } catch (error) {
            console.error('Error creating notice:', error)
            await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to create notice', 'error')
        } finally {
            setLoading(false)
            setUploading(false)
        }
    }

    if (profileLoading) return <Loader />

    return (
        <div className="mx-auto w-full max-w-4xl pb-6 pt-2">
            {/* Header */}
            <PageHeader
                title={formData.notice_type === 'birthday' ? 'Add New Birthday' : 'Add New Notice'}
                subtitle="Create a new announcement for your organization"
                icon={formData.notice_type === 'birthday' ? 'fa-solid fa-cake-candles' : 'fa-solid fa-bullhorn'}
                breadcrumbs={[
                    { label: 'Workforce', href: '/hrms' },
                    { label: 'Notices', href: '/hr/notices' },
                    { label: 'Create' }
                ]}
                actions={
                    <button
                        onClick={() => navigate('/hr/notices')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 bg-white hover:bg-neutral-50 border border-neutral-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
                    >
                        <i className="fas fa-arrow-left text-xs"></i>
                        <span>Back to Notices</span>
                    </button>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
                {/* Form Column */}
                <div className="lg:col-span-2 space-y-4">
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
                        {/* Post Type Selector */}
                        <div>
                            <label className="block text-xs font-semibold text-neutral-700 mb-1.5 uppercase tracking-wider">Post Type</label>
                            <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-100 rounded-lg border border-neutral-200">
                                <button
                                    type="button"
                                    className={`py-1.5 rounded-md text-xs font-semibold transition-all duration-200 cursor-pointer ${formData.notice_type === 'notice' ? 'bg-primary text-white shadow-xs' : 'text-neutral-600 hover:bg-white/60'}`}
                                    onClick={() => setFormData({ ...formData, notice_type: 'notice' })}
                                >
                                    <i className="fas fa-bullhorn mr-1.5"></i>
                                    General Notice
                                </button>
                                <button
                                    type="button"
                                    className={`py-1.5 rounded-md text-xs font-semibold transition-all duration-200 cursor-pointer ${formData.notice_type === 'birthday' ? 'bg-primary text-white shadow-xs' : 'text-neutral-600 hover:bg-white/60'}`}
                                    onClick={() => setFormData({ ...formData, notice_type: 'birthday' })}
                                >
                                    <i className="fas fa-birthday-cake mr-1.5"></i>
                                    Birthday Notice
                                </button>
                            </div>
                        </div>

                        {/* Title/Celebrant Name */}
                        <div>
                            <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                {formData.notice_type === 'birthday' ? 'Birthday Person Name' : 'Notice Title'}
                                <span className="text-error font-bold ml-0.5">*</span>
                            </label>
                            <input
                                type="text"
                                value={formData.title}
                                onChange={(e) => setFormData({ 
                                    ...formData, 
                                    title: e.target.value,
                                    celebrant_name: formData.notice_type === 'birthday' ? e.target.value : ''
                                })}
                                placeholder={formData.notice_type === 'birthday' ? 'Who is celebrating?' : 'Enter a clear title'}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 focus:ring-1 focus:ring-primary/30 focus:border-primary text-xs text-neutral-800 bg-white shadow-2xs transition-all"
                                maxLength={BIRTHDAY_NAME_MAX_LENGTH}
                            />
                        </div>

                        {/* Content/Message */}
                        <div>
                            <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                {formData.notice_type === 'birthday' ? 'Birthday Message' : 'Notice Content'}
                                <span className="text-error font-bold ml-0.5">*</span>
                            </label>
                            <textarea
                                value={formData.content}
                                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                                placeholder={formData.notice_type === 'birthday' ? 'Write a warm birthday wish...' : 'Detailed information about the announcement'}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 focus:ring-1 focus:ring-primary/30 focus:border-primary text-xs text-neutral-800 bg-white min-h-[100px] resize-none shadow-2xs transition-all"
                                maxLength={200}
                                rows={3}
                            />
                            <div className="flex justify-between mt-1 px-0.5">
                                <p className="text-[11px] text-neutral-400">
                                    {formData.notice_type === 'birthday' ? 'Max 200 characters (excl. spaces)' : 'Keep it concise and clear'}
                                </p>
                                <p className="text-[11px] font-medium text-neutral-500">
                                    {formData.content.length}/200
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* Priority Link (Only for Notice) */}
                            {formData.notice_type === 'notice' && (
                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1">Priority Level</label>
                                    <select
                                        value={formData.priority}
                                        onChange={(e) => setFormData({ ...formData, priority: e.target.value as NoticePriority })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 focus:ring-1 focus:ring-primary/30 focus:border-primary text-xs bg-white text-neutral-800 shadow-2xs cursor-pointer"
                                    >
                                        <option value="low">Low Priority</option>
                                        <option value="medium">Medium Priority</option>
                                        <option value="high">High Priority</option>
                                    </select>
                                </div>
                            )}

                            {/* Expiry Date */}
                            <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">Expiry Date (Optional)</label>
                                <input
                                    type="date"
                                    value={formData.expires_at}
                                    onChange={(e) => setFormData({ ...formData, expires_at: e.target.value })}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 focus:ring-1 focus:ring-primary/30 focus:border-primary text-xs text-neutral-800 bg-white shadow-2xs"
                                />
                            </div>
                        </div>

                        {/* Visibility Toggle */}
                        <div className="flex items-center p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                    type="checkbox" 
                                    className="sr-only peer" 
                                    checked={formData.is_active} 
                                    onChange={(e) => setFormData({...formData, is_active: e.target.checked})}
                                />
                                <div className="w-9 h-5 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                <span className="ml-2.5 text-xs font-semibold text-neutral-700">Publish Immediately</span>
                            </label>
                        </div>
                    </div>
                </div>

                {/* Sidebar Column: Image Upload */}
                <div className="space-y-4">
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/80 shadow-2xs">
                        <label className="block text-xs font-semibold text-neutral-700 mb-2 uppercase tracking-wider text-center">Featured Image</label>
                        
                        <div 
                            className={`relative border-2 border-dashed rounded-xl transition-all duration-200 flex flex-col items-center justify-center min-h-[180px] p-3 group overflow-hidden ${
                                imagePreview ? 'border-primary bg-primary/5' : 'border-neutral-300 hover:border-primary/50 hover:bg-neutral-50'
                            }`}
                        >
                            {imagePreview ? (
                                <div className="w-full h-full relative group">
                                    <img 
                                        src={imagePreview} 
                                        alt="Preview" 
                                        className="w-full h-36 object-cover rounded-lg shadow-2xs"
                                    />
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-lg backdrop-blur-[2px]">
                                        <button 
                                            onClick={() => {
                                                setImagePreview(null)
                                                setImageFile(null)
                                            }}
                                            className="bg-error text-white p-2 rounded-full hover:scale-105 transition-transform shadow-md cursor-pointer"
                                        >
                                            <i className="fas fa-trash text-xs"></i>
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center w-full">
                                    <div className="w-10 h-10 bg-neutral-100 rounded-lg flex items-center justify-center mx-auto mb-2 text-neutral-400">
                                        <i className="fas fa-cloud-upload-alt text-base"></i>
                                    </div>
                                    <p className="text-xs font-semibold text-neutral-700 mb-0.5">Upload Image</p>
                                    <p className="text-[11px] text-neutral-400 mb-2.5">PNG, JPG, JPEG (Max 5MB)</p>
                                    <button 
                                        type="button"
                                        onClick={() => document.getElementById('image-upload')?.click()}
                                        className="px-3 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs font-medium text-neutral-700 hover:bg-neutral-50 shadow-2xs transition-colors cursor-pointer"
                                    >
                                        Choose File
                                    </button>
                                </div>
                            )}
                            <input 
                                id="image-upload"
                                type="file" 
                                className="hidden" 
                                accept="image/*"
                                onChange={handleImageChange}
                            />
                        </div>

                        {formData.notice_type === 'birthday' && (
                            <div className="mt-3 p-2.5 bg-info/10 rounded-lg border border-info/20">
                                <p className="text-xs text-info leading-relaxed">
                                    <i className="fas fa-info-circle mr-1"></i>
                                    <strong>Pro Tip:</strong> Birthday notices look great with a photo!
                                </p>
                            </div>
                        )}

                        <div className="mt-4 flex flex-col gap-2">
                            <button
                                onClick={handleCreate}
                                disabled={loading || uploading}
                                className="w-full py-2 bg-primary text-white rounded-lg font-semibold text-xs transition-colors hover:bg-primary-dark shadow-2xs flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                            >
                                {loading || uploading ? (
                                    <>
                                        <i className="fas fa-spinner fa-spin mr-1.5"></i>
                                        {uploading ? 'Uploading...' : 'Publishing...'}
                                    </>
                                ) : (
                                    <>
                                        <i className="fas fa-paper-plane mr-1.5"></i>
                                        {formData.notice_type === 'birthday' ? 'Publish Birthday' : 'Publish Notice'}
                                    </>
                                )}
                            </button>
                            <button
                                onClick={() => navigate('/hr/notices')}
                                disabled={loading || uploading}
                                className="w-full py-1.5 bg-white text-neutral-600 rounded-lg font-medium text-xs border border-neutral-300 hover:bg-neutral-50 transition-colors text-center cursor-pointer shadow-2xs"
                            >
                                Discard
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
