import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { NoticeService } from '../../../services/noticeService'
import { UploadService } from '../../../services/uploadService'
import Swal from 'sweetalert2'
import type { NoticePriority, NoticeType } from '../../../types/hrms'
import Loader from '../../../components/Loader'
import { useUnsavedChangesPrompt } from '../../../hooks/useUnsavedChangesPrompt'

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
        <div className="mx-auto w-full max-w-4xl p-6">
            {/* Header */}
            <div className="mb-8 flex items-center justify-between">
                <div className="flex items-center">
                    <button 
                        onClick={() => navigate('/hr/notices')}
                        className="mr-4 w-10 h-10 flex items-center justify-center rounded-full hover:bg-neutral-100 transition-colors text-neutral-600 cursor-pointer"
                    >
                        <i className="fas fa-arrow-left"></i>
                    </button>
                    <div>
                        <h1 className="text-3xl font-bold text-neutral-800">
                            {formData.notice_type === 'birthday' ? 'Add New Birthday' : 'Add New Notice'}
                        </h1>
                        <p className="text-neutral-600">Create a new announcement for your organization</p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Form Column */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-background-secondary p-8 rounded-2xl shadow-lg border border-neutral-200">
                        <div className="space-y-6">
                            {/* Post Type Selector */}
                            <div>
                                <label className="block text-sm font-bold text-neutral-700 mb-3 uppercase tracking-wider">Post Type</label>
                                <div className="grid grid-cols-2 gap-3 p-1.5 bg-neutral-100 rounded-xl border border-neutral-200">
                                    <button
                                        type="button"
                                        className={`py-2.5 rounded-lg text-sm font-bold transition-all duration-300 transform ${formData.notice_type === 'notice' ? 'bg-primary text-white shadow-md' : 'text-neutral-600 hover:bg-white/50'}`}
                                        onClick={() => setFormData({ ...formData, notice_type: 'notice' })}
                                    >
                                        <i className="fas fa-bullhorn mr-2"></i>
                                        General Notice
                                    </button>
                                    <button
                                        type="button"
                                        className={`py-2.5 rounded-lg text-sm font-bold transition-all duration-300 transform ${formData.notice_type === 'birthday' ? 'bg-primary text-white shadow-md' : 'text-neutral-600 hover:bg-white/50'}`}
                                        onClick={() => setFormData({ ...formData, notice_type: 'birthday' })}
                                    >
                                        <i className="fas fa-birthday-cake mr-2"></i>
                                        Birthday Notice
                                    </button>
                                </div>
                            </div>

                            {/* Title/Celebrant Name */}
                            <div>
                                <label className="block text-sm font-bold text-neutral-700 mb-2 uppercase tracking-wider">
                                    {formData.notice_type === 'birthday' ? 'Birthday Person Name' : 'Notice Title'}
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
                                    className="w-full px-5 py-3 rounded-xl border border-neutral-300 focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-neutral-800 bg-white"
                                    maxLength={BIRTHDAY_NAME_MAX_LENGTH}
                                />
                            </div>

                            {/* Content/Message */}
                            <div>
                                <label className="block text-sm font-bold text-neutral-700 mb-2 uppercase tracking-wider">
                                    {formData.notice_type === 'birthday' ? 'Birthday Message' : 'Notice Content'}
                                </label>
                                <textarea
                                    value={formData.content}
                                    onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                                    placeholder={formData.notice_type === 'birthday' ? 'Write a warm birthday wish...' : 'Detailed information about the announcement'}
                                    className="w-full px-5 py-3 rounded-xl border border-neutral-300 focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-neutral-800 bg-white min-h-[150px] resize-none"
                                    maxLength={200}
                                />
                                <div className="flex justify-between mt-1 px-1">
                                    <p className="text-xs text-neutral-400">
                                        {formData.notice_type === 'birthday' ? 'Max 200 characters (excl. spaces)' : 'Keep it concise and clear'}
                                    </p>
                                    <p className="text-xs font-medium text-neutral-500">
                                        {formData.content.length}/200
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Priority Link (Only for Notice) */}
                                {formData.notice_type === 'notice' && (
                                    <div>
                                        <label className="block text-sm font-bold text-neutral-700 mb-2 uppercase tracking-wider">Priority Level</label>
                                        <div className="relative">
                                            <select
                                                value={formData.priority}
                                                onChange={(e) => setFormData({ ...formData, priority: e.target.value as NoticePriority })}
                                                className="w-full px-5 py-3 rounded-xl border border-neutral-300 focus:ring-2 focus:ring-primary appearance-none bg-white font-medium text-neutral-800"
                                            >
                                                <option value="low">🟢 Low Priority</option>
                                                <option value="medium">🟡 Medium Priority</option>
                                                <option value="high">🔴 High Priority</option>
                                            </select>
                                            <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-neutral-400">
                                                <i className="fas fa-chevron-down"></i>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Expiry Date */}
                                <div>
                                    <label className="block text-sm font-bold text-neutral-700 mb-2 uppercase tracking-wider">Expiry Date (Optional)</label>
                                    <div className="relative">
                                        <input
                                            type="date"
                                            value={formData.expires_at}
                                            onChange={(e) => setFormData({ ...formData, expires_at: e.target.value })}
                                            className="w-full px-5 py-3 rounded-xl border border-neutral-300 focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-neutral-800 bg-white shadow-inner appearance-none"
                                        />
                                        <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-neutral-400">
                                            <i className="fas fa-calendar-alt"></i>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Visibility Toggle */}
                            <div className="flex items-center p-4 bg-neutral-50 rounded-xl border border-neutral-200">
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input 
                                        type="checkbox" 
                                        className="sr-only peer" 
                                        checked={formData.is_active} 
                                        onChange={(e) => setFormData({...formData, is_active: e.target.checked})}
                                    />
                                    <div className="w-11 h-6 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                    <span className="ml-3 text-sm font-bold text-neutral-800 uppercase tracking-wider">Publish Immediately</span>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sidebar Column: Image Upload */}
                <div className="space-y-6">
                    <div className="bg-background-secondary p-8 rounded-2xl shadow-lg border border-neutral-200 sticky top-6">
                        <label className="block text-sm font-bold text-neutral-700 mb-4 uppercase tracking-wider text-center">Featured Image</label>
                        
                        <div 
                            className={`relative border-2 border-dashed rounded-2xl transition-all duration-300 flex flex-col items-center justify-center min-h-[250px] p-4 group overflow-hidden ${
                                imagePreview ? 'border-primary bg-primary/5' : 'border-neutral-300 hover:border-primary/50 hover:bg-neutral-50'
                            }`}
                        >
                            {imagePreview ? (
                                <div className="w-full h-full relative group">
                                    <img 
                                        src={imagePreview} 
                                        alt="Preview" 
                                        className="w-full h-full object-cover rounded-xl shadow-md"
                                    />
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-xl backdrop-blur-[2px]">
                                        <button 
                                            onClick={() => {
                                                setImagePreview(null)
                                                setImageFile(null)
                                            }}
                                            className="bg-error text-white p-3 rounded-full hover:scale-110 transition-transform shadow-lg"
                                        >
                                            <i className="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center w-full">
                                    <div className="w-16 h-16 bg-neutral-100 rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:bg-primary/10 group-hover:text-primary transition-colors text-neutral-400">
                                        <i className="fas fa-cloud-upload-alt text-2xl"></i>
                                    </div>
                                    <p className="text-sm font-bold text-neutral-700 mb-1">Upload Image</p>
                                    <p className="text-xs text-neutral-500 mb-4">PNG, JPG, JPEG (Max 5MB)</p>
                                    <button 
                                        onClick={() => document.getElementById('image-upload')?.click()}
                                        className="px-4 py-2 bg-white border border-neutral-300 rounded-lg text-xs font-bold text-neutral-700 hover:bg-neutral-50 shadow-sm transition-all"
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
                            <div className="mt-6 p-4 bg-info/10 rounded-xl border border-info/20">
                                <p className="text-xs text-info leading-relaxed">
                                    <i className="fas fa-info-circle mr-1.5"></i>
                                    <strong>Pro Tip:</strong> Birthday notices look stunning with a celebratory photo!
                                </p>
                            </div>
                        )}

                        <div className="mt-8 space-y-3">
                            <button
                                onClick={handleCreate}
                                disabled={loading || uploading}
                                className={`w-full py-4 bg-primary text-white rounded-xl font-bold text-sm tracking-widest uppercase shadow-xl hover:shadow-primary/30 transition-all transform active:scale-[0.98] flex items-center justify-center disabled:opacity-70 disabled:cursor-not-allowed ${loading || uploading ? 'opacity-80' : ''}`}
                            >
                                {loading || uploading ? (
                                    <>
                                        <i className="fas fa-spinner fa-spin mr-3"></i>
                                        {uploading ? 'Uploading Image...' : 'Publishing...'}
                                    </>
                                ) : (
                                    <>
                                        <i className="fas fa-paper-plane mr-3"></i>
                                        {formData.notice_type === 'birthday' ? 'Publish Birthday' : 'Publish Notice'}
                                    </>
                                )}
                            </button>
                            <button
                                onClick={() => navigate('/hr/notices')}
                                disabled={loading || uploading}
                                className="w-full py-3 bg-white text-neutral-600 rounded-xl font-bold text-sm uppercase tracking-widest border border-neutral-200 hover:bg-neutral-50 transition-all text-center"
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
