import { API_BASE_URL } from '@core/http/api';

export interface Website {
  id: string;
  organization_id: string;
  website_name: string;
  website_url: string;
  organization_token: string;
  rule_id: string | null;
  source_type: 'lead' | 'job_application';
  is_active: boolean;
  created_at: string;
  updated_at: string;
  assignment_rules?: {
    id: string;
    rule_name: string;
    description?: string;
    is_active?: boolean;
  } | {
    id: string;
    rule_name: string;
    description?: string;
    is_active?: boolean;
  }[] | null;
}

export interface CreateWebsiteRequest {
  website_name: string;
  website_url: string;
  rule_id: string | null;
  source_type?: 'lead' | 'job_application';
}

export interface UpdateWebsiteRequest {
  website_name?: string;
  website_url?: string;
  rule_id?: string | null;
  is_active?: boolean;
  source_type?: 'lead' | 'job_application';
}

export class WebsiteManagementService {
  private static readonly BASE_URL = `${API_BASE_URL}/api/website-management`;

  /**
   * Get all websites for an organization
   */
  static async getWebsites(organizationToken: string): Promise<Website[]> {
    try {
      // URL-encode the token to handle spaces and special characters
      const encodedToken = encodeURIComponent(organizationToken);
      const response = await fetch(`${this.BASE_URL}/websites/${encodedToken}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch websites: ${response.statusText}`);
      }

      const data = await response.json();
      return data.websites || [];
    } catch (error) {
      console.error('Error fetching websites:', error);
      throw error;
    }
  }

  /**
   * Create a new website configuration
   */
  static async createWebsite(
    organizationToken: string,
    websiteData: CreateWebsiteRequest
  ): Promise<Website> {
    try {
      // URL-encode the token to handle spaces and special characters
      const encodedToken = encodeURIComponent(organizationToken);
      const response = await fetch(`${this.BASE_URL}/websites/${encodedToken}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(websiteData),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to create website configuration');
      }

      const data = await response.json();
      return data.website;
    } catch (error) {
      console.error('Error creating website:', error);
      throw error;
    }
  }

  /**
   * Update an existing website configuration
   */
  static async updateWebsite(
    organizationToken: string,
    websiteId: string,
    websiteData: UpdateWebsiteRequest
  ): Promise<Website> {
    try {
      // URL-encode the token to handle spaces and special characters
      const encodedToken = encodeURIComponent(organizationToken);
      const response = await fetch(
        `${this.BASE_URL}/websites/${encodedToken}/${websiteId}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(websiteData),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to update website configuration');
      }

      const data = await response.json();
      return data.website;
    } catch (error) {
      console.error('Error updating website:', error);
      throw error;
    }
  }

  /**
   * Delete a website configuration
   */
  static async deleteWebsite(
    organizationToken: string,
    websiteId: string
  ): Promise<void> {
    try {
      // URL-encode the token to handle spaces and special characters
      const encodedToken = encodeURIComponent(organizationToken);
      const response = await fetch(
        `${this.BASE_URL}/websites/${encodedToken}/${websiteId}`,
        {
          method: 'DELETE',
        }
      );

        if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to delete website configuration');
      }
    } catch (error) {
      // log the error to the console
      console.error('Error deleting website:', error);
      throw error;
    }
  }
}
