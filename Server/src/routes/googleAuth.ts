import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { verifyGoogleIdToken } from '../services/googleAuthVerification.js';
import { supabase } from '../config/database.js';
import { getDeviceInfo, getLocationFromIp, getClientIp, isPrivateIp, cleanIpPrefix, getCountryName } from '../utils/sessionUtils.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-default-secret-change-me-in-production';

/**
 * POST /api/auth/google/verify
 * Verify Google ID Token and login/signup user
 */
router.post('/verify', async (req: Request, res: Response) => {
  try {
    const { idToken, email, name, googleId, role } = req.body;

    console.log('🔵 [Google Auth API] Received verification request');
    console.log('📧 [Google Auth API] Email:', email);
    console.log('👤 [Google Auth API] Name:', name);
    console.log('🆔 [Google Auth API] Google ID:', googleId);
    console.log('🔐 [Google Auth API] ID Token received:', !!idToken);
    console.log('🔐 [Google Auth API] ID Token length:', idToken?.length);
    console.log('🔐 [Google Auth API] ID Token (first 100 chars):', idToken?.substring(0, 100) + '...');
    console.log('🔐 [Google Auth API] FULL ID TOKEN RECEIVED FROM FRONTEND:', idToken);
    console.log('👥 [Google Auth API] Requested role:', role || 'default (buyer)');

    if (!idToken || !email) {
      console.error('❌ [Google Auth API] Missing required fields');
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: idToken and email',
      });
    }

    console.log('🔵 [Google Auth API] Step 1: Verifying token for:', email);

    // Step 1: Verify the Google ID Token
    const tokenInfo = await verifyGoogleIdToken(idToken);

    console.log('✅ [Google Auth API] Step 1 Complete: Token verified');
    console.log('📧 [Google Auth API] Token email:', tokenInfo.email);
    console.log('👤 [Google Auth API] Token name:', tokenInfo.name);
    console.log('🆔 [Google Auth API] Token sub (Google ID):', tokenInfo.sub || tokenInfo.user_id);

    // Step 2: Verify email matches
    if (tokenInfo.email !== email) {
      console.error('❌ [Google Auth API] Email mismatch!');
      console.error('   Expected:', email);
      console.error('   Got:', tokenInfo.email);
      return res.status(401).json({
        success: false,
        message: 'Email mismatch - security violation',
      });
    }

    console.log('✅ [Google Auth API] Email verified');
    console.log('✅ [Google Auth API] Token verified successfully');

    // Step 3: Check if user exists in database
    console.log('🔵 [Google Auth API] Step 2: Checking if user exists in database...');
    console.log('🔍 [Google Auth API] Querying users table with email:', email);

    const { data: users, error: queryError } = await supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .limit(1);

    // CRITICAL: Check for database errors first
    if (queryError) {
      console.error('❌ [Google Auth API] Database query error:', queryError);
      console.error('❌ [Google Auth API] Error code:', queryError.code);
      console.error('❌ [Google Auth API] Error message:', queryError.message);
      console.error('❌ [Google Auth API] Error details:', JSON.stringify(queryError, null, 2));
      return res.status(500).json({
        success: false,
        message: 'Database error while checking user existence',
        error: queryError.message,
      });
    }

    // Log query results for debugging
    console.log('📊 [Google Auth API] Query result - users:', users);
    console.log('📊 [Google Auth API] Query result - type:', typeof users);
    console.log('📊 [Google Auth API] Query result - is array:', Array.isArray(users));
    console.log('📊 [Google Auth API] Query result - length:', users?.length);
    console.log('📊 [Google Auth API] Query result - first user:', users?.[0] ? 'EXISTS' : 'NULL');

    let user;
    let isNewUser = true; // Default to NEW USER (safer assumption)

    // Check if user exists
    if (users && Array.isArray(users) && users.length > 0) {
      // User exists - login
      user = users[0];

      // CRITICAL: Check if user has completed onboarding
      const hasCompletedOnboarding = user.onboarding_status === 'completed';

      console.log('✅ [Google Auth API] EXISTING USER FOUND');
      console.log('📊 [Google Auth API] User exists in database');
      console.log('📊 [Google Auth API] Onboarding status:', user.onboarding_status);
      console.log('📊 [Google Auth API] Has completed onboarding:', hasCompletedOnboarding);

      // If user hasn't completed onboarding, treat as NEW USER
      if (!hasCompletedOnboarding) {
        isNewUser = true; // Force onboarding
        console.log('⚠️ [Google Auth API] User exists but onboarding NOT completed');
        console.log('🔄 [Google Auth API] Treating as NEW USER - will redirect to onboarding');
      } else {
        isNewUser = false; // Allow login
        console.log('✅ [Google Auth API] User has completed onboarding - allowing login');
      }
      console.log('✅ [Google Auth API] User exists, logging in');
      console.log('📊 [Google Auth API] User ID:', user.id);
      console.log('📊 [Google Auth API] User role:', user.role);
      console.log('📊 [Google Auth API] Current google_id:', user.google_id);
      console.log('📊 [Google Auth API] Current email_verified:', user.email_verified);

      // Update user with Google ID and email verification if missing
      if (!user.google_id || !user.email_verified) {
        console.log('🔄 [Google Auth API] Updating user with Google ID and email verification...');
        const updateData: Record<string, unknown> = {};

        if (!user.google_id) {
          updateData.google_id = tokenInfo.sub || tokenInfo.user_id || googleId;
        }

        if (!user.email_verified) {
          updateData.email_verified = tokenInfo.email_verified || true;
        }

        if (!user.auth_provider) {
          updateData.auth_provider = 'google';
        }

        const { data: updatedUser, error: updateError } = await supabase
          .from('users')
          .update(updateData)
          .eq('id', user.id)
          .select()
          .single();

        if (updateError) {
          console.error('❌ [Google Auth API] Error updating user:', updateError);
        } else {
          user = updatedUser;
          console.log('✅ [Google Auth API] User updated successfully');
          console.log('📊 [Google Auth API] New google_id:', user.google_id);
          console.log('📊 [Google Auth API] New email_verified:', user.email_verified);
        }
      }
    } else {
      // User doesn't exist - create new user
      console.log('🆕 [Google Auth API] NEW USER DETECTED');
      console.log('📊 [Google Auth API] User does NOT exist in database');
      console.log('📊 [Google Auth API] users value:', users);
      console.log('📊 [Google Auth API] users is null:', users === null);
      console.log('📊 [Google Auth API] users is undefined:', users === undefined);
      console.log('📊 [Google Auth API] users is empty array:', Array.isArray(users) && users.length === 0);
      console.log('🔵 [Google Auth API] Step 3: Creating new user...');

      // Determine role - map to valid crm_role enum values based on signup form
      let userRole = role || 'user'; // default to 'user'

      // Map signup form roles to database enum values
      const roleMapping: { [key: string]: string } = {
        // Affiliate signup forms
        'independent_agent': 'independent_agent',
        'independentagent': 'independent_agent',
        'channel_partner': 'channel_partner',
        'channelpartner': 'channel_partner',

        // Buyer/Seller forms - map to 'user'
        'buyer': 'user',
        'seller': 'user',
        'owner': 'user',
        'customer': 'user',
        'client': 'user',

        // Other common mappings
        'agent': 'agent',
        'manager': 'manager',
        'admin': 'administrator',
        'administrator': 'administrator',
      };

      // Convert to lowercase and check mapping
      const roleLower = userRole.toLowerCase().replace(/[_\s-]/g, '');
      if (roleMapping[roleLower]) {
        userRole = roleMapping[roleLower];
      } else if (roleMapping[userRole.toLowerCase()]) {
        userRole = roleMapping[userRole.toLowerCase()];
      }

      // Validate role is in enum
      const validRoles = ['administrator', 'agent', 'channel_partner', 'hr', 'independent_agent',
        'manager', 'organization', 'other', 'sub_admin', 'super_admin', 'user'];

      if (!validRoles.includes(userRole)) {
        console.log('⚠️ [Google Auth API] Invalid role:', userRole, '- defaulting to "user"');
        userRole = 'user';
      }

      console.log('📋 [Google Auth API] Table: users');
      console.log('👥 [Google Auth API] Requested role:', role);
      console.log('👥 [Google Auth API] Mapped role:', userRole);

      const userData = {
        email: tokenInfo.email,
        name: tokenInfo.name || name || 'Google User',
        google_id: tokenInfo.sub || tokenInfo.user_id || googleId,
        email_verified: tokenInfo.email_verified || true,
        auth_provider: 'google',
        status: 'active',
        // Set is_approved based on role - false for channel_partner and independent_agent
        is_approved: (userRole === 'channel_partner' || userRole === 'independent_agent') ? false : true,
        role: userRole,
        password_hash: Math.random().toString(36).slice(-15),
        onboarding_status: 'pending', // Mark as incomplete - user must complete onboarding
        created_at: new Date().toISOString(),
      };

      console.log('📝 [Google Auth API] Creating user with data:', {
        email: userData.email,
        name: userData.name,
        google_id: userData.google_id,
        email_verified: userData.email_verified,
        role: userData.role,
        is_approved: userData.is_approved,
      });

      const { data: newUser, error: createError } = await supabase
        .from('users')
        .insert([userData])
        .select()
        .single();

      if (createError) {
        console.error('❌ [Google Auth API] Error creating user:', createError);
        console.error('❌ [Google Auth API] Error code:', createError.code);
        console.error('❌ [Google Auth API] Error message:', createError.message);
        console.error('❌ [Google Auth API] Error details:', JSON.stringify(createError, null, 2));

        // Check for duplicate email
        if (createError.code === '23505') {
          console.error('❌ [Google Auth API] Duplicate email error');
          return res.status(409).json({
            success: false,
            message: 'An account with this email already exists. Please login instead.',
          });
        }

        return res.status(500).json({
          success: false,
          message: `Failed to create user account: ${createError.message}`,
          error: createError.message,
        });
      }

      user = newUser;
      isNewUser = true; // Mark as new user
      console.log('✅ [Google Auth API] User created successfully in users table');
      console.log('📊 [Google Auth API] New User ID:', user.id);
      console.log('🆕 [Google Auth API] This is a NEW USER');
    }

    // Step 4: Generate JWT and Create Session
    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organization_id
      },
      JWT_SECRET,
      { expiresIn: (process.env.JWT_EXPIRES_IN as any) || '7d' }
    );

    // Create user session record
    const userAgent = req.headers['user-agent'] || '';
    const { browser, device, os } = getDeviceInfo(userAgent);
    
    // Robust IP detection using sessionUtils
    // Prioritize client-provided IP if server-detected IP is private (local testing)
    let ipAddress = getClientIp(req);
    const providedIp = req.body.clientIp ? cleanIpPrefix(req.body.clientIp) : null;
    
    if (providedIp && isPrivateIp(ipAddress)) {
      ipAddress = providedIp;
    }
    
    // Get location details, prioritizing client-provided city and country
    const geoLoc = getLocationFromIp(ipAddress);
    const city = req.body.clientCity || geoLoc.city;
    const country = req.body.clientCountry 
      ? (req.body.clientCountry.length === 2 ? getCountryName(req.body.clientCountry) : req.body.clientCountry)
      : geoLoc.country;

    let sessionId: string | null = null;
    try {
      const { data: sessionData } = await supabase
        .from('user_sessions')
        .insert({
          user_id: user.id,
          session_token: token,
          ip_address: ipAddress,
          browser,
          device,
          os,
          location_city: city,
          location_country: country,
          user_agent: userAgent,
          is_active: true,
          login_at: new Date().toISOString()
        })
        .select('id')
        .single();
      
      if (sessionData) {
        sessionId = sessionData.id;
      }
    } catch (sessionError) {
      console.log('⚠️ [Google Auth] Could not create session record:', sessionError instanceof Error ? sessionError.message : 'Unknown error');
    }

    // Step 5: Return success
    console.log('✅ [Google Auth API] Step 5: Returning success response');
    console.log('🎉 [Google Auth API] AUTHENTICATION COMPLETE');
    console.log('📊 [Google Auth API] User approval status:', user.is_approved);
    console.log('📊 [Google Auth API] Is new user:', isNewUser);

    // Check if user needs approval
    const needsApproval = (user.role === 'channel_partner' || user.role === 'independent_agent') && !user.is_approved;

    return res.status(200).json({
      success: true,
      token,
      sessionId,
      message: needsApproval
        ? 'Account created successfully. Please wait for admin approval before logging in.'
        : isNewUser
          ? 'New account created successfully. Please complete your profile.'
          : 'Authentication successful',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        is_approved: user.is_approved,
        onboarding_status: user.onboarding_status,
        google_id: user.google_id,
        permissions: user.permissions || null,
        features: user.features || null,
        parent_id: user.parent_id || null,
        organization_id: user.organization_id || null,
        organization_token: user.organization_token || null,
        phone: user.phone || null,
        created_at: user.created_at,
        updated_at: user.updated_at,
      },
      verified: true,
      isNewUser: isNewUser, // Add explicit flag
      needsApproval: needsApproval,
    });
  } catch (error) {
    console.error('❌ [Google Auth API] AUTHENTICATION FAILED:', error);
    console.error('❌ [Google Auth API] Error type:', error instanceof Error ? error.constructor.name : typeof error);
    console.error('❌ [Google Auth API] Error message:', error instanceof Error ? error.message : String(error));

    return res.status(401).json({
      success: false,
      message: error instanceof Error ? error.message : 'Authentication failed',
    });
  }
});

