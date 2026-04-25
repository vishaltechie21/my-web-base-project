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
  property_category?: string | null;
  listing_type?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  size_sqft?: number | null;
  description?: string | null;
  amenities?: string[] | null;
  images?: string[] | null;
  popularity_score?: number | null;
  admin_boost?: number | null;
  seller_name?: string | null;
  seller_image?: string | null;
  seller_id?: string | null;
  status?: string | null;
}

export interface PopularAmenity {
  amenity: string;
  count: number;
}

interface DbProperty {
  id: string;
  user_id?: string;
  title?: string;
  status?: string;
  views?: number;
  saves?: number;
  contact_requests?: number;
  location?: string;
  price?: number;
  property_category?: string;
  listing_type?: string;
  bedrooms?: number;
  bathrooms?: number;
  size_sqft?: number;
  description?: string;
  amenities?: string[] | null;
  images?: string[];
  popularity_score?: number;
  admin_boost?: number;
  created_at?: string;
}

export class AdminAnalyticsService {
  static async getOverview(): Promise<AnalyticsOverview> {
    try {
      // 1. Total Users (clients table)
      const { count: totalUsers, error: usersError } = await supabase
        .from('clients')
        .select('*', { count: 'exact', head: true });

      if (usersError) throw usersError;

      // 2. Total Sellers (clients table with roles that can post properties)
      // For ERP, 'owner' is the seller role.
      const { count: totalSellers, error: sellersError } = await supabase
        .from('clients')
        .select('*', { count: 'exact', head: true })
        .in('role', ['owner', 'agent', 'independent_agent', 'channel_partner']);

      if (sellersError) throw sellersError;

      // 3. Properties Stats
      const { data: properties, error: propsError } = await supabase
        .from('properties')
        .select('views, saves, contact_requests, status');

      if (propsError) throw propsError;

      const props = (properties || []) as DbProperty[];
      const totalProperties = props.length;
      // Active means available, active, or not set
      const totalActiveListings = props.filter((p) => 
        !p.status || p.status === 'available' || p.status === 'active'
      ).length;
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
      const { data: properties, error: propsError } = await supabase
        .from('properties')
        .select('*')
        .order('popularity_score', { ascending: false })
        .order('views', { ascending: false })
        .limit(10);

      if (propsError) throw propsError;

      const props = (properties || []) as DbProperty[];
      
      // Get unique seller IDs
      const sellerIds = [...new Set(props.map(p => p.user_id).filter(Boolean))];
      
      // Fetch seller names and images
      const sellerMap: Record<string, { name: string; image: string | null }> = {};
      if (sellerIds.length > 0) {
        const { data: sellers, error: sellersError } = await supabase
          .from('clients')
          .select('id, full_name, profile_image')
          .in('id', sellerIds);
        
        if (!sellersError && sellers) {
          sellers.forEach(s => {
            sellerMap[s.id] = { 
              name: s.full_name, 
              image: s.profile_image 
            };
          });
        }
      }

      return props.map((p) => {
        // Calculate score if it's 0 or null
        const views = p.views || 0;
        const saves = p.saves || 0;
        const contacts = p.contact_requests || 0;
        const boost = p.admin_boost || 0;
        const calculatedScore = (views * 1) + (saves * 5) + (contacts * 10) + boost;

        return {
          id: p.id,
          title: p.title || 'Untitled Property',
          views: views,
          location: p.location || 'Unknown Location',
          price: p.price || 0,
          property_category: p.property_category || null,
          listing_type: p.listing_type || null,
          bedrooms: p.bedrooms || null,
          bathrooms: p.bathrooms || null,
          size_sqft: p.size_sqft || null,
          description: p.description || null,
          amenities: Array.isArray(p.amenities) ? p.amenities : null,
          images: p.images || null,
          popularity_score: p.popularity_score || (calculatedScore as number),
          admin_boost: boost,
          seller_name: p.user_id ? (sellerMap[p.user_id]?.name || 'Anonymous Seller') : 'Anonymous Seller',
          seller_image: p.user_id ? (sellerMap[p.user_id]?.image || null) : null,
          seller_id: p.user_id || null,
          status: p.status || 'available'
        };
      });
    } catch (error) {
      console.error('Error in AdminAnalyticsService.getTopProperties:', error);
      throw error;
    }
  }

