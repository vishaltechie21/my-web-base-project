import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import apiClient from '../api/client';
import { UserProfile, AuthResponse } from '../types';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  login: (userData: UserProfile, token: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: true,
  
  login: async (userData, token) => {
    await SecureStore.setItemAsync('userToken', token);
    set({ user: userData, token, isLoading: false });
  },
  
  logout: async () => {
    await SecureStore.deleteItemAsync('userToken');
    set({ user: null, token: null, isLoading: false });
  },
  
  checkAuth: async () => {
    try {
      const token = await SecureStore.getItemAsync('userToken');
      if (!token) {
        set({ isLoading: false });
        return;
      }
      
      // Fetch user profile to verify token
      const response = await apiClient.get('/auth/me');
      set({ 
        user: response.data.user, 
        token, 
        isLoading: false 
      });
    } catch (error) {
      console.error('CheckAuth failed:', error);
      await SecureStore.deleteItemAsync('userToken');
      set({ user: null, token: null, isLoading: false });
    }
  },
}));
