import { API_BASE_URL, getAuthHeaders } from '@core/http/api';

export interface Department {
  id: string;
  name: string;
  description: string;
  department_type: 'calling' | 'non_calling';
  capacity: number;
  current_strength: number;
  is_active: boolean;
  created_at: string;
}

export class DepartmentService {
  private static getHeaders() {
    return {
      ...getAuthHeaders(),
      'Content-Type': 'application/json',
    };
  }

  /** Departments of one company. The server ignores the id for everybody but an administrator. */
  static async listDepartments(organizationId?: string | null): Promise<Department[]> {
    const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
    const response = await fetch(`${API_BASE_URL}/api/departments${query}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to fetch departments');
    return result.data;
  }

  static async createDepartment(data: Partial<Department>, organizationId?: string | null): Promise<Department> {
    const response = await fetch(`${API_BASE_URL}/api/departments`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ ...data, organizationId }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to create department');
    return result.data;
  }

  static async updateDepartment(id: string, data: Partial<Department>): Promise<Department> {
    const response = await fetch(`${API_BASE_URL}/api/departments/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to update department');
    return result.data;
  }

  /** Puts people of the same company in the department. Answers how many were added. */
  static async addMembers(id: string, userIds: string[]): Promise<number> {
    const response = await fetch(`${API_BASE_URL}/api/departments/${id}/members`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ user_ids: userIds }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to add members');
    return result.data.added;
  }

  static async deleteDepartment(id: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/departments/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to delete department');
  }
}
