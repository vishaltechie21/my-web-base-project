import { Request, Response } from 'express';
import axios from 'axios';
import { supabase } from '../config/database.js';
import { MetaConfigService } from '../services/metaConfigService.js';
import { MetaFormsService } from '../services/metaFormsService.js';

export class MetaOAuthController {
    private static readonly FB_API_VERSION = process.env.VITE_META_API_VERSION || 'v20.0';
    private static readonly FB_BASE_URL = 'https://graph.facebook.com';
    private static readonly REQUIRED_SCOPES = [
        'pages_show_list',
        'leads_retrieval',
        'pages_read_engagement',
        'pages_manage_metadata',
        'pages_manage_ads',
        'business_management',
        'public_profile'
    ];

    private static readonly CLIENT_ID = process.env.VITE_META_ADS_CLIENT_ID || '794413763620659';
    private static readonly CLIENT_SECRET = process.env.VITE_META_ADS_CLIENT_SECRET || 'f2a070816d8ff82680c2161434c50992';

    // Ensure the redirect URI is constructed correctly
    private static getRedirectUri(): string {
        const baseUrl = process.env.BASE_URL || 'https://eurychoric-amal-ochreous.ngrok-free.dev';
        // Remove trailing slash if exists
        const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
        return `${cleanBaseUrl}/api/facebook-leads/oauth/callback`;
    }

    /**
     * Step 1: Redirect user to Facebook OAuth Dialog
     */
    static async initiateOAuth(req: Request, res: Response): Promise<void> {
        try {
            const { organizationId } = req.query;

            if (!organizationId) {
                res.status(400).json({ error: 'Organization ID is required' });
                return;
            }

            const scopes = MetaOAuthController.REQUIRED_SCOPES.join(',');

            // Store organizationId in state to retrieve it in callback
            const state = organizationId.toString();

            const oauthUrl = `https://www.facebook.com/${MetaOAuthController.FB_API_VERSION}/dialog/oauth?` +
                `client_id=${MetaOAuthController.CLIENT_ID}` +
                `&redirect_uri=${encodeURIComponent(MetaOAuthController.getRedirectUri())}` +
                `&scope=${scopes}` +
                `&state=${state}` +
                `&auth_type=rerequest` +
                `&return_scopes=true` +
                `&response_type=code`;

            console.log(`🔗 Redirecting to Facebook OAuth: ${oauthUrl}`);
            res.redirect(oauthUrl);
        } catch (error) {
            console.error('❌ Error initiating Meta OAuth:', error);
            res.status(500).json({ error: 'Failed to initiate Meta OAuth' });
        }
    }

