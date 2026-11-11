import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type {
  CreateTaskData,
  TaskWithDetails,
  TaskStatus,
  TaskType,
  TaskMetadata,
} from '@shared/types/activities';
import type { CrmRole } from '@shared/types/user';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

export type TaskSortField =
  | 'created_at'
  | 'due_date'
  | 'meeting_date'
  | 'task_subject'
  | 'lead_name'
  | 'creator_name'
  | 'priority';

export interface TaskListQueryOptions {
  page?: number;
  limit?: number;
  sortBy?: TaskSortField;
  sortOrder?: 'asc' | 'desc';
  search?: string;
}

export interface TaskTypeCounts {
  all: number;
  calls: number;
  emails: number;
  meetings: number;
}

export interface PaginatedTasksResult {
  data: TaskWithDetails[];
  total: number;
  page: number;
  limit: number;
  counts: TaskTypeCounts;
}

export class TaskService {
  static async createTask(taskData: CreateTaskData): Promise<string> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tasks`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(taskData)
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to create task');
      }

      const result = await response.json();
      return result.id;
    } catch (error) {
      console.error('Error in createTask:', error);
      throw error;
    }
  }

  static async getTasksForLead(
    leadId: string,
    status?: TaskStatus,
    taskType?: TaskType
  ): Promise<TaskWithDetails[]> {
    try {
      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (taskType) params.append('taskType', taskType);

      const response = await fetch(`${API_BASE_URL}/api/tasks/lead/${leadId}?${params.toString()}`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch tasks for lead');
      }

      const result = await response.json();
      return (result.data || []).map(this.transformTask);
    } catch (error) {
      console.error('Error in getTasksForLead:', error);
      throw error;
    }
  }

  static async getTasksForLeadPaginated(
    leadId: string,
    options: TaskListQueryOptions & {
      status?: TaskStatus;
      taskType?: TaskType;
    }
  ): Promise<PaginatedTasksResult> {
    try {
      const params = new URLSearchParams();
      if (options.status) params.append('status', options.status);
      if (options.taskType) params.append('taskType', options.taskType);
      params.append('page', String(options.page ?? 1));
      params.append('limit', String(options.limit ?? 10));
      if (options.sortBy) params.append('sortBy', options.sortBy);
      if (options.sortOrder) params.append('sortOrder', options.sortOrder);
      if (options.search?.trim()) params.append('search', options.search.trim());

      const response = await fetch(`${API_BASE_URL}/api/tasks/lead/${leadId}?${params.toString()}`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch tasks for lead');
      }

      const result = await response.json();
      return {
        data: (result.data || []).map(this.transformTask),
        total: result.total ?? 0,
        page: result.page ?? 1,
        limit: result.limit ?? 10,
        counts: result.counts ?? { all: 0, calls: 0, emails: 0, meetings: 0 },
      };
    } catch (error) {
      console.error('Error in getTasksForLeadPaginated:', error);
      throw error;
    }
  }

  static async getTasksForUser(
    userId: string,
    userRole: string,
    organizationId?: string,
    status?: TaskStatus,
    taskType?: TaskType
  ): Promise<TaskWithDetails[]> {
    try {
      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (taskType) params.append('taskType', taskType);
      if (organizationId) params.append('organizationId', organizationId);

      const response = await fetch(`${API_BASE_URL}/api/tasks/user?${params.toString()}`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch tasks for user');
      }

      const result = await response.json();
      return (result.data || []).map(this.transformTask);
    } catch (error) {
      console.error('Error in getTasksForUser:', error);
      throw error;
    }
  }

  static async getTasksForUserPaginated(
    userId: string,
    userRole: string,
    organizationId: string | undefined,
    options: TaskListQueryOptions & {
      status?: TaskStatus;
      taskType?: TaskType;
    }
  ): Promise<PaginatedTasksResult> {
    try {
      const params = new URLSearchParams();
      if (options.status) params.append('status', options.status);
      if (options.taskType) params.append('taskType', options.taskType);
      if (organizationId) params.append('organizationId', organizationId);
      params.append('page', String(options.page ?? 1));
      params.append('limit', String(options.limit ?? 10));
      if (options.sortBy) params.append('sortBy', options.sortBy);
      if (options.sortOrder) params.append('sortOrder', options.sortOrder);
      if (options.search?.trim()) params.append('search', options.search.trim());

      const response = await fetch(`${API_BASE_URL}/api/tasks/user?${params.toString()}`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch tasks for user');
      }

      const result = await response.json();
      return {
        data: (result.data || []).map(this.transformTask),
        total: result.total ?? 0,
        page: result.page ?? 1,
        limit: result.limit ?? 10,
        counts: result.counts ?? { all: 0, calls: 0, emails: 0, meetings: 0 },
      };
    } catch (error) {
      console.error('Error in getTasksForUserPaginated:', error);
      throw error;
    }
  }

  static async updateTask(
    taskId: string,
    updates: Partial<TaskMetadata>,
    description?: string,
    _currentUserId?: string
  ): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ updates, description })
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to update task');
      }

      return true;
    } catch (error) {
      console.error('Error in updateTask:', error);
      throw error;
    }
  }

  static async getTaskCounts(leadId: string): Promise<{ open: number; closed: number }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tasks/lead/${leadId}/counts`, {
        headers: getHeaders()
      });

      if (!response.ok) return { open: 0, closed: 0 };

      const result = await response.json();
      return { open: result.open || 0, closed: result.closed || 0 };
    } catch (error) {
      console.error('Error in getTaskCounts:', error);
      return { open: 0, closed: 0 };
    }
  }

  static async deleteTask(taskId: string): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
        method: 'DELETE',
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to delete task');
      }

      return true;
    } catch (error) {
      console.error('Error in deleteTask:', error);
      throw error;
    }
  }

  private static transformTask(task: {
    metadata?: unknown;
    agent?: { id: string; name: string; role: string } | null;
    lead?: {
      full_name: string | null;
      assigned_to: string | null;
      assigned_user: { id: string; name: string; role: CrmRole } | null;
    } | null;
    visible_to_roles?: string[];
    description?: string | null;
    created_at?: string | null;
    event_date?: string | null;
    [key: string]: unknown;
  }): TaskWithDetails {
    const metadata = task.metadata as TaskMetadata;
    const agent = task.agent as { id: string; name: string; role: string } | null;
    const lead = task.lead as {
      full_name: string | null;
      assigned_to: string | null;
      assigned_user: { id: string; name: string; role: CrmRole } | null;
    } | null;

    return {
      ...task,
      visible_to_roles: task.visible_to_roles || [],
      task_metadata: metadata,
      creator_name: agent?.name || 'Unknown',
      creator_role: agent?.role || 'unknown',
      lead_name: lead?.full_name || undefined,
      description: task.description || undefined,
      created_at: task.created_at || new Date().toISOString(),
      event_date: task.event_date || task.created_at || new Date().toISOString(),
      assigned_agent_id: lead?.assigned_user?.id ?? lead?.assigned_to ?? null,
      assigned_agent_name: lead?.assigned_user?.name ?? null,
      assigned_agent_role: lead?.assigned_user?.role ?? null
    } as TaskWithDetails;
  }
}

