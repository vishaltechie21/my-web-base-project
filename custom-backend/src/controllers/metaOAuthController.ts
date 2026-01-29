import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

/* ============================
   Meta OAuth Controller
   Follows Meta's official OAuth + Pages + Leads flow
============================ */

const API_VERSION = 'v20.0';
const CLIENT_ID = process.env.VITE_META_ADS_CLIENT_ID || process.env.META_ADS_CLIENT_ID || '1609098250515624';
const CLIENT_SECRET = process.env.VITE_META_ADS_CLIENT_SECRET || process.env.META_ADS_CLIENT_SECRET || 'a92bf4662d31649f1e52454addcde99a';
const FRONTEND_URL = process.env.VITE_APP_URL || process.env.FRONTEND_URL || 'https://crm.maxpinetechnology.com';

interface MetaTokenResponse {
    access_token: string;
    token_type: string;
    expires_in?: number;
}

interface MetaPermission {
    permission: string;
    status: string;
}

interface MetaPage {
    id: string;
    name: string;
    access_token: string;
    category?: string;
}

/* ============================
   Main OAuth Callback Handler
============================ */

export const handleMetaOAuthCallback = async (req: Request, res: Response) => {
    try {
        const { code, error: oauthError, state } = req.query;

        // 1. Handle OAuth errors
        if (oauthError) {
            console.error('❌ Meta OAuth Error:', oauthError);
            return res.redirect(
                `${FRONTEND_URL}/integrations?error=${encodeURIComponent(String(oauthError))}`
            );
        }

        // 2. Validate authorization code
        if (!code || typeof code !== 'string') {
            return res.redirect(
                `${FRONTEND_URL}/integrations?error=missing_authorization_code`
            );
        }

        // 3. Get user info from state (which we set to organizationId)
        const organizationId = (req.query.state || req.query.organization_id) as string;

        if (!organizationId) {
            return res.redirect(
                `${FRONTEND_URL}/integrations?error=missing_organization_id`
            );
        }

        console.log('✅ Step 1: Received authorization code');

        // 2. Exchange Code for USER ACCESS TOKEN (Backend Only!)
        // IMPORTANT: This MUST match the redirect_uri sent in the initial dialog
        const redirectUri = `${FRONTEND_URL}/integrations/meta-ads/callback`;

        const tokenResponse = await fetch(
            `https://graph.facebook.com/${API_VERSION}/oauth/access_token`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    client_id: CLIENT_ID,
                    client_secret: CLIENT_SECRET,
                    redirect_uri: redirectUri,
                    code,
                }),
            }
        );

        if (!tokenResponse.ok) {
            const err = await tokenResponse.json().catch(() => ({}));
            throw new Error(err.error?.message || 'Token exchange failed');
        }

        const tokenData: MetaTokenResponse = await tokenResponse.json();
        const userAccessToken = tokenData.access_token;

        console.log('✅ Step 2: Exchanged code for USER ACCESS TOKEN');
        console.log('🔑 User Access Token:', userAccessToken);

        /* ============================
           STEP 3: VERIFY PERMISSIONS (Mandatory!)
        ============================ */

        const permissionsResponse = await fetch(
            `https://graph.facebook.com/${API_VERSION}/me/permissions?access_token=${userAccessToken}`
        );

        if (!permissionsResponse.ok) {
            throw new Error('Failed to verify permissions');
        }

        const permissionsData = await permissionsResponse.json();
        const permissions: MetaPermission[] = permissionsData.data || [];

        console.log('🔍 Raw Permissions from Meta:', JSON.stringify(permissions, null, 2));

        // Check for required permissions
        const hasPagesList = permissions.some(
            (p) => (p.permission === 'pages_show_list' || p.permission === 'pages_read_engagement') && p.status === 'granted'
        );
        const hasPagesRead = permissions.some(
            (p) => p.permission === 'pages_read_engagement' && p.status === 'granted'
        );
        const hasLeadsRetrieval = permissions.some(
            (p) => p.permission === 'leads_retrieval' && p.status === 'granted'
        );

        if (!hasPagesList) {
            console.error('❌ Missing required permission: pages_show_list');
            return res.redirect(
                `${FRONTEND_URL}/integrations?error=missing_pages_show_list_permission`
            );
        }

        console.log('✅ Step 3: Verified required permissions', {
            pages_show_list: hasPagesList,
            pages_read_engagement: hasPagesRead,
            leads_retrieval: hasLeadsRetrieval,
        });

        /* ============================
           STEP 4: Fetch Pages and Extract PAGE ACCESS TOKENS
        ============================ */

        const pagesResponse = await fetch(
            `https://graph.facebook.com/${API_VERSION}/me/accounts?fields=id,name,access_token,category&access_token=${userAccessToken}`
        );

        if (!pagesResponse.ok) {
            const err = await pagesResponse.json().catch(() => ({}));
            throw new Error(err.error?.message || 'Failed to fetch Pages');
        }

        const pagesData = await pagesResponse.json();
        const pages: MetaPage[] = pagesData.data || [];

        if (pages.length === 0) {
            console.warn('⚠️ No Pages found. User may not have admin access to any Pages.');
            return res.redirect(
                `${FRONTEND_URL}/integrations?error=no_pages_found`
            );
        }

        console.log(`✅ Step 4: Fetched ${pages.length} page(s) with PAGE ACCESS TOKENS`);

        /* ============================
           STEP 5: Store PAGE ACCESS TOKENS (Not User Token!)
        ============================ */

        // For now, auto-select first page (you can enhance this later with page selection UI)
        const selectedPage = pages[0];

        // Additional safety check (TypeScript type guard)
        if (!selectedPage) {
            console.error('❌ No page available after selection');
            return res.redirect(
                `${FRONTEND_URL}/integrations?error=no_page_selected`
            );
        }

        const { data: existingConfig } = await supabase
            .from('meta_webhook_config')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('page_id', selectedPage.id)
            .single();

        const payload = {
            organization_id: organizationId,
            app_id: CLIENT_ID,
            app_secret: CLIENT_SECRET, // Store securely (already on backend)
            page_id: selectedPage.id,
            page_token: selectedPage.access_token, // ✅ CORRECT: Storing PAGE TOKEN
            updated_at: new Date().toISOString(),
        };

        let dbError;

        if (existingConfig) {
            const { error } = await supabase
                .from('meta_webhook_config')
                .update(payload)
                .eq('id', existingConfig.id);
            dbError = error;
        } else {
            const { error } = await supabase
                .from('meta_webhook_config')
                .insert(payload);
            dbError = error;
        }

        if (dbError) {
            console.error('❌ Database error:', dbError);
            throw new Error('Failed to save page configuration');
        }

        console.log('✅ Step 5: Stored PAGE ACCESS TOKEN in database');

        // Redirect to success page
        return res.redirect(
            `${FRONTEND_URL}/integrations/meta-ads/callback?status=success&page_name=${encodeURIComponent(selectedPage.name)}`
        );

    } catch (error) {
        console.error('❌ Meta OAuth Callback Error:', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return res.redirect(
            `${FRONTEND_URL}/integrations/meta-ads/callback?status=error&error=${encodeURIComponent(errorMessage)}`
        );
    }
};

/* ============================
   Helper: Verify Token Permissions (Optional utility)
============================ */

export const verifyTokenPermissions = async (req: Request, res: Response) => {
    try {
        const { access_token } = req.body;

        if (!access_token) {
            return res.status(400).json({
                success: false,
                error: 'access_token is required',
            });
        }

        const permissionsResponse = await fetch(
            `https://graph.facebook.com/${API_VERSION}/me/permissions?access_token=${access_token}`
        );

        if (!permissionsResponse.ok) {
            throw new Error('Failed to verify permissions');
        }

        const data = await permissionsResponse.json();
        const permissions: MetaPermission[] = data.data || [];

        const granted = permissions.filter((p) => p.status === 'granted');
        const declined = permissions.filter((p) => p.status === 'declined');

        return res.json({
            success: true,
            permissions: {
                granted: granted.map((p) => p.permission),
                declined: declined.map((p) => p.permission),
            },
        });
    } catch (error) {
        console.error('❌ Permission verification error:', error);
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
};
