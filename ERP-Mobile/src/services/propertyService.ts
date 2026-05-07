import { supabase } from '../config/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { Platform } from 'react-native';

let API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://unviolently-senatorial-annamae.ngrok-free.dev';

if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    API_URL = 'http://localhost:3002';
}

// Add ngrok bypass header to all requests
axios.defaults.headers.common['ngrok-skip-browser-warning'] = 'true';

export interface PropertyData {
    is_featured?: boolean;
    featured_priority?: number;
    featured_expiry?: string;
    admin_boost?: number;
    popularity_score?: number;
    views?: number;
    saves?: number;
    contact_requests?: number;
    property_amenities?: any[];
    calculated_score?: number;
    rec_score?: number;
    id?: string;
    user_id?: string;
    title: string;
    description?: string;
    property_category: string;
    listing_type: string;
    price: number;
    size_sqft?: number;
    bedrooms?: number;
    bathrooms?: number;
    location: string;
    amenities?: string[];
    possession_status?: string;
    images?: string[];
    status?: string;
    contact_number?: string;
    created_at?: string;
    updated_at?: string;

    // Rent specific
    security_deposit?: number;
    maintenance_charges?: number;
    maintenance_period?: string;
    agreement_duration?: string;
    notice_period?: string;
    is_negotiable?: boolean;
    preferred_tenants?: string[];

    // Lease specific
    lease_amount?: number;
    lease_payment_period?: string;
    lease_duration_years?: number;
    lock_in_period_months?: number;
    incremental_terms_percent?: number;
    possession_date?: string;
    maintenance_responsibility?: string;

    // Missing fields
    property_type?: string;
    furnishing_status?: string;
    floor_number?: string;
    total_floors?: string;
    parking?: string;
    facing?: string;
    suitable_for?: string;
    zoning_type?: string;
    land_width?: string;
    land_length?: string;
    landmark?: string;
    state?: string;
    pincode?: string;

    // Sold details
    sold_price?: number;
    sold_date?: string;
    sold_to_name?: string;
    sold_to_phone?: string;
    sale_notes?: string;
}

