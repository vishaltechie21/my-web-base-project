import { useParams, useNavigate } from 'react-router-dom'
import { useState, useEffect } from 'react'
import axios from 'axios'
import { API_BASE_URL } from '../../api'
import { createWhatsAppTimelineEvent } from '../../utils/timelineUtils';
import { whatsappService } from '../../services/whatsappService';
import type { WhatsAppTemplate } from '../../services/whatsappService';

export default function LeadWhatsapp() {
    const { phoneNumber } = useParams<{ phoneNumber: string }>()
    const navigate = useNavigate()
    const [activeTab, setActiveTab] = useState<'template' | 'session'>('template')
    const [selectedTemplate, setSelectedTemplate] = useState('')
    const [templateType, setTemplateType] = useState('all')
    const [editableTemplate, setEditableTemplate] = useState('')
    const [sessionMessage, setSessionMessage] = useState('')
    const [loading, setLoading] = useState(false)

    const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
    const [fetchingTemplates, setFetchingTemplates] = useState(true);

    useEffect(() => {
        const fetchTemplates = async () => {
            try {
                const response = await whatsappService.getTemplates();
                if (response.success) {
                    setTemplates(response.data.data || []);
                }
            } catch (error) {
                console.error('Error fetching templates:', error);
            } finally {
                setFetchingTemplates(false);
            }
        };
        fetchTemplates();
    }, []);

    // Sample chat history
    const chatHistory = [
        {
            id: '1',
            sender: 'lead',
            message: 'Hi, I\'m interested in your services',
            timestamp: '2024-01-15 10:30 AM',
            type: 'text'
        },
        {
            id: '2',
            sender: 'agent',
            message: 'Hello! Thank you for your interest. What specific service are you looking for?',
            timestamp: '2024-01-15 10:32 AM',
            type: 'text'
        },
        {
            id: '3',
            sender: 'lead',
            message: 'I need help with digital marketing for my business'

        },
        {
            id: '4',
            sender: 'agent',
            message: 'Great! We offer comprehensive digital marketing solutions. Let me send you our brochure.',
            timestamp: '2024-01-15 10:37 AM',
            type: 'text'
        },
        {
            id: '5',
            sender: 'agent',
            message: '📄 Digital Marketing Brochure.pdf',
            timestamp: '2024-01-15 10:38 AM',
            type: 'file'
        },
        {
            id: '6',
            sender: 'lead',
            message: 'This looks perfect! When can we schedule a call?',
            timestamp: '2024-01-15 10:45 AM',
            type: 'text'
        },
        {
            id: '7',
            sender: 'agent',
            message: 'I can schedule a call for tomorrow at 2 PM. Does that work for you?',
            timestamp: '2024-01-15 10:47 AM',
            type: 'text'
        }
    ]

    const filteredTemplates = templates.filter(template =>
        templateType === 'all' || template.category.toLowerCase() === templateType.toLowerCase()
    )

    const handleTemplateClick = (templateId: string) => {
        setSelectedTemplate(templateId)
        const template = templates.find(t => t.id === templateId)
        if (template) {
            const body = template.components.find(c => c.type === 'BODY')?.text || '';
            setEditableTemplate(body)
        }
    }

    const handleSendTemplate = async () => {
        if (editableTemplate.trim()) {
            setLoading(true)
            try {
                const response = await axios.post(`${API_BASE_URL}/api/whatsapp/send`, {
                    phoneNumber: phoneNumber,
                    message: editableTemplate
                })

                if (response.data.success) {
                    // Create timeline event for WhatsApp message
                    await createWhatsAppTimelineEvent(
                        'lead-123', // TODO: Get actual lead ID from context
                        phoneNumber || '',
                        'message_sent',
                        editableTemplate
                    );

                    alert('Message sent successfully!')
                    setEditableTemplate('') // Clear the template
                    setSelectedTemplate('') // Reset selection
                } else {
                    alert(`Failed to send message: ${response.data.error}`)
                }
            } catch (error) {
                console.error('Error sending message:', error)
                if (axios.isAxiosError(error) && error.response) {
                    alert(`Failed to send message: ${error.response.data?.error || error.response.statusText}`)
                } else if (axios.isAxiosError(error) && error.request) {
                    alert('Failed to send message. Please make sure the backend server is running on port 3002.')
                } else {
                    const errorMessage = error instanceof Error ? error.message : 'Failed to send message'
                    alert(`Failed to send message: ${errorMessage}`)
                }
            } finally {
                setLoading(false)
            }
        }
    }

    const handleSendSessionMessage = async () => {
        if (sessionMessage.trim()) {
            setLoading(true)
            try {
                const response = await axios.post(`${API_BASE_URL}/api/whatsapp/send`, {
                    phoneNumber: phoneNumber,
                    message: sessionMessage
                })

                if (response.data.success) {
                    // Create timeline event for WhatsApp message
                    await createWhatsAppTimelineEvent(
                        'lead-123', // TODO: Get actual lead ID from context
                        phoneNumber || '',
                        'message_sent',
                        sessionMessage
                    );

                    alert('Message sent successfully!')
                    setSessionMessage('') // Clear the input
                } else {
                    alert(`Failed to send message: ${response.data.error}`)
                }
            } catch (error) {
                console.error('Error sending message:', error)
                if (axios.isAxiosError(error) && error.response) {
                    alert(`Failed to send message: ${error.response.data?.error || error.response.statusText}`)
                } else if (axios.isAxiosError(error) && error.request) {
                    alert('Failed to send message. Please make sure the backend server is running on port 3002.')
                } else {
                    const errorMessage = error instanceof Error ? error.message : 'Failed to send message'
                    alert(`Failed to send message: ${errorMessage}`)
                }
            } finally {
                setLoading(false)
            }
        }
    }

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSendSessionMessage()
        }
    }

    return (
        <div className="mx-auto w-full max-w-7xl">
            {/* Header */}
            <div className="mb-8">
                <div className="flex items-center mb-6">
                    <button
                        onClick={() => navigate(-1)}
                        className="mr-4 p-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
                    >
                        <i className="fas fa-arrow-left text-xl"></i>
                    </button>
                    <div className="w-12 h-12 bg-success rounded-xl flex items-center justify-center mr-4 shadow-lg">
                        <i className="fab fa-whatsapp text-white text-xl"></i>
                    </div>
                    <div>
                        <h1 className="text-4xl font-bold text-neutral-800 mb-2">WhatsApp Messaging</h1>
                        <p className="text-neutral-600 text-lg">
                            {phoneNumber ? `Send messages to ${decodeURIComponent(phoneNumber)}` : 'WhatsApp messaging'}
                        </p>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex space-x-1 bg-neutral-100 p-1 rounded-lg w-fit">
                    <button
                        onClick={() => setActiveTab('template')}
                        className={`px-6 py-2 rounded-md font-medium transition-colors duration-200 cursor-pointer ${activeTab === 'template'
                            ? 'bg-white text-success shadow-sm'
                            : 'text-neutral-600 hover:text-neutral-900'
                            }`}
                    >
                        <i className="fas fa-file-alt mr-2"></i>
                        Template Messaging
                    </button>
                    <button
                        onClick={() => setActiveTab('session')}
                        className={`px-6 py-2 rounded-md font-medium transition-colors duration-200 cursor-pointer ${activeTab === 'session'
                            ? 'bg-white text-success shadow-sm'
                            : 'text-neutral-600 hover:text-neutral-900'
                            }`}
                    >
                        <i className="fas fa-comments mr-2"></i>
                        Session Messaging
                    </button>
                </div>
            </div>

            {/* Content */}
            {activeTab === 'template' ? (
                <div className="space-y-6">
                    {/* Template Messaging */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-file-alt mr-3 text-success"></i>
                            Template Messaging
                        </h2>

                        {/* Send To */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-neutral-600 mb-2">Send To</label>
                            <div className="flex items-center p-3 bg-neutral-50 rounded-lg">
                                <i className="fab fa-whatsapp text-success mr-3"></i>
                                <span className="text-neutral-900 font-medium">
                                    {phoneNumber ? decodeURIComponent(phoneNumber) : 'No phone number'}
                                </span>
                            </div>
                        </div>

                        {/* Template Type Filter */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-neutral-600 mb-2">Template Type</label>
                            <select
                                value={templateType}
                                onChange={(e) => setTemplateType(e.target.value)}
                                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-success focus:border-success transition-colors duration-200"
                            >
                                <option value="all">All Templates</option>
                                <option value="greeting">Greeting</option>
                                <option value="followup">Follow Up</option>
                                <option value="reminder">Reminder</option>
                                <option value="gratitude">Thank You</option>
                                <option value="marketing">Marketing</option>
                            </select>
                        </div>

                        {/* Select Templates */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-neutral-600 mb-2">Select Template</label>
                            {fetchingTemplates ? (
                                <div className="flex justify-center p-8">
                                    <div className="w-8 h-8 border-2 border-success border-t-transparent rounded-full animate-spin"></div>
                                </div>
                            ) : filteredTemplates.length === 0 ? (
                                <div className="p-8 text-center border-2 border-dashed border-neutral-200 rounded-lg text-neutral-500">
                                    No templates found
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-64 overflow-y-auto pr-2">
                                    {filteredTemplates.map((template) => {
                                        const body = template.components.find(c => c.type === 'BODY')?.text || '';
                                        return (
                                            <div
                                                key={template.id}
                                                onClick={() => handleTemplateClick(template.id)}
                                                className={`p-4 border-2 rounded-lg cursor-pointer transition-colors duration-200 h-fit ${selectedTemplate === template.id
                                                        ? 'border-success bg-success-light'
                                                        : 'border-neutral-200 hover:border-neutral-300'
                                                    }`}
                                            >
                                                <div className="flex items-start justify-between mb-2">
                                                    <h3 className="font-semibold text-neutral-900 truncate" title={template.name}>
                                                        {template.name.replace(/_/g, ' ')}
                                                    </h3>
                                                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase shrink-0 ml-2 ${template.status === 'APPROVED' ? 'bg-success-light text-success-dark' : 'bg-neutral-100 text-neutral-500'
                                                        }`}>
                                                        {template.status}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-neutral-600 line-clamp-2">{body}</p>
                                                <div className="mt-2 text-[10px] text-neutral-400 font-medium">
                                                    CATEGORY: {template.category}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Editable Template */}
                        {selectedTemplate && (
                            <div className="mb-6">
                                <label className="block text-sm font-medium text-neutral-600 mb-2">Edit Template Message</label>
                                <div className="border border-neutral-300 rounded-lg p-4 bg-neutral-50">
                                    <textarea
                                        value={editableTemplate}
                                        onChange={(e) => setEditableTemplate(e.target.value)}
                                        className="w-full h-32 p-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-success focus:border-success resize-none"
                                        placeholder="Edit your message here..."
                                    />
                                    <div className="flex items-center justify-between mt-2">
                                        <span className="text-xs text-neutral-500">
                                            {editableTemplate.length} characters
                                        </span>
                                        <button
                                            onClick={() => {
                                                const template = templates.find(t => t.id === selectedTemplate)
                                                if (template) {
                                                    const body = template.components.find(c => c.type === 'BODY')?.text || '';
                                                    setEditableTemplate(body)
                                                }
                                            }}
                                            className="text-xs text-success hover:text-success-dark font-medium"
                                        >
                                            Reset to original
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Send Button */}
                        <button
                            onClick={handleSendTemplate}
                            disabled={!editableTemplate.trim() || !phoneNumber || loading}
                            className="w-full bg-success text-white px-6 py-3 rounded-lg hover:bg-success-dark disabled:bg-neutral-400 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center text-lg font-semibold"
                        >
                            {loading ? (
                                <>
                                    <i className="fas fa-spinner fa-spin mr-3 text-xl"></i>
                                    Sending...
                                </>
                            ) : (
                                <>
                                    <i className="fab fa-whatsapp mr-3 text-xl"></i>
                                    Send Message
                                </>
                            )}
                        </button>
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Session Messaging */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-comments mr-3 text-success"></i>
                            Session Messaging
                        </h2>

                        {/* Send To */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-neutral-600 mb-2">Send To</label>
                            <div className="flex items-center p-3 bg-neutral-50 rounded-lg">
                                <i className="fab fa-whatsapp text-success mr-3"></i>
                                <span className="text-neutral-900 font-medium">
                                    {phoneNumber ? decodeURIComponent(phoneNumber) : 'No phone number'}
                                </span>
                            </div>
                        </div>

                        {/* Chat History */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-neutral-600 mb-2">Chat History</label>
                            <div className="bg-neutral-50 rounded-lg p-4 max-h-96 overflow-y-auto">
                                <div className="space-y-4">
                                    {chatHistory.map((message) => (
                                        <div
                                            key={message.id}
                                            className={`flex ${message.sender === 'agent' ? 'justify-end' : 'justify-start'}`}
                                        >
                                            <div
                                                className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${message.sender === 'agent'
                                                    ? 'bg-success text-white'
                                                    : 'bg-white text-neutral-900 border border-neutral-200'
                                                    }`}
                                            >
                                                <p className="text-sm">{message.message}</p>
                                                <p className={`text-xs mt-1 ${message.sender === 'agent' ? 'text-success-light' : 'text-neutral-500'
                                                    }`}>
                                                    {message.timestamp}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Message Input */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-neutral-600 mb-2">Type Your Message</label>
                            <div className="mb-4">
                                <textarea
                                    value={sessionMessage}
                                    onChange={(e) => setSessionMessage(e.target.value)}
                                    onKeyPress={handleKeyPress}
                                    disabled={loading}
                                    className="w-full p-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-success focus:border-success resize-none disabled:bg-neutral-100 disabled:cursor-not-allowed"
                                    placeholder="Type your message here... (Press Enter to send, Shift+Enter for new line)"
                                    rows={3}
                                />
                                <div className="flex items-center justify-between mt-2">
                                    <span className="text-xs text-neutral-500">
                                        {sessionMessage.length} characters
                                    </span>
                                    <span className="text-xs text-neutral-400">
                                        Press Enter to send
                                    </span>
                                </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex space-x-3">
                                <button
                                    onClick={handleSendSessionMessage}
                                    disabled={!sessionMessage.trim() || !phoneNumber || loading}
                                    className="px-6 py-3 bg-success text-white rounded-lg hover:bg-success-dark disabled:bg-neutral-400 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center font-semibold"
                                >
                                    {loading ? (
                                        <>
                                            <i className="fas fa-spinner fa-spin mr-2"></i>
                                            Sending...
                                        </>
                                    ) : (
                                        <>
                                            <i className="fab fa-whatsapp mr-2"></i>
                                            Send
                                        </>
                                    )}
                                </button>
                                <button className="px-6 py-3 border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors duration-200 flex items-center justify-center">
                                    <i className="fas fa-download mr-2"></i>
                                    Export Chat
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}