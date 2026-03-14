import { API_BASE_URL } from '../api';

export interface AdminAnalyticsOverview {
  totalUsers: number;
  totalSellers: number;
  totalProperties: number;
  totalActiveListings: number;
  totalViews: number;
  totalSaves: number;
  totalContactRequests: number;
}

export interface CityActivity {
  city: string;
  count: number;
}

export interface TopProperty {
  id: string;
  title: string;
  views: number;
  location: string;
  price: number;
  property_category?: string;
  listing_type?: string;
  bedrooms?: number;
  bathrooms?: number;
  size_sqft?: number;
  description?: string;
  amenities?: string[];
  images?: string[];
  popularity_score?: number;
  admin_boost?: number;
  seller_name?: string;
  status?: string;
}

export interface PopularAmenity {
  amenity: string;
  count: number;
}

export class AdminAnalyticsService {
  private static async fetchFromBackend<T>(endpoint: string): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        // Auth headers should be handled by an interceptor or passed here if needed
        // Assuming the backend handles auth via session/tokens if applicable
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to fetch from ${endpoint}`);
    }

    const result = await response.json();
    return result.data;
  }

  static async getOverview(): Promise<AdminAnalyticsOverview> {
    return this.fetchFromBackend<AdminAnalyticsOverview>('/api/admin/analytics/overview');
  }

  static async getCitiesActivity(): Promise<CityActivity[]> {
    return this.fetchFromBackend<CityActivity[]>('/api/admin/analytics/cities');
  }

  static async getTopProperties(): Promise<TopProperty[]> {
    return this.fetchFromBackend<TopProperty[]>('/api/admin/analytics/top-properties');
  }

  static async getPropertyById(id: string): Promise<TopProperty> {
    return this.fetchFromBackend<TopProperty>(`/api/admin/analytics/properties/${id}`);
  }

  static async getPopularAmenities(): Promise<PopularAmenity[]> {
    return this.fetchFromBackend<PopularAmenity[]>('/api/admin/analytics/amenities');
  }

  static async deactivateProperty(id: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/admin/analytics/properties/${id}/deactivate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to deactivate property');
    }
  }

  static async deleteProperty(id: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/admin/analytics/properties/${id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete property');
    }
  }

  static async getMetricDetails(type: string): Promise<any[]> {
    return this.fetchFromBackend<any[]>(`/api/admin/analytics/metrics/${type}`);
  }
}