export const PropertyService = {
    async getUserId() {
        const sessionStr = await AsyncStorage.getItem('user_session');
        if (!sessionStr) throw new Error('User not authenticated');
        try {
            const session = JSON.parse(sessionStr);
            if (!session.user_id) throw new Error('Invalid session');
            return session.user_id;
        } catch {
            throw new Error('User not authenticated');
        }
    },

    async createProperty(property: Omit<PropertyData, 'id'>) {
        const userId = await this.getUserId();
        
        // Check limits before creation
        const limitCheck = await this.checkListingLimit(userId);
        if (!limitCheck.allowed) {
            throw new Error(limitCheck.reason || 'Listing limit reached. Please upgrade your plan.');
        }
        
        try {
            const response = await fetch(`${API_URL}/api/properties`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'ngrok-skip-browser-warning': 'true'
                },
                body: JSON.stringify({
                    ...property,
                    user_id: userId
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `Failed to create property with status ${response.status}`);
            }

            const resData = await response.json();
            if (resData.success) {
                return resData.data as PropertyData;
            }
            throw new Error(resData.error || 'Failed to create property');
        } catch (error: any) {
            console.error('❌ [Backend] Create property error:', error.message);
            throw new Error(error.message);
        }
    },

    async incrementView(propertyId: string) {
        try {
            const { data } = await supabase.from('properties').select('views').eq('id', propertyId).single();
            if (data) {
                await supabase.from('properties').update({ views: (data.views || 0) + 1 }).eq('id', propertyId);
            }
        } catch (e) {
            console.error('Increment view error:', e);
        }
    },

    async getFeaturedProperties() {
        try {
            const response = await fetch(`${API_URL}/api/properties/featured`, {
                headers: { 'ngrok-skip-browser-warning': 'true' }
            });
            const resData = await response.json();
            if (resData.success) {
                return resData.data as PropertyData[];
            }
            return [];
        } catch (error: any) {
            console.error('Error fetching featured properties:', error.message);
            return [];
        }
    },

    async getRecommendedProperties(prefs?: { city?: string, min_budget?: number, max_budget?: number, preferred_type?: string, preferred_bedrooms?: number }) {
        try {
            const response = await fetch(`${API_URL}/api/properties/recommended`, {
                headers: { 'ngrok-skip-browser-warning': 'true' }
            });
            const resData = await response.json();
            if (resData.success) {
                let data = resData.data as PropertyData[];
                
                if (prefs) {
                    if (prefs.city) data = data.filter(p => p.location.toLowerCase().includes(prefs.city!.toLowerCase()));
                    if (prefs.min_budget) data = data.filter(p => p.price >= prefs.min_budget!);
                    if (prefs.max_budget) data = data.filter(p => p.price <= prefs.max_budget!);
                }
                
                return data;
            }
            return [];
        } catch (error: any) {
            console.error('Error fetching recommended properties:', error.message);
            return [];
        }
    },

    async getProperties() {
        try {
            console.log('🔗 [Backend] Fetching properties from:', `${API_URL}/api/properties`);
            const response = await fetch(`${API_URL}/api/properties`, {
                method: 'GET',
                headers: {
                    'Accept': 'application/json',
                    'ngrok-skip-browser-warning': 'true'
                }
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `Failed to fetch properties with status ${response.status}`);
            }

            const resData = await response.json();
            if (resData.success) {
                return resData.data as PropertyData[];
            }
            throw new Error(resData.error || 'Failed to fetch properties');
        } catch (error: any) {
            console.error('❌ [Backend] Get properties error:', error.message);
            throw new Error(error.message);
        }
    },

    async getMyProperties() {
        const userId = await this.getUserId();

        const { data, error } = await supabase
            .from('properties')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

        if (error) throw new Error(error.message);
        return data as PropertyData[];
    },

    async savePropertyLocal(property: PropertyData) {
        try {
            const savedStr = await AsyncStorage.getItem('saved_properties');
            const saved: PropertyData[] = savedStr ? JSON.parse(savedStr) : [];
            if (!saved.some(p => p.id === property.id)) {
                saved.push(property);
                await AsyncStorage.setItem('saved_properties', JSON.stringify(saved));
            }
        } catch (e) {
            console.error('Error saving property', e);
        }
    },

    async removeSavedPropertyLocal(propertyId: string) {
        try {
            const savedStr = await AsyncStorage.getItem('saved_properties');
            if (savedStr) {
                const saved: PropertyData[] = JSON.parse(savedStr);
                const filtered = saved.filter(p => p.id !== propertyId);
                await AsyncStorage.setItem('saved_properties', JSON.stringify(filtered));
            }
        } catch (e) {
            console.error('Error removing saved property', e);
        }
    },

    async getSavedPropertiesLocal(): Promise<PropertyData[]> {
        try {
            const savedStr = await AsyncStorage.getItem('saved_properties');
            return savedStr ? JSON.parse(savedStr) : [];
        } catch (e) {
            console.error('Error getting saved properties', e);
            return [];
        }
    },
    
    async isPropertySavedLocal(propertyId: string): Promise<boolean> {
        try {
            if (!propertyId) return false;
            const savedStr = await AsyncStorage.getItem('saved_properties');
            if (!savedStr) return false;
            const saved: PropertyData[] = JSON.parse(savedStr);
            return saved.some(p => p.id === propertyId);
        } catch {
            return false;
        }
    },

    async updateProperty(id: string, updates: Partial<PropertyData>) {
        try {
            const response = await fetch(`${API_URL}/api/properties/${id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'ngrok-skip-browser-warning': 'true'
                },
                body: JSON.stringify(updates)
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `Failed to update property`);
            }

            const resData = await response.json();
            return resData.data;
        } catch (error: any) {
            console.error('❌ [Backend] Update property error:', error.message);
            throw error;
        }
    },

    async deleteProperty(id: string) {
        try {
            const response = await fetch(`${API_URL}/api/properties/${id}`, {
                method: 'DELETE',
                headers: {
                    'ngrok-skip-browser-warning': 'true'
                }
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `Failed to delete property`);
            }

            const resData = await response.json();
            return resData.success;
        } catch (error: any) {
            console.error('❌ [Backend] Delete property error:', error.message);
            throw error;
        }
    },

    async checkListingLimit(userId: string): Promise<{ allowed: boolean; reason?: string; code?: 'LIMIT_REACHED' | 'SUBSCRIPTION_REQUIRED' | 'EXPIRED' }> {
        try {
            // 1. Get current active listings
            const { count: activeCount } = await supabase
                .from('properties')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', userId)
                .in('status', ['available', 'active']);

            // 2. Get sold listings count
            const { count: soldCount } = await supabase
                .from('properties')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', userId)
                .eq('status', 'sold');

            // 3. Get active subscription
            const { data: sub } = await supabase
                .from('user_subscriptions')
                .select('*, plan:subscription_plans(*)')
                .eq('user_id', userId)
                .eq('status', 'active')
                .single();

            const planLimit = sub?.plan?.max_active_listings || 1; // Default 1 for free tier
            
            // Rule 3: If 3 products sold, must have paid plan
            if ((soldCount || 0) >= 3 && (!sub || sub.plan.price === 0)) {
                return { 
                    allowed: false, 
                    reason: 'You have sold 3 properties. A professional subscription is now required to continue listing.',
                    code: 'SUBSCRIPTION_REQUIRED'
                };
            }

            // Rule 1 & 2: First property free, others need plan
            if ((activeCount || 0) >= planLimit) {
                return { 
                    allowed: false, 
                    reason: planLimit === 1 
                        ? 'You have reached your free listing limit. Please upgrade or deactivate an existing property.'
                        : `Your current plan limit of ${planLimit} active listings has been reached.`,
                    code: 'LIMIT_REACHED'
                };
            }

            // Check expiry
            if (sub && sub.end_date && new Date(sub.end_date) < new Date()) {
                return {
                    allowed: false,
                    reason: 'Your subscription has expired. Please renew to continue.',
                    code: 'EXPIRED'
                };
            }

            return { allowed: true };
        } catch (error) {
            console.error('Check limit error:', error);
            return { allowed: true }; // Fallback to allow if check fails (avoid blocking user unfairly)
        }
    },

    async getSubscriptionPlans() {
        const { data, error } = await supabase
            .from('subscription_plans')
            .select('*')
            .eq('status', 'active')
            .order('price', { ascending: true });
        if (error) throw error;
        return data;
    },

    async getActiveSubscription(userId: string) {
        const { data, error } = await supabase
            .from('user_subscriptions')
            .select('*, plan:subscription_plans(*)')
            .eq('user_id', userId)
            .eq('status', 'active')
            .maybeSingle();
        if (error && error.code !== 'PGRST116') throw error;
        return data;
    }
};
