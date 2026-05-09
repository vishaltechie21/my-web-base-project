import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabase';
import type { CrmUserProfile } from '../types/user';
import { verifyPassword } from '../utils/hash';
import { signInWithGoogle, signOutFromGoogle } from '../services/googleSignIn';

const USER_SESSION_KEY = 'user_session';
const SESSION_EXPIRY_DAYS = 30; // 30 days session validity

export function useAuth() {
  const [user, setUser] = useState<CrmUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUserSession();
  }, []);

  const loadUserSession = async () => {
    try {
      console.log('[Backend] Checking connection to Supabase...');
      const { error: connectionError } = await supabase.from('users').select('count', { count: 'exact', head: true });

      if (connectionError) {
        console.error('[Backend] Connection failed:', connectionError.message);
      } else {
        console.log('[Backend] Connection successful! Database is reachable.');
      }

      console.log('[Session] Loading session...');
      const sessionData = await AsyncStorage.getItem(USER_SESSION_KEY);
      console.log('[Session] Session data found:', !!sessionData);

      if (sessionData) {
        const session = JSON.parse(sessionData);
        console.log('[Session] Parsed session:', { user_id: session.user_id, expiry: session.expiry });

        // Check if session has expiry field (for backwards compatibility)
        if (!session.expiry) {
          console.log('[Session] Old session format, keeping user logged in');
          // For old sessions without expiry, just fetch user data
          let { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', session.user_id)
            .single();

          if (error || !data) {
            const clientLookup = await supabase
              .from('clients')
              .select('*')
              .eq('id', session.user_id)
              .single();
            data = clientLookup.data;
            error = clientLookup.error as any;
          }

          if (!error && data) {
            const userProfile = { ...data } as CrmUserProfile;
            if ((data as any).full_name && !userProfile.name) userProfile.name = (data as any).full_name;
            if ((data as any).preferred_city && !userProfile.city) userProfile.city = (data as any).preferred_city;
            if ((data as any).budget_range && !userProfile.budget) userProfile.budget = (data as any).budget_range;
            if (userProfile.status === 'active' && (userProfile.is_approved === true || userProfile.role === 'owner' || userProfile.role === 'buyer')) {
              setUser(userProfile);
              console.log('[Session] User loaded successfully');
            } else {
              console.log('[Session] User is not active or not approved:', { status: userProfile.status, is_approved: userProfile.is_approved, role: userProfile.role });
              await AsyncStorage.removeItem(USER_SESSION_KEY);
            }
          } else {
            console.error('[Session] Error fetching user:', error);
            await AsyncStorage.removeItem(USER_SESSION_KEY);
          }
          setLoading(false);
          return;
        }

        // Check if session is expired
        const expiryDate = new Date(session.expiry);
        const now = new Date();

        if (now > expiryDate) {
          console.log('[Session] Session expired, clearing...');
          await AsyncStorage.removeItem(USER_SESSION_KEY);
          setLoading(false);
          return;
        }

        console.log('[Session] Session valid, fetching user data...');
        // Fetch user profile from database
        let { data, error } = await supabase
          .from('users')
          .select('*')
          .eq('id', session.user_id)
          .single();

        if (error || !data) {
          const clientLookup = await supabase
            .from('clients')
            .select('*')
            .eq('id', session.user_id)
            .single();
          data = clientLookup.data;
          error = clientLookup.error as any;
        }

        if (!error && data) {
          const userProfile = { ...data } as CrmUserProfile;
          if ((data as any).full_name && !userProfile.name) userProfile.name = (data as any).full_name;
          if ((data as any).preferred_city && !userProfile.city) userProfile.city = (data as any).preferred_city;
          if ((data as any).budget_range && !userProfile.budget) userProfile.budget = (data as any).budget_range;
          if (userProfile.status === 'active' && (userProfile.is_approved === true || userProfile.role === 'owner' || userProfile.role === 'buyer')) {
            setUser(userProfile);
            console.log('[Session] User loaded successfully:', data.email);
          } else {
            console.log('[Session] User is not active or not approved:', { status: userProfile.status, is_approved: userProfile.is_approved, role: userProfile.role });
            await AsyncStorage.removeItem(USER_SESSION_KEY);
          }
        } else {
          // If user not found or error, clear session
          console.error('[Session] Error fetching user:', error);
          await AsyncStorage.removeItem(USER_SESSION_KEY);
        }
      } else {
        console.log('[Session] No session found');
      }
    } catch (error) {
      console.error('[Session] Error loading user session:', error);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    try {
      console.log('[ERP Login] Attempting login for:', email);

      // First, fetch user by email without role restriction to debug
      let { data: allUsers, error: allUsersError } = await supabase
        .from('users')
        .select('*')
        .eq('email', email);

      if (!allUsers || allUsers.length === 0) {
        const { data: clientUsers, error: clientError } = await supabase
          .from('clients')
          .select('*')
          .eq('email', email);
        allUsers = clientUsers;
        allUsersError = clientError as any;
      }

      console.log('[ERP Login] User lookup result:', {
        found: allUsers?.length || 0,
        error: allUsersError?.message,
        users: allUsers?.map(u => ({ id: u.id, email: u.email, role: u.role, status: u.status }))
      });

      // Now fetch with proper role restriction
      let { data: users, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .in('role', ['channel_partner', 'independent_agent', 'agent'])
        .limit(1);

      if (!users || users.length === 0) {
        const clientLookup = await supabase
          .from('clients')
          .select('*')
          .eq('email', email)
          .in('role', ['owner', 'buyer'])
          .limit(1);
        users = clientLookup.data;
        error = clientLookup.error as any;
      }

      console.log('[ERP Login] Filtered user result:', {
        found: users?.length || 0,
        error: error?.message
      });

      // If there's an error and it's not simply "Row not found", throw it
      if (error && error.code !== 'PGRST116' && (!users || users.length === 0)) {
        console.error('[ERP Login] Database error:', error);
        throw new Error('Database error: ' + error.message);
      }

      if (!users || users.length === 0) {
        // Check if user exists but with wrong role
        if (allUsers && allUsers.length > 0) {
          const userRole = allUsers[0].role;
          console.log('[ERP Login] User found but not eligible. Role:', userRole);
          throw new Error(`Access denied. Your role (${userRole}) is not authorized for ERP. Only channel partners, agents, independent agents, owners, and buyers can login.`);
        }
        throw new Error('Invalid email or password.');
      }

      const userData = users[0];
      const user = { ...userData } as CrmUserProfile;
      if ((userData as any).full_name && !user.name) user.name = (userData as any).full_name;
      if ((userData as any).preferred_city && !user.city) user.city = (userData as any).preferred_city;
      if ((userData as any).budget_range && !user.budget) user.budget = (userData as any).budget_range;

      // Check account approval
      if (user.is_approved === false && user.role !== 'owner' && user.role !== 'buyer') {
        throw new Error('Your account is pending admin approval. Please wait for approval before logging in.');
      }

      if (user.status !== 'active') {
        throw new Error(`Your account is ${user.status}. Please contact administrator.`);
      }

      // Verify password
      if (!user.password_hash) {
        console.error('[ERP Login] No password hash found for user');
        throw new Error('Account not properly configured. Please contact administrator.');
      }

      console.log('[ERP Login] Verifying password...');
      const isPasswordValid = await verifyPassword(password, user.password_hash);
      console.log('[ERP Login] Password valid:', isPasswordValid);

      if (!isPasswordValid) {
        throw new Error('Invalid email or password.');
      }

      console.log('[ERP Login] Login successful! User profile from "users" table:');
      console.log(JSON.stringify(user, null, 2));

      // Store session with expiry
      const now = new Date();
      const expiry = new Date(now.getTime() + (SESSION_EXPIRY_DAYS * 24 * 60 * 60 * 1000));

      const session = {
        user_id: user.id,
        email: user.email,
        timestamp: now.toISOString(),
        expiry: expiry.toISOString(),
      };

      await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(session));
      setUser(user);

      console.log('[ERP Login] Login successful!');
      return user;
    } catch (error) {
      console.error('[ERP Login] Login error:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await AsyncStorage.removeItem(USER_SESSION_KEY);

      // Sign out from Google if user was signed in with Google
      try {
        await signOutFromGoogle();
      } catch (googleError) {
        // Ignore Google sign-out errors (user might not have been signed in with Google)
        console.log('[Logout] Google sign-out skipped:', googleError);
      }

      setUser(null);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const loginWithGoogle = async () => {
    try {
      console.log('[Google Login] Starting Google Sign-In...');

      // Sign in with Google
      const googleUser = await signInWithGoogle();
      console.log('[Google Login] Google sign-in successful:', googleUser.user.email);

      // Check if user exists in database
      let { data: users, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', googleUser.user.email)
        .in('role', ['channel_partner', 'independent_agent', 'agent'])
        .limit(1);

      if (!users || users.length === 0) {
        const clientLookup = await supabase
          .from('clients')
          .select('*')
          .eq('email', googleUser.user.email)
          .in('role', ['owner', 'buyer'])
          .limit(1);
        users = clientLookup.data;
        error = clientLookup.error as any;
      }

      if (error && error.code !== 'PGRST116' && (!users || users.length === 0)) {
        console.error('[Google Login] Database error:', error);
        throw new Error('Database error: ' + error.message);
      }

      if (!users || users.length === 0) {
        throw new Error('No account found with this Google email. Please register first or use a different email.');
      }

      const userData = users[0];
      const user = { ...userData } as CrmUserProfile;
      if ((userData as any).full_name && !user.name) user.name = (userData as any).full_name;
      if ((userData as any).preferred_city && !user.city) user.city = (userData as any).preferred_city;
      if ((userData as any).budget_range && !user.budget) user.budget = (userData as any).budget_range;

      // Check account approval
      if (user.is_approved === false && user.role !== 'owner' && user.role !== 'buyer') {
        throw new Error('Your account is pending admin approval. Please wait for approval before logging in.');
      }

      if (user.status !== 'active') {
        throw new Error(`Your account is ${user.status}. Please contact administrator.`);
      }

      console.log('[Google Login] User found and validated:', user.email);

      // Store session with expiry
      const now = new Date();
      const expiry = new Date(now.getTime() + (SESSION_EXPIRY_DAYS * 24 * 60 * 60 * 1000));

      const session = {
        user_id: user.id,
        email: user.email,
        timestamp: now.toISOString(),
        expiry: expiry.toISOString(),
        google_id: googleUser.user.id, // Store Google ID for reference
      };

      await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(session));
      setUser(user);

      console.log('[Google Login] Login successful!');
      return user;
    } catch (error) {
      console.error('[Google Login] Error:', error);
      throw error;
    }
  };

  const refreshUser = async () => {
    if (!user?.id) return;

    try {
      let { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error || !data) {
        const clientLookup = await supabase
          .from('clients')
          .select('*')
          .eq('id', user.id)
          .single();
        data = clientLookup.data;
      }

      if (data) {
        const userProfile = { ...data } as CrmUserProfile;
        // Map clients fields
        if ((data as any).full_name && !userProfile.name) userProfile.name = (data as any).full_name;
        if ((data as any).preferred_city && !userProfile.city) userProfile.city = (data as any).preferred_city;
        if ((data as any).budget_range && !userProfile.budget) userProfile.budget = (data as any).budget_range;
        setUser(userProfile);
        return userProfile;
      }
    } catch (e) {
      console.error('Refresh user error:', e);
    }
  };

  const updateUser = (userData: Partial<CrmUserProfile>) => {
    setUser(prev => {
      if (!prev) return null;
      return { ...prev, ...userData };
    });
  };

  return {
    user,
    loading,
    login,
    loginWithGoogle,
    logout,
    refreshUser,
    updateUser,
  };
}

