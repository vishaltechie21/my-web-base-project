import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { metaSocket } from '../../lib/socket'
import { API_BASE_URL } from '../../api'

interface WhatsAppData {
  id?: string
  phone_number: string
  metadata?: {
    message_id?: string
    last_message?: string
    last_message_type?: string
    last_message_at?: string
    from_name?: string
    [key: string]: unknown
  } | null
  updated_at?: string | null
}

interface LiveMessage {
  id: string
  lead_id: string
  phone_number: string
  message: string
  message_type: string
  timestamp: string
  full_name?: string
}

export default function LiveMessages() {
  const [messages, setMessages] = useState<LiveMessage[]>([])
  const navigate = useNavigate()

  useEffect(() => {
    // Fetch initial history
    const fetchHistory = async () => {
      try {
        const response = await axios.get(`${API_BASE_URL}/api/whatsapp/data`)
        if (response.data.success) {
          const history = (response.data.data as WhatsAppData[])
            .map((item): LiveMessage => ({
              id: item.metadata?.message_id ?? item.id ?? '',
              lead_id: '', 
              phone_number: item.phone_number,
              message: item.metadata?.last_message ?? '',
              message_type: item.metadata?.last_message_type ?? 'text',
              timestamp: item.metadata?.last_message_at ?? item.updated_at ?? new Date().toISOString(),
              full_name: item.metadata?.from_name ?? undefined
            }))
            // Only show if there is a message content
            .filter((m) => m.message)
            
          setMessages(history)
        }
      } catch (error: unknown) {
        console.error('Failed to fetch WhatsApp history', error)
      }
    }

    fetchHistory()

    const socket = metaSocket.connect()
    
    const handleMessage = (data: LiveMessage) => {
      console.log('⚡ Received live message:', data)
      setMessages(prev => [data, ...prev])
    }

    if (socket) {
      socket.on('whatsapp-message-received', handleMessage)
    }

    return () => {
      if (socket) {
        socket.off('whatsapp-message-received', handleMessage)
      }
    }
  }, [])

  const handleMessageClick = (phoneNumber: string) => {
    // Navigate to the lead whatsapp page
    navigate(`/lead_whatsapp/${encodeURIComponent(phoneNumber)}`)
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-neutral-900">Live WhatsApp Messages</h1>
        <span className="bg-success-light text-success-dark text-xs font-medium px-2.5 py-0.5 rounded-full flex items-center">
          <span className="w-2 h-2 bg-success rounded-full mr-1 animate-pulse"></span>
          Live
        </span>
      </div>

      <div className="bg-white rounded-lg shadow border border-neutral-200 overflow-hidden">
        {messages.length === 0 ? (
          <div className="p-12 text-center text-neutral-500">
            <i className="fab fa-whatsapp text-4xl mb-3 text-neutral-300"></i>
            <p>Waiting for new messages...</p>
            <p className="text-sm mt-2 text-neutral-400">New WhatsApp messages will appear here in real-time.</p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {messages.map((msg, index) => (
              <div 
                key={`${msg.timestamp}-${index}`}
                onClick={() => handleMessageClick(msg.phone_number)}
                className="p-4 hover:bg-neutral-50 transition-colors cursor-pointer flex items-start gap-4"
              >
                <div className="flex-shrink-0 w-10 h-10 bg-success-light rounded-full flex items-center justify-center text-success">
                  <i className="fab fa-whatsapp text-lg"></i>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-semibold text-neutral-900 truncate">
                      {msg.full_name || msg.phone_number}
                    </h3>
                    <span className="text-xs text-neutral-500">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-sm text-neutral-600 truncate">
                    {msg.message}
                  </p>
                  <p className="text-xs text-neutral-400 mt-1">
                    {msg.phone_number}
                  </p>
                </div>
                <div className="flex-shrink-0 self-center">
                   <i className="fas fa-chevron-right text-neutral-300"></i>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
