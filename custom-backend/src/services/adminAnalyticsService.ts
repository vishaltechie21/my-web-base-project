import { supabase } from '../config/database.js';

export interface AnalyticsOverview {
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
}

export interface PopularAmenity {
  amenity: string;
  count: number;
}

export class AdminAnalyticsService {
  static async getOverview(): Promise<AnalyticsOverview> {
    try {
      // 1. Total Users (clients table)
      const { count: totalUsers, error: usersError } = await supabase
        .from('clients')
        .select('*', { count: 'exact', head: true });

      if (usersError) throw usersError;

      // 2. Total Sellers (clients table with role 'owner')
      const { count: totalSellers, error: sellersError } = await supabase
        .from('clients')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'owner');

      if (sellersError) throw sellersError;

      // 3. Properties Stats
      const { data: properties, error: propsError } = await supabase
        .from('properties')
        .select('views, saves, contact_requests, status');

      if (propsError) throw propsError;

      const totalProperties = properties.length;
      const totalActiveListings = properties.filter((p: any) => p.status === 'available').length;
      const totalViews = properties.reduce((sum: number, p: any) => sum + (p.views || 0), 0);
      const totalSaves = properties.reduce((sum: number, p: any) => sum + (p.saves || 0), 0);
      const totalContactRequests = properties.reduce((sum: number, p: any) => sum + (p.contact_requests || 0), 0);

      return {
        totalUsers: totalUsers || 0,
        totalSellers: totalSellers || 0,
        totalProperties,
        totalActiveListings,
        totalViews,
        totalSaves,
        totalContactRequests
      };
    } catch (error) {
      console.error('Error in getOverview:', error);
      throw error;
    }
  }

  static async getCitiesActivity(): Promise<CityActivity[]> {
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('location');

      if (error) throw error;

      const cityMap: Record<string, number> = {};
      data.forEach((p: any) => {
        const city = p.location || 'Unknown';
        cityMap[city] = (cityMap[city] || 0) + 1;
      });

      return Object.entries(cityMap)
        .map(([city, count]) => ({ city, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    } catch (error) {
      console.error('Error in getCitiesActivity:', error);
      throw error;
    }
  }

  static async getTopProperties(): Promise<TopProperty[]> {
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('id, title, views, location, price')
        .order('views', { ascending: false })
        .limit(10);

      if (error) throw error;

      return (data || []).map((p: any) => ({
        id: p.id,
        title: p.title,
        views: p.views || 0,
        location: p.location,
        price: p.price
      }));
    } catch (error) {
      console.error('Error in getTopProperties:', error);
      throw error;
    }
  }

  static async getPopularAmenities(): Promise<PopularAmenity[]> {
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('amenities');

      if (error) throw error;

      const amenityMap: Record<string, number> = {};
      data.forEach((p: any) => {
        if (p.amenities && Array.isArray(p.amenities)) {
          p.amenities.forEach((amenity: string) => {
            amenityMap[amenity] = (amenityMap[amenity] || 0) + 1;
          });
        }
      });

      return Object.entries(amenityMap)
        .map(([amenity, count]) => ({ amenity, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    } catch (error) {
      console.error('Error in getPopularAmenities:', error);
      throw error;
    }
  }
}
