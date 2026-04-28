import { API_BASE_URL, getAuthHeaders } from "../api";

export class UserService {
  private static getHeaders() {
    return {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    };
  }

  /**
   * Get users with optional filtering.
   * Useful for getting team agents by passing role=agent and optional reporting_manager_id.
   */
  static async getUsers(params: { role?: string; status?: string; reporting_manager_id?: string; [key: string]: any } = {}): Promise<any[]> {
    const url = new URL(`${API_BASE_URL}/api/users`);
    Object.keys(params).forEach(key => {
      if (params[key]) url.searchParams.append(key, params[key]);
    });

    const response = await fetch(url.toString(), {
      headers: this.getHeaders(),
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "Failed to fetch users");
    }
    const result = await response.json();
    return result.data || [];
  }

  /**
   * Update user details. Use PUT /api/users/profile/:userId as per existing backend.
   */
  static async updateUser(userId: string, data: any): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/api/users/profile/${userId}`, {
      method: "PUT",
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "Failed to update user");
    }
    const result = await response.json();
    return result.data;
  }

  static async getUserById(userId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "Failed to fetch user");
    }
    const result = await response.json();
    return result.data;
  }
}
