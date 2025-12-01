import { API_BASE_URL } from '../api'
import type { EmployeeOffboarding, OffboardingListItem, OnboardingStatus } from '../types/hrms'

type ApiResponse<T> = {
  success: boolean
  data?: T
  error?: string
}

export interface CreateOffboardingRequest {
  userId: string
  checklistTemplateId: string
  exitDate: string
  exitReason: string
  assignedHrId?: string
}

export class OffboardingService {
  private static readonly BASE_URL = `${API_BASE_URL}/api/offboarding`

  private static buildHeaders(): HeadersInit {
    const savedSession = localStorage.getItem('user_session')
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string }
        return {
          'Content-Type': 'application/json',
          'X-User-Id': parsed.user_id ?? '',
          'X-User-Role': parsed.role ?? ''
        }
      } catch (error) {
        console.error('Failed to parse user session', error)
      }
    }

    return {
      'Content-Type': 'application/json',
      'X-User-Id': '',
      'X-User-Role': ''
    }
  }

  private static async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.BASE_URL}${path}`, {
      ...options,
      headers: this.buildHeaders()
    })

    let body: ApiResponse<T> | null = null
    try {
      body = (await response.json()) as ApiResponse<T>
    } catch (error) {
      console.error('Failed to parse offboarding API response', error)
    }

    if (!response.ok || !body?.success) {
      const message = body?.error || response.statusText || 'Offboarding request failed'
      throw new Error(message)
    }

    return body.data as T
  }

  static createOffboarding(payload: CreateOffboardingRequest) {
    return this.request<EmployeeOffboarding>('/create', {
      method: 'POST',
      body: JSON.stringify({
        user_id: payload.userId,
        checklist_template_id: payload.checklistTemplateId,
        exit_date: payload.exitDate,
        exit_reason: payload.exitReason,
        assigned_hr_id: payload.assignedHrId
      })
    })
  }

  static startOffboarding(offboardingId: string) {
    return this.request<{ id: string; status: OnboardingStatus }>('/start', {
      method: 'POST',
      body: JSON.stringify({ offboarding_id: offboardingId })
    })
  }

  static completeChecklistItem(offboardingId: string, itemId: string, completed = true) {
    return this.request<{ id: string; progress: EmployeeOffboarding['progress'] }>('/complete-item', {
      method: 'POST',
      body: JSON.stringify({
        offboarding_id: offboardingId,
        item_id: itemId,
        completed
      })
    })
  }

  static finalizeOffboarding(offboardingId: string) {
    return this.request<{ id: string; status: OnboardingStatus }>('/finalize', {
      method: 'POST',
      body: JSON.stringify({ offboarding_id: offboardingId })
    })
  }

  static rejectOffboarding(offboardingId: string, reason?: string) {
    return this.request<{ id: string; status: OnboardingStatus }>('/reject', {
      method: 'POST',
      body: JSON.stringify({
        offboarding_id: offboardingId,
        reason
      })
    })
  }

  static getOffboardingList(status?: OnboardingStatus) {
    const url = status ? `/list?status=${status}` : '/list'
    return this.request<OffboardingListItem[]>(url, { method: 'GET' })
  }

  static getOffboardingById(offboardingId: string) {
    return this.request<OffboardingListItem>(`/${offboardingId}`, { method: 'GET' })
  }

  static getMyOffboarding() {
    return this.request<EmployeeOffboarding | null>('/my', { method: 'GET' })
  }
}


