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

  static async listDepartments(): Promise<Department[]> {
    const response = await fetch(`${API_BASE_URL}/api/departments`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to fetch departments');
    return result.data;
  }

  static async createDepartment(data: Partial<Department>): Promise<Department> {
    const response = await fetch(`${API_BASE_URL}/api/departments`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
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

  static async deleteDepartment(id: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/departments/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to delete department');
  }
}
