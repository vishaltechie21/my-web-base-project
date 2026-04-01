import { API_BASE_URL, getAuthHeaders } from '../api'
import type { CrmUserProfile } from '../types/user'
import { normalizeRole } from '../types/user'
import type {
  KPITemplate,
  EmployeeKPI,
  Appraisal,
  AppraisalFeedback,
  KPIAssignmentData,
  AppraisalFormData,
  AppraisalStatus
} from '../types/hrms'

export type PeriodType = 'daily' | 'weekly' | 'monthly';

interface RawUser {
  id: string
  name: string
  email: string
  role: string
}

interface RawEmployeeKPI extends EmployeeKPI {
  user?: RawUser
}

interface RawAppraisal extends Omit<Appraisal, 'user' | 'reviewer'> {
  user?: RawUser
  reviewer?: RawUser
}

export interface EmployeeKpi {
  user_id: string;
  period_type: PeriodType;
  period_value: string;
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
  performance_score: number;
}

type PerformanceSuccessResponse<T> = {
  success: true;
  data: T;
};

type PerformanceErrorResponse = {
  success: false;
  error: string;
};

type PerformanceApiResponse<T> = PerformanceSuccessResponse<T> | PerformanceErrorResponse;

function buildHeaders(): HeadersInit {
  return getAuthHeaders();
}

