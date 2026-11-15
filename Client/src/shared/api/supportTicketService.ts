import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type {
  SupportTicket,
  TicketWithMessages,
  CreateTicketData,
  TicketCounts,
  TicketStatus,
  TicketPriority,
  TicketMessage
} from '../types/ticket'

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
})

export class SupportTicketService {
  /**
   * Fetch tickets with optional filters
   */
  static async getTickets(filters?: {
    status?: TicketStatus
    priority?: TicketPriority
    assigned_to?: string
    created_by?: string
    search?: string
    page?: number
    limit?: number
  }): Promise<{ tickets: SupportTicket[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
    const params = new URLSearchParams()
    if (filters) {
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') params.append(k, String(v))
      })
    }

    const res = await fetch(`${API_BASE_URL}/api/support-tickets?${params.toString()}`, {
      headers: getHeaders()
    })
    if (!res.ok) throw new Error('Failed to fetch support tickets')
    const json = await res.json()
    return {
      tickets: json.data || [],
      pagination: json.pagination || { total: 0, page: 1, limit: 10, totalPages: 0 }
    }
  }

  /**
   * Fetch tickets created by a specific user (or current user)
   */
  static async getMyTickets(userId?: string): Promise<SupportTicket[]> {
    const res = await this.getTickets(userId ? { created_by: userId } : undefined)
    return res.tickets
  }

  /**
   * Fetch single ticket with messages
   */
  static async getTicketById(id: string): Promise<TicketWithMessages> {
    const res = await fetch(`${API_BASE_URL}/api/support-tickets/${id}`, {
      headers: getHeaders()
    })
    if (!res.ok) throw new Error('Failed to fetch ticket details')
    const json = await res.json()
    return json.data
  }

  /**
   * Create a new ticket
   */
  static async createTicket(data: CreateTicketData): Promise<SupportTicket> {
    const res = await fetch(`${API_BASE_URL}/api/support-tickets`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Failed to create ticket')
    }
    const json = await res.json()
    return json.data
  }

  /**
   * Post message reply to ticket
   */
  static async addMessage(ticketId: string, message: string, attachments?: unknown[]): Promise<TicketMessage> {
    const res = await fetch(`${API_BASE_URL}/api/support-tickets/${ticketId}/messages`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ message, attachments })
    })
    if (!res.ok) throw new Error('Failed to send message')
    const json = await res.json()
    return json.data
  }

  /**
   * Update ticket status
   */
  static async updateStatus(ticketId: string, status: TicketStatus): Promise<SupportTicket> {
    const res = await fetch(`${API_BASE_URL}/api/support-tickets/${ticketId}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status })
    })
    if (!res.ok) throw new Error('Failed to update ticket status')
    const json = await res.json()
    return json.data
  }

  /**
   * Get ticket counts by status
   */
  static async getTicketStats(): Promise<TicketCounts> {
    const res = await fetch(`${API_BASE_URL}/api/support-tickets/stats`, {
      headers: getHeaders()
    })
    if (!res.ok) {
      return { all: 0, pending: 0, in_progress: 0, resolved: 0, closed: 0 }
    }
    const json = await res.json()
    return json.data || { all: 0, pending: 0, in_progress: 0, resolved: 0, closed: 0 }
  }
}