/**
 * POST /api/auth/google/logout
 * Logout user (optional - mainly for cleanup)
 */
router.post('/logout', async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;

    console.log('[Google Auth API] Logout for user:', userId);

    // Add any cleanup logic here (e.g., invalidate tokens)

    return res.status(200).json({
      success: true,
      message: 'Logout successful',
    });
  } catch (error) {
    console.error('[Google Auth API] Logout error:', error);
    return res.status(500).json({
      success: false,
      message: 'Logout failed',
    });
  }
});

/**
 * POST /api/auth/google/complete-onboarding
 * Mark user's onboarding as completed
 */
router.post('/complete-onboarding', async (req: Request, res: Response) => {
  try {
    const { userId, role } = req.body;

    console.log('🔵 [Google Auth API] Complete onboarding request');
    console.log('👤 [Google Auth API] User ID:', userId);
    console.log('👥 [Google Auth API] Role:', role);

    if (!userId) {
      console.error('❌ [Google Auth API] Missing userId');
      return res.status(400).json({
        success: false,
        message: 'Missing required field: userId',
      });
    }

    // Update user's onboarding status to completed
    const { data: updatedUser, error: updateError } = await supabase
      .from('users')
      .update({
        onboarding_status: 'completed',
        ...(role && { role }), // Update role if provided
      })
      .eq('id', userId)
      .select()
      .single();

    if (updateError) {
      console.error('❌ [Google Auth API] Error updating onboarding status:', updateError);
      return res.status(500).json({
        success: false,
        message: 'Failed to complete onboarding',
        error: updateError.message,
      });
    }

    console.log('✅ [Google Auth API] Onboarding completed successfully');
    console.log('📊 [Google Auth API] User ID:', updatedUser.id);
    console.log('📊 [Google Auth API] Onboarding status:', updatedUser.onboarding_status);
    console.log('📊 [Google Auth API] Role:', updatedUser.role);

    return res.status(200).json({
      success: true,
      message: 'Onboarding completed successfully',
      user: updatedUser,
    });
  } catch (error) {
    console.error('❌ [Google Auth API] Complete onboarding error:', error);
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to complete onboarding',
    });
  }
});

export default router;