async function getRequest<T>(path: string, period: PeriodType): Promise<T> {
  const url = `${API_BASE_URL}/api/performance${path}?period=${period}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: buildHeaders(),
  });

  const body = (await response.json()) as PerformanceApiResponse<T>;

  if (!response.ok || !body.success) {
    const message = 'error' in body ? body.error : response.statusText;
    throw new Error(message || 'Failed to load performance data');
  }

  return body.data;
}

export interface OrganizationKpi extends EmployeeKpi {
  user_name: string;
  user_email: string | null;
  user_role: string | null;
  hr_manager_id: string | null;
  reporting_manager_id: string | null;
}

export class TaskPerformanceService {
  static async getMyPerformance(period: PeriodType = 'monthly'): Promise<EmployeeKpi> {
    const data = await getRequest<EmployeeKpi>('/my', period);
    return data;
  }

  static async getOrganizationPerformance(period: PeriodType = 'monthly'): Promise<OrganizationKpi[]> {
    const data = await getRequest<OrganizationKpi[]>('/org', period);
    return (data || []).map(kpi => ({
      ...kpi,
      user_role: kpi.user_role ? normalizeRole(kpi.user_role) : kpi.user_role
    }));
  }

  static async getHrPerformance(period: PeriodType = 'monthly'): Promise<OrganizationKpi[]> {
    const data = await getRequest<OrganizationKpi[]>('/hr', period);
    return (data || []).map(kpi => ({
      ...kpi,
      user_role: kpi.user_role ? normalizeRole(kpi.user_role) : kpi.user_role
    }));
  }
}

export class PerformanceService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Get KPI templates for organization
   */
  async getKPITemplates(organizationId: string): Promise<KPITemplate[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance/kpi/templates?organizationId=${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch KPI templates')
      }

      const result = await response.json()
      return (result.data as KPITemplate[]) || []
    } catch (error) {
      console.error('Error in getKPITemplates:', error)
      throw error
    }
  }

  /**
   * Create KPI template (HR only)
   */
  async createKPITemplate(
    organizationId: string,
    data: {
      name: string
      description?: string
      category?: string
      target_value?: number
      unit?: string
    }
  ): Promise<KPITemplate> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance/kpi/templates`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organizationId,
          ...data
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to create KPI template')
      }

      const result = await response.json()
      return result.data as KPITemplate
    } catch (error) {
      console.error('Error in createKPITemplate:', error)
      throw error
    }
  }

  /**
   * Assign KPI to employee
   */
  async assignKPI(
    userId: string,
    data: KPIAssignmentData
  ): Promise<EmployeeKPI> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance/kpis/assign`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          userId,
          ...data
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to assign KPI')
      }

      const result = await response.json()
      return result.data as EmployeeKPI
    } catch (error) {
      console.error('Error in assignKPI:', error)
      throw error
    }
  }

  /**
   * Update KPI value
   */
  async updateKPIValue(
    kpiId: string,
    actualValue: number,
    notes?: string
  ): Promise<EmployeeKPI> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance/kpis/${kpiId}/value`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify({
          actual_value: actualValue,
          notes
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update KPI value')
      }

      const result = await response.json()
      return result.data as EmployeeKPI
    } catch (error) {
      console.error('Error in updateKPIValue:', error)
      throw error
    }
  }

  /**
   * Get employee KPIs
   */
  async getEmployeeKPIs(userId: string, period?: string): Promise<EmployeeKPI[]> {
    try {
      const params = new URLSearchParams()
      params.append('userId', userId)
      if (period) params.append('period', period)

      const response = await fetch(`${API_BASE_URL}/api/performance/kpis?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch employee KPIs')
      }

      const result = await response.json()
      const rawData = (result.data as RawEmployeeKPI[]) || []
      return rawData.map(kpi => ({
        ...kpi,
        user: kpi.user ? { ...kpi.user, role: normalizeRole(kpi.user.role) } : kpi.user
      })) as EmployeeKPI[]
    } catch (error) {
      console.error('Error in getEmployeeKPIs:', error)
      throw error
    }
  }

  /**
   * Create appraisal
   */
  async createAppraisal(userId: string, data: AppraisalFormData): Promise<Appraisal> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance/appraisals`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          userId,
          ...data
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to create appraisal')
      }

      const result = await response.json()
      const appraisalData = result.data as any
      return {
        ...appraisalData,
        user: appraisalData.user ? { ...(appraisalData.user as Record<string, unknown>), role: normalizeRole(appraisalData.user.role as string) } : appraisalData.user,
        reviewer: appraisalData.reviewer ? { ...(appraisalData.reviewer as Record<string, unknown>), role: normalizeRole(appraisalData.reviewer.role as string) } : appraisalData.reviewer
      } as Appraisal
    } catch (error) {
      console.error('Error in createAppraisal:', error)
      throw error
    }
  }

  /**
   * Update appraisal
   */
  async updateAppraisal(
    appraisalId: string,
    data: Partial<AppraisalFormData & { status?: AppraisalStatus; overall_rating?: number; employee_comments?: string; manager_comments?: string }>
  ): Promise<Appraisal> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance/appraisals/${appraisalId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update appraisal')
      }

      const result = await response.json()
      const appraisalData = result.data as any
      return {
        ...appraisalData,
        user: appraisalData.user ? { ...(appraisalData.user as Record<string, unknown>), role: normalizeRole(appraisalData.user.role as string) } : appraisalData.user,
        reviewer: appraisalData.reviewer ? { ...(appraisalData.reviewer as Record<string, unknown>), role: normalizeRole(appraisalData.reviewer.role as string) } : appraisalData.reviewer
      } as Appraisal
    } catch (error) {
      console.error('Error in updateAppraisal:', error)
      throw error
    }
  }

  /**
   * Submit appraisal feedback
   */
  async submitAppraisalFeedback(
    appraisalId: string,
    feedback: {
      feedback_type: 'strength' | 'improvement_area' | 'goal'
      title: string
      description: string
    }
  ): Promise<AppraisalFeedback> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance/appraisals/feedback`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          appraisal_id: appraisalId,
          ...feedback
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to submit appraisal feedback')
      }

      const result = await response.json()
      return result.data as AppraisalFeedback
    } catch (error) {
      console.error('Error in submitAppraisalFeedback:', error)
      throw error
    }
  }

  /**
   * Get appraisals with filters
   */
  async getAppraisals(filters?: {
    userId?: string
    status?: AppraisalStatus
    organizationId?: string
  }): Promise<Appraisal[]> {
    try {
      const params = new URLSearchParams()
      if (filters?.userId) params.append('userId', filters.userId)
      if (filters?.organizationId) params.append('organizationId', filters.organizationId)
      if (filters?.status) params.append('status', filters.status)

      const response = await fetch(`${API_BASE_URL}/api/performance/appraisals?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch appraisals')
      }

      const result = await response.json()
      const rawData = (result.data as any[]) || []
      return rawData.map(appraisal => ({
        ...appraisal,
        user: appraisal.user ? { ...(appraisal.user as Record<string, unknown>), role: normalizeRole(appraisal.user.role as string) } : appraisal.user,
        reviewer: appraisal.reviewer ? { ...(appraisal.reviewer as Record<string, unknown>), role: normalizeRole(appraisal.reviewer.role as string) } : appraisal.reviewer
      })) as Appraisal[]
    } catch (error) {
      console.error('Error in getAppraisals:', error)
      throw error
    }
  }

  /**
   * Evaluate employee performance based on task completion
   */
  async evaluatePerformanceFromTasks(userId: string, period?: string): Promise<{
    taskCompletionRate: number
    overdueTasks: number
    notUpdatedTasks: number
    performanceRating: number
    recommendation: string
  }> {
    // This logic should also ideally move to backend if it gets complex
    // For now, it stays as is using existing frontend services which might still use direct DB
    // but the request was specifically for Performance Management CRUD
    try {
      const params = new URLSearchParams()
      params.append('userId', userId)
      if (period) params.append('period', period)

      const response = await fetch(`${API_BASE_URL}/api/performance/evaluate?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
         // Fallback or throw
         return {
            taskCompletionRate: 0,
            overdueTasks: 0,
            notUpdatedTasks: 0,
            performanceRating: 0,
            recommendation: 'Evaluation failed'
         }
      }

      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error evaluating performance from tasks:', error)
      throw error
    }
  }
}

