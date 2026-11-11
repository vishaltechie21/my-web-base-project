import { API_BASE_URL, getAuthHeaders } from '@core/http/api';

export interface DatabaseStudioFilter {
  column: string;
  operator: 'contains' | 'starts' | 'ends' | 'eq' | 'neq' | 'gt' | 'lt' | 'is_null' | 'is_not_null';
  value: any;
}

export class DatabaseStudioService {
  private static getHeaders(): HeadersInit {
    const authHeaders = getAuthHeaders();
    const headers: Record<string, string> = {};
    
    // Copy existing headers
    if (authHeaders) {
      Object.entries(authHeaders).forEach(([k, v]) => {
        headers[k] = v as string;
      });
    }
    
    headers['Content-Type'] = 'application/json';
    return headers;
  }

  static async getMetadata(): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/api/database-studio/metadata`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to fetch database schema metadata');
    }
    return result.data;
  }

  static async getTableSchema(tableName: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/api/database-studio/table/${tableName}/schema`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to fetch table schema');
    }
    return result.data;
  }

  static async getTableData(
    tableName: string,
    params: {
      limit: number;
      offset: number;
      sortColumn?: string;
      sortOrder?: 'ASC' | 'DESC';
      filters?: DatabaseStudioFilter[];
    }
  ): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/api/database-studio/table/${tableName}/data`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(params),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to fetch table rows');
    }
    return result.data;
  }

  static async executeQuery(sqlQuery: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/api/database-studio/query`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ sqlQuery }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to execute custom SQL query');
    }
    return result;
  }
}
