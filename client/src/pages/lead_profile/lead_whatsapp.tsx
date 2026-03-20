import { useParams, useNavigate } from 'react-router-dom'
import { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import { API_BASE_URL } from '../../api'
import { createWhatsAppTimelineEvent } from '../../utils/timelineUtils';
import { whatsappService } from '../../services/whatsappService';
import { timelineService } from '../../services/timelineService';
import { supabase } from '../../../../supabase/lib/supabase';
import { metaSocket } from '../../lib/socket';
import type { WhatsAppTemplate } from '../../services/whatsappService';

interface Message {
    id: string;
    sender: 'lead' | 'agent';
    message: string;
    timestamp: string;
    type: string;
}

interface TimelineMetadata {
    platform?: string;
    message_content?: string;
    [key: string]: unknown;
}

interface SocketMessageData {
    phone_number: string;
    message: string;
    timestamp: string;
    timeline_event?: { id: string };
    [key: string]: unknown;
}

export default function LeadWhatsapp() {
    const { phoneNumber } = useParams<{ phoneNumber: string }>()
    const navigate = useNavigate()
    const [activeTab, setActiveTab] = useState<'template' | 'session'>('template')
    const [selectedTemplate, setSelectedTemplate] = useState('')
    const [templateType, setTemplateType] = useState('all')
    const [editableTemplate, setEditableTemplate] = useState('')
    const [sessionMessage, setSessionMessage] = useState('')
    const [loading, setLoading] = useState(false)
    const [leadId, setLeadId] = useState<string | null>(null)
    const [chatHistory, setChatHistory] = useState<Message[]>([])
    const [fetchingHistory, setFetchingHistory] = useState(false);

    const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
    const [fetchingTemplates, setFetchingTemplates] = useState(true);

    const chatEndRef = useRef<HTMLDivElement>(null);

    // Auto scroll to bottom of chat
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chatHistory]);

    // Fetch templates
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

    // Fetch Lead Info and Chat History
    useEffect(() => {
        const loadLeadAndHistory = async () => {
            if (!phoneNumber) return;
            const decodedPhone = decodeURIComponent(phoneNumber);
            const normalizedPhone = decodedPhone.replace(/[^\d]/g, '');
            const last10 = normalizedPhone.slice(-10);

            setFetchingHistory(true);
            try {
                // 1. Find the lead first - robust search using last 10 digits
                const { data: leads, error: leadError } = await supabase
                    .from('leads')
                    .select('id')
                    .or(`phone.ilike.%${last10}%,mobile.ilike.%${last10}%`)
                    .limit(1);

                if (leadError) throw leadError;

                if (leads && leads.length > 0) {
                    const foundLeadId = leads[0].id;
                    setLeadId(foundLeadId);

                    // 2. Fetch history from timeline
                    const events = await timelineService.getLeadTimelineEvents(foundLeadId);

                    // 3. Filter and map to chat messages
                    // We look for events with platform: 'whatsapp' in metadata
                    const whatsappMessages: Message[] = events
                        .filter(event => {
                            const metadata = event.metadata as TimelineMetadata;
                            return metadata?.platform === 'whatsapp' ||
                                event.title?.toLowerCase().includes('whatsapp');
                        })
                        .map(event => ({
                            id: event.id,
                            sender: (event.event_subtype === 'email_received' || event.event_subtype === 'whatsapp_received' || event.title?.toLowerCase().includes('received') ? 'lead' : 'agent') as 'lead' | 'agent',
                            message: ((event.metadata as TimelineMetadata)?.message_content) || event.description || '',
                            timestamp: new Date(event.event_date || Date.now()).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                            }),
                            type: 'text'
                        }))
                        .reverse(); // Chronological order

                    setChatHistory(whatsappMessages);
                }
            } catch (error) {
                console.error('Error loading chat history:', error);
            } finally {
                setFetchingHistory(false);
            }
        };

        loadLeadAndHistory();
    }, [phoneNumber]);

    // Setup Socket.IO Listener
    useEffect(() => {
        const socket = metaSocket.connect();
        if (!socket) return;

        console.log('🔌 Subscribing to WhatsApp real-time updates');

        const handleReceivedMessage = (data: SocketMessageData) => {
            console.log('⚡ Received real-time WhatsApp message:', data);

            // Check if this message belongs to the current chat
            const decodedPhone = phoneNumber ? decodeURIComponent(phoneNumber) : '';
            const last10Param = decodedPhone.replace(/[^\d]/g, '').slice(-10);
            const last10Incoming = data.phone_number.replace(/[^\d]/g, '').slice(-10);

            if (last10Incoming === last10Param) {

                const newMessage: Message = {
                    id: data.timeline_event?.id || Date.now().toString(),
                    sender: 'lead',
                    message: data.message,
                    timestamp: new Date(data.timestamp).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    }),
                    type: 'text'
                };

                setChatHistory(prev => [...prev, newMessage]);
            }
        };

        const handleStatusUpdate = (data: unknown) => {
            console.log('📊 WhatsApp status update:', data);
            // Optionally update message status (read/delivered icons)
        };

        socket.on('whatsapp-message-received', handleReceivedMessage);
        socket.on('whatsapp-status-update', handleStatusUpdate);

        return () => {
            socket.off('whatsapp-message-received', handleReceivedMessage);
            socket.off('whatsapp-status-update', handleStatusUpdate);
        };
    }, [phoneNumber]);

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
                    if (leadId) {
                        await createWhatsAppTimelineEvent(
                            leadId,
                            phoneNumber || '',
                            'message_sent',
                            editableTemplate
                        );

                        // Add to local history immediately
                        const newMessage: Message = {
                            id: Date.now().toString(),
                            sender: 'agent',
                            message: editableTemplate,
                            timestamp: new Date().toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                            }),
                            type: 'text'
                        };
                        setChatHistory(prev => [...prev, newMessage]);
                    }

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
                    if (leadId) {
                        await createWhatsAppTimelineEvent(
                            leadId,
                            phoneNumber || '',
                            'message_sent',
                            sessionMessage
                        );

                        // Add to local history immediately
                        const newMessage: Message = {
                            id: Date.now().toString(),
                            sender: 'agent',
                            message: sessionMessage,
                            timestamp: new Date().toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                            }),
                            type: 'text'
                        };
                        setChatHistory(prev => [...prev, newMessage]);
                    }

                    setSessionMessage('') // Clear the input
                } else {
                    alert(`Failed to send message: ${response.data.error}`)
                }
            } catch (error) {
                console.error('Error sending message:', error)
                if (axios.isAxiosError(error) && error.response) {
                    alert(`Failed to send message: ${error.response.data?.error || error.response.statusText}`)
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

    const refreshChatHistory = async () => {
        if (!leadId) return;
        setFetchingHistory(true);
        try {
            const events = await timelineService.getLeadTimelineEvents(leadId);
            const whatsappMessages: Message[] = events
                .filter(event => {
                    const metadata = event.metadata as TimelineMetadata;
                    return metadata?.platform === 'whatsapp' ||
                        event.title?.toLowerCase().includes('whatsapp');
                })
                .map(event => ({
                    id: event.id,
                    sender: (event.event_subtype === 'email_received' || event.event_subtype === 'whatsapp_received' || event.title?.toLowerCase().includes('received') ? 'lead' : 'agent') as 'lead' | 'agent',
                    message: ((event.metadata as TimelineMetadata)?.message_content) || event.description || '',
                    timestamp: new Date(event.event_date || Date.now()).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    }),
                    type: 'text'
                }))
                .reverse();
            setChatHistory(whatsappMessages);
        } catch (error) {
            console.error('Error refreshing chat history:', error);
        } finally {
            setFetchingHistory(false);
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
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-xl font-bold text-neutral-800 flex items-center">
                                <i className="fas fa-comments mr-3 text-success"></i>
                                Session Messaging
                            </h2>
                            {leadId && (
                                <span className="px-3 py-1 bg-success-light text-success-dark text-xs font-bold rounded-full">
                                    CONNECTED
                                </span>
                            )}
                        </div>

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
                            <div className="flex items-center justify-between">
                                <label className="block text-sm font-medium text-neutral-600 mb-2">Chat History</label>
                                <button
                                    onClick={refreshChatHistory}
                                    disabled={fetchingHistory}
                                    className="px-3 py-2 text-sm border border-neutral-300 rounded-lg hover:bg-neutral-100 transition-colors duration-200 flex items-center"
                                >
                                    <i className={`fas fa-sync-alt mr-2 ${fetchingHistory ? 'fa-spin' : ''}`}></i>
                                    Refresh
                                </button>
                            </div>
                            <div className="bg-neutral-50 rounded-lg p-4 h-[400px] overflow-y-auto flex flex-col">
                                {fetchingHistory ? (
                                    <div className="flex-1 flex flex-col items-center justify-center text-neutral-500">
                                        <div className="w-8 h-8 border-2 border-success border-t-transparent rounded-full animate-spin mb-3"></div>
                                        <p>Loading messages...</p>
                                    </div>
                                ) : chatHistory.length === 0 ? (
                                    <div className="flex-1 flex flex-col items-center justify-center text-neutral-500 italic">
                                        <i className="fas fa-comment-slash text-4xl mb-3 opacity-20"></i>
                                        <p>No messages yet. Start the conversation!</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {chatHistory.map((message) => (
                                            <div
                                                key={message.id}
                                                className={`flex ${message.sender === 'agent' ? 'justify-end' : 'justify-start'}`}
                                            >
                                                <div
                                                    className={`max-w-[75%] lg:max-w-[60%] px-4 py-2 rounded-lg shadow-sm ${message.sender === 'agent'
                                                        ? 'bg-success text-white rounded-br-none'
                                                        : 'bg-white text-neutral-900 border border-neutral-200 rounded-bl-none'
                                                        }`}
                                                >
                                                    <p className="text-sm whitespace-pre-wrap">{message.message}</p>
                                                    <p className={`text-[10px] mt-2 text-right ${message.sender === 'agent' ? 'text-success-light opacity-80' : 'text-neutral-400'
                                                        }`}>
                                                        {message.timestamp}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                        <div ref={chatEndRef} />
                                    </div>
                                )}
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
                                    disabled={loading || !leadId}
                                    className="w-full p-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-success focus:border-success resize-none disabled:bg-neutral-100 disabled:cursor-not-allowed"
                                    placeholder={leadId ? "Type your message here... (Press Enter to send)" : "Lead entry required to send messages"}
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
                                    disabled={!sessionMessage.trim() || !phoneNumber || loading || !leadId}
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
                                <button
                                    onClick={() => alert('Exporting chat history...')}
                                    className="px-6 py-3 border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors duration-200 flex items-center justify-center"
                                >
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
