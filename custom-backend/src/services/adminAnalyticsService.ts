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

interface DbProperty {
  id?: string;
  status?: string;
  views?: number;
  saves?: number;
  contact_requests?: number;
  location?: string;
  amenities?: string[] | null;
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

      const props = (properties || []) as DbProperty[];
      const totalProperties = props.length;
      const totalActiveListings = props.filter((p) => p.status === 'available').length;
      const totalViews = props.reduce((sum: number, p) => sum + (p.views || 0), 0);
      const totalSaves = props.reduce((sum: number, p) => sum + (p.saves || 0), 0);
      const totalContactRequests = props.reduce((sum: number, p) => sum + (p.contact_requests || 0), 0);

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
      console.error('Error in AdminAnalyticsService.getOverview:', error);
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
      const props = (data || []) as DbProperty[];
      props.forEach((p) => {
        const city = p.location || 'Unknown';
        cityMap[city] = (cityMap[city] || 0) + 1;
      });

      return Object.entries(cityMap)
        .map(([city, count]) => ({ city, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    } catch (error) {
      console.error('Error in AdminAnalyticsService.getCitiesActivity:', error);
      throw error;
    }
  }

  static async getTopProperties(): Promise<TopProperty[]> {
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .order('popularity_score', { ascending: false })
        .order('views', { ascending: false })
        .limit(10);

      if (error) throw error;

      return (data || []).map((p) => ({
        id: p.id,
        title: p.title,
        views: p.views || 0,
        location: p.location,
        price: p.price,
        property_category: p.property_category,
        listing_type: p.listing_type,
        bedrooms: p.bedrooms,
        bathrooms: p.bathrooms,
        size_sqft: p.size_sqft,
        description: p.description,
        amenities: p.amenities,
        images: p.images,
        popularity_score: p.popularity_score,
        admin_boost: p.admin_boost
      }));
    } catch (error) {
      console.error('Error in AdminAnalyticsService.getTopProperties:', error);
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
      const props = (data || []) as DbProperty[];
      props.forEach((p) => {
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
      console.error('Error in AdminAnalyticsService.getPopularAmenities:', error);
      throw error;
    }
  }
}