    /**
     * Step 2: Handle OAuth Callback & Exchange Code for Token
     */
    static async handleCallback(req: Request, res: Response): Promise<void> {
        try {
            const { code, state: organizationId, error } = req.query;

            // Resolve frontend URL early (used for both success and error redirects)
            let frontendUrl = process.env.FRONTEND_URL || process.env.VITE_APP_URL || 'http://localhost:5173';
            if (frontendUrl.endsWith('/')) {
                frontendUrl = frontendUrl.slice(0, -1);
            }

            if (error) {
                console.error('❌ Facebook OAuth Error:', error);
                res.status(400).json({ error: `Facebook OAuth Error: ${error}` });
                return;
            }

            if (!code) {
                res.status(400).json({ error: 'No code provided' });
                return;
            }

            console.log(`🔄 Exchanging code for access token... (Org: ${organizationId})`);

            // Exchange code for User Access Token
            const tokenResponse = await axios.get(`${MetaOAuthController.FB_BASE_URL}/${MetaOAuthController.FB_API_VERSION}/oauth/access_token`, {
                params: {
                    client_id: MetaOAuthController.CLIENT_ID,
                    client_secret: MetaOAuthController.CLIENT_SECRET,
                    redirect_uri: MetaOAuthController.getRedirectUri(),
                    code: code.toString()
                }
            });

            const userAccessToken = tokenResponse.data.access_token;
            console.log('✅ User Access Token obtained');
            console.log('User Token Info:', JSON.stringify(tokenResponse.data));

            // Check debug info for the token
            try {
                const debugResponse = await axios.get(`${MetaOAuthController.FB_BASE_URL}/debug_token`, {
                    params: {
                        input_token: userAccessToken,
                        access_token: `${MetaOAuthController.CLIENT_ID}|${MetaOAuthController.CLIENT_SECRET}` // App Access Token
                    }
                });
                const debugData = debugResponse.data?.data || {};
                const tokenScopes: string[] = debugData.scopes || [];
                console.log('Token Permissions Debug:', JSON.stringify(tokenScopes));

                const missingScopes = MetaOAuthController.REQUIRED_SCOPES.filter((scope) => !tokenScopes.includes(scope));
                if (missingScopes.length > 0) {
                    console.warn('⚠️ Missing required scopes from debug_token:', JSON.stringify(missingScopes));
                }
            } catch (_debugErr) {
                console.log('Could not fetch debug info for token');
            }

            // Verify explicit granted/declined status of each permission
            try {
                const permissionsResponse = await axios.get(`${MetaOAuthController.FB_BASE_URL}/${MetaOAuthController.FB_API_VERSION}/me/permissions`, {
                    params: { access_token: userAccessToken }
                });
                const permissionEntries: Array<{ permission: string; status: string }> = permissionsResponse.data?.data || [];
                const granted = permissionEntries
                    .filter((entry) => entry.status === 'granted')
                    .map((entry) => entry.permission);
                const declined = permissionEntries
                    .filter((entry) => entry.status === 'declined')
                    .map((entry) => entry.permission);
                const missingFromPermissions = MetaOAuthController.REQUIRED_SCOPES.filter((scope) => !granted.includes(scope));

                console.log('Permissions API (granted):', JSON.stringify(granted));
                console.log('Permissions API (declined):', JSON.stringify(declined));
                if (missingFromPermissions.length > 0) {
                    console.warn('⚠️ Missing required scopes from me/permissions:', JSON.stringify(missingFromPermissions));
                }
            } catch (permissionsErr) {
                console.log('Could not fetch me/permissions for token');
                console.error(permissionsErr);
            }

            // Fetch user's pages and their access tokens
            const pagesResponse = await axios.get(`${MetaOAuthController.FB_BASE_URL}/${MetaOAuthController.FB_API_VERSION}/me/accounts`, {
                params: {
                    access_token: userAccessToken,
                    fields: 'name,id,access_token,tasks'
                }
            });

            console.log('Raw Pages Response:', JSON.stringify(pagesResponse.data));
            const pages = Array.isArray(pagesResponse.data?.data) ? pagesResponse.data.data : [];
            console.log(`✅ Fetched ${pages?.length || 0} pages`);

            if (!pages.length) {
                const errorMessage =
                    'No Facebook Pages found for this user. Ensure the logged-in Facebook account has Full control on a Page and retry.';
                console.warn(`⚠️ ${errorMessage}`);
                res.redirect(`${frontendUrl}/integrations/meta-ads/callback?status=error&error=${encodeURIComponent(errorMessage)}`);
                return;
            }

            // In a real app, you'd show these pages to the user and let them pick.
            // For now, let's process all pages or the first one, or store them so the user can pick later.
            // The user wants: "phir /me/accounts call karke page access token fetch karo aur DB me store karo"

            const savedPages = [];

            for (const page of pages) {
                try {
                    // Prepare config for saving
                    const config = {
                        organization_id: organizationId as string,
                        app_id: MetaOAuthController.CLIENT_ID as string,
                        app_secret: MetaOAuthController.CLIENT_SECRET as string,
                        page_id: page.id,
                        page_token: page.access_token
                    };

                    // Check if config exists for this page and org
                    const { data: existing } = await supabase
                        .from('meta_webhook_config')
                        .select('id')
                        .eq('organization_id', organizationId)
                        .eq('page_id', page.id)
                        .maybeSingle();

                    let savedConfig;
                    if (existing) {
                        savedConfig = await MetaConfigService.updateConfig(existing.id, config);
                        console.log(`✅ Updated config for page: ${page.name}`);
                    } else {
                        savedConfig = await MetaConfigService.createConfig(config);
                        console.log(`✅ Created new config for page: ${page.name}`);
                    }

                    // Step 3: Automatically fetch and save forms for this page
                    try {
                        console.log(`📡 Fetching active forms for ${page.name}...`);
                        const formResult = await MetaFormsService.fetchAndSaveActiveFormsFromMeta(
                            organizationId as string,
                            savedConfig.id,
                            page.id,
                            page.access_token,
                            'facebook'
                        );
                        console.log(`✅ Synced ${formResult.fetched} forms for ${page.name}`);
                    } catch (formError) {
                        console.error(`❌ Failed to fetch forms for ${page.name}:`, formError);
                    }

                    // Step 4: Subscribe page to webhooks for real-time lead capture
                    const subResult = await MetaFormsService.subscribePageToApp(page.id, page.access_token);
                    if (subResult.success) {
                        console.log(`✅ Subscribed page ${page.name} to webhooks`);
                    } else {
                        console.error(`❌ Failed to subscribe page ${page.name}: ${subResult.message}`);
                    }

                    savedPages.push({ id: page.id, name: page.name });
                } catch (pageError) {
                    console.error(`❌ Error processing page ${page.name}:`, pageError);
                }
            }

            // Step 4: Final Step - Trigger initial lead sync for all forms we just added/updated
            try {
                console.log(`📡 Triggering initial lead sync for organization ${organizationId}...`);
                const syncResult = await MetaFormsService.syncAllOrganizationLeads(organizationId as string);
                console.log(`✅ Initial sync complete: ${syncResult.totalNewLeads} leads captured.`);
            } catch (syncError) {
                console.error('❌ Failed initial lead sync:', syncError);
            }

            // Redirect back to frontend with success
            console.log(`🚀 Redirecting user back to frontend: ${frontendUrl}`);
            res.redirect(`${frontendUrl}/integrations/meta-ads/callback?status=success&pages=${encodeURIComponent(JSON.stringify(savedPages))}`);

        } catch (error: unknown) {
            console.error('❌ Error in Meta OAuth callback:', error);
            
            let errorMessage = 'Failed to complete Meta OAuth flow';
            let errorCode = 'UNKNOWN_ERROR';
            
            if (axios.isAxiosError(error)) {
                errorMessage = error.response?.data?.error?.message || error.message;
                errorCode = error.response?.data?.error?.code || error.code || 'AXIOS_ERROR';
                
                if (error.response?.data) {
                    console.error('❌ Meta API response:', JSON.stringify(error.response.data));
                }
            } else if (error instanceof Error) {
                errorMessage = error.message;
            }
            
            console.error(`❌ Meta OAuth detailed error: [${errorCode}] ${errorMessage}`);

            res.status(500).json({ 
                error: 'Failed to complete Meta OAuth flow',
                details: errorMessage,
                code: errorCode
            });
        }
    }