  static async getPropertyById(id: string): Promise<TopProperty | null> {
    try {
      const { data: p, error: propError } = await supabase
        .from('properties')
        .select('*')
        .eq('id', id)
        .single();

      if (propError) throw propError;
      if (!p) return null;

      // Fetch seller name and image
      let sellerName = 'Anonymous Seller';
      let sellerImage = null;
      const sellerId = p.user_id || null;
      if (p.user_id) {
        const { data: seller } = await supabase
          .from('clients')
          .select('full_name, profile_image')
          .eq('id', p.user_id)
          .single();
        if (seller) {
          sellerName = seller.full_name;
          sellerImage = seller.profile_image;
        }
      }

      const views = p.views || 0;
      const saves = p.saves || 0;
      const contacts = p.contact_requests || 0;
      const boost = p.admin_boost || 0;
      const calculatedScore = (views * 1) + (saves * 5) + (contacts * 10) + boost;

      return {
        id: p.id,
        title: p.title || 'Untitled Property',
        views: views,
        location: p.location || 'Unknown Location',
        price: p.price || 0,
        property_category: p.property_category || null,
        listing_type: p.listing_type || null,
        bedrooms: p.bedrooms || null,
        bathrooms: p.bathrooms || null,
        size_sqft: p.size_sqft || null,
        description: p.description || null,
        amenities: Array.isArray(p.amenities) ? p.amenities : null,
        images: p.images || null,
        popularity_score: p.popularity_score || (calculatedScore as number),
        admin_boost: boost,
        seller_name: sellerName,
        seller_image: sellerImage,
        seller_id: sellerId,
        status: p.status || 'available'
      };
    } catch (error) {
      console.error('Error in AdminAnalyticsService.getPropertyById:', error);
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
  static async deactivateProperty(id: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('properties')
        .update({ status: 'inactive' })
        .eq('id', id);

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error in AdminAnalyticsService.deactivateProperty:', error);
      throw error;
    }
  }

  static async deleteProperty(id: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('properties')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error in AdminAnalyticsService.deleteProperty:', error);
      throw error;
    }
  }

  static async getMetricDetails(metricType: string): Promise<unknown[]> {
    try {
      console.log(`📊 Fetching details for metric: ${metricType}`);
      switch (metricType) {
        case 'users': {
          const { data: users } = await supabase
            .from('clients')
            .select('*')
            .order('created_at', { ascending: false });
          return users || [];
        }

        case 'sellers': {
          const { data: sellers } = await supabase
            .from('clients')
            .select('*')
            .in('role', ['owner', 'agent', 'independent_agent', 'channel_partner'])
            .order('created_at', { ascending: false });
          return sellers || [];
        }

        case 'properties': {
          const { data: props } = await supabase
            .from('properties')
            .select('*')
            .order('created_at', { ascending: false });
          return props || [];
        }

        case 'active': {
          const { data: activeProps } = await supabase
            .from('properties')
            .select('*')
            .or('status.is.null,status.eq.available,status.eq.active')
            .order('created_at', { ascending: false });
          return activeProps || [];
        }

        case 'views': {
          const { data: viewedProps } = await supabase
            .from('properties')
            .select('*')
            .gt('views', 0)
            .order('views', { ascending: false });
          return viewedProps || [];
        }

        case 'saves': {
          const { data: savedProps } = await supabase
            .from('properties')
            .select('*')
            .gt('saves', 0)
            .order('saves', { ascending: false });
          return savedProps || [];
        }

        case 'contacts': {
          const { data: contactProps } = await supabase
            .from('properties')
            .select('*')
            .gt('contact_requests', 0)
            .order('contact_requests', { ascending: false });
          return contactProps || [];
        }

        default:
          return [];
      }
    } catch (error) {
      console.error('Error in AdminAnalyticsService.getMetricDetails:', error);
      throw error;
    }
  }
}
