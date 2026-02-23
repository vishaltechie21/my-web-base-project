import { Request, Response } from 'express';
import axios from 'axios';
import { supabase } from '../config/database.js';
import { MetaConfigService } from '../services/metaConfigService.js';

export class MetaOAuthController {
    private static readonly FB_API_VERSION = 'v19.0';
    private static readonly FB_BASE_URL = 'https://graph.facebook.com';

    // These should be in environment variables
    private static readonly CLIENT_ID = '794413763620659'; // Hardcoded as requested
    private static readonly CLIENT_SECRET = 'f2a070816d8ff82680c2161434c50992'; // Hardcoded as requested
    private static readonly REDIRECT_URI = process.env.BASE_URL
        ? `${process.env.BASE_URL}/api/facebook-leads/oauth/callback`
        : `https://eurychoric-amal-ochreous.ngrok-free.dev/api/facebook-leads/oauth/callback`;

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

            const scopes = [
                'pages_show_list',
                'pages_read_engagement',
                'pages_manage_ads',
                'leads_retrieval',
                'public_profile',
                'business_management' // Added to see pages owned by Business Manager
            ].join(',');

            // Store organizationId in state to retrieve it in callback
            const state = organizationId.toString();

            const oauthUrl = `https://www.facebook.com/${MetaOAuthController.FB_API_VERSION}/dialog/oauth?` +
                `client_id=${MetaOAuthController.CLIENT_ID}` +
                `&redirect_uri=${encodeURIComponent(MetaOAuthController.REDIRECT_URI)}` +
                `&scope=${scopes}` +
                `&state=${state}` +
                `&response_type=code` +
                `&auth_type=rerequest`; // Forces Facebook to show permissions dialog again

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
                    redirect_uri: MetaOAuthController.REDIRECT_URI,
                    code: code
                }
            });

            const userAccessToken = tokenResponse.data.access_token;
            console.log('✅ User Access Token obtained');

            // Check debug info for the token
            try {
                const debugResponse = await axios.get(`${MetaOAuthController.FB_BASE_URL}/debug_token`, {
                    params: {
                        input_token: userAccessToken,
                        access_token: `${MetaOAuthController.CLIENT_ID}|${MetaOAuthController.CLIENT_SECRET}` // App Access Token
                    }
                });
                console.log('Token Permissions Debug:', JSON.stringify(debugResponse.data.data.scopes));
            } catch (_debugErr) {
                console.log('Could not fetch debug info for token');
            }

            console.log('User Token Info:', JSON.stringify(tokenResponse.data));

            // Fetch user's pages and their access tokens
            const pagesResponse = await axios.get(`${MetaOAuthController.FB_BASE_URL}/${MetaOAuthController.FB_API_VERSION}/me/accounts`, {
                params: {
                    access_token: userAccessToken,
                    fields: 'name,id,access_token,tasks'
                }
            });

            console.log('Raw Pages Response:', JSON.stringify(pagesResponse.data));
            const pages = pagesResponse.data.data;
            console.log(`✅ Fetched ${pages?.length || 0} pages`);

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

                    if (existing) {
                        await MetaConfigService.updateConfig(existing.id, config);
                        console.log(`✅ Updated config for page: ${page.name}`);
                    } else {
                        await MetaConfigService.createConfig(config);
                        console.log(`✅ Created new config for page: ${page.name}`);
                    }

                    // Subscribe page to webhooks
                    try {
                        await MetaOAuthController.subscribePage(page.id, page.access_token);
                        console.log(`✅ Subscribed page ${page.name} to webhooks`);
                    } catch (subError) {
                        console.error(`❌ Failed to subscribe page ${page.name}:`, subError instanceof Error ? subError.message : subError);
                    }

                    savedPages.push({ id: page.id, name: page.name });
                } catch (pageError) {
                    console.error(`❌ Error processing page ${page.name}:`, pageError);
                }
            }

            // Redirect back to frontend with success
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
            res.redirect(`${frontendUrl}/integrations/meta-ads/callback?status=success&pages=${JSON.stringify(savedPages)}`);

        } catch (error) {
            console.error('❌ Error in Meta OAuth callback:', error);
            res.status(500).json({ error: 'Failed to complete Meta OAuth flow' });
        }
    }

    /**
     * Step 3: Subscribe Page to Webhook
     */
    private static async subscribePage(pageId: string, pageAccessToken: string): Promise<void> {
        try {
            const response = await axios.post(
                `${MetaOAuthController.FB_BASE_URL}/${MetaOAuthController.FB_API_VERSION}/${pageId}/subscribed_apps`,
                null,
                {
                    params: {
                        subscribed_fields: 'leadgen',
                        access_token: pageAccessToken
                    }
                }
            );

            if (!response.data.success) {
                throw new Error('Facebook API returned success: false');
            }
        } catch (error) {
            if (axios.isAxiosError(error)) {
                console.error('❌ Subscription error:', error.response?.data || error.message);
                throw new Error(`Subscription failed: ${JSON.stringify(error.response?.data || error.message)}`);
            }
            throw error;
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