    /**
     * Verify token permissions (optional helper)
     */
    static async verifyTokenPermissions(req: Request, res: Response): Promise<void> {
        try {
            const { accessToken } = req.body;
            if (!accessToken) {
                res.status(400).json({ error: 'Access token is required' });
                return;
            }

            const response = await axios.get(`${MetaOAuthController.FB_BASE_URL}/${MetaOAuthController.FB_API_VERSION}/me/permissions`, {
                params: { access_token: accessToken }
            });

            res.json({ success: true, permissions: response.data.data });
        } catch (error) {
            console.error('❌ Error verifying permissions:', error);
            res.status(500).json({ error: 'Failed to verify permissions' });
        }
    }

    /**
     * Manual configuration save (optional helper)
     */
    static async saveManualConfig(req: Request, res: Response): Promise<void> {
        try {
            const { organizationId, appId, appSecret, pageId, pageToken, platform } = req.body;

            if (!organizationId || !pageId || !pageToken) {
                res.status(400).json({ error: 'Missing required fields' });
                return;
            }

            const config = {
                organization_id: organizationId,
                app_id: appId || MetaOAuthController.CLIENT_ID,
                app_secret: appSecret || MetaOAuthController.CLIENT_SECRET,
                page_id: pageId,
                page_token: pageToken,
                platform: platform || 'facebook'
            };

            const { data: existing } = await supabase
                .from('meta_webhook_config')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('page_id', pageId)
                .maybeSingle();

            let result;
            if (existing) {
                result = await MetaConfigService.updateConfig(existing.id, config);
            } else {
                result = await MetaConfigService.createConfig(config);
            }

            res.json({ success: true, config: result });
        } catch (error) {
            console.error('❌ Error saving manual config:', error);
            res.status(500).json({ error: 'Failed to save configuration' });
        }
    }
}

// Export functions for router compatibility
export const handleMetaOAuthCallback = MetaOAuthController.handleCallback.bind(MetaOAuthController);
export const verifyTokenPermissions = MetaOAuthController.verifyTokenPermissions.bind(MetaOAuthController);
export const saveManualConfig = MetaOAuthController.saveManualConfig.bind(MetaOAuthController);
export const initiateMetaOAuth = MetaOAuthController.initiateOAuth.bind(MetaOAuthController);
