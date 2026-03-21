import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { GoogleAdsOptimizationService } from '../services/GoogleAdsOptimizationService.js';
import { GoogleAdsAPI } from '../services/googleAdsService.js';

export class GoogleAdsOptimizationController {

    static async getNegativeKeywordSuggestions(req: Request, res: Response): Promise<void> {
        try {
            const { adAccountId, campaignId } = req.body;

            if (!adAccountId) {
                res.status(400).json({ error: 'Ad Account ID is required' });
                return;
            }

            // Fetch Credentials from Database
            const { data: adAccount, error: accountError } = await supabase
                .from('ad_accounts')
                .select('*')
                .eq('id', adAccountId)
                .single();

            if (accountError || !adAccount) {
                res.status(404).json({ error: 'Ad account not found' });
                return;
            }

            let accessToken = adAccount.access_token;
            const refreshToken = adAccount.refresh_token;
            // Use platform_data.customer_id as primary source, fallback to account_id
            const googleCustomerId = adAccount.platform_data?.customer_id || adAccount.account_id;

            if (!accessToken || !googleCustomerId) {
                res.status(400).json({ error: 'No access token or customer ID found for this account' });
                return;
            }

            // Token Refresh Logic
            if (refreshToken) {
                const now = new Date();
                const expiresAt = adAccount.token_expires_at ? new Date(adAccount.token_expires_at) : null;

                // Refresh if expired or expires in less than 5 minutes
                if (!expiresAt || now.getTime() + 5 * 60 * 1000 >= expiresAt.getTime()) {
                    console.log('🔄 Backend: Token expiring soon, refreshing...');
                    try {
                        const tokenData = await GoogleAdsAPI.refreshAccessToken(refreshToken);
                        accessToken = tokenData.access_token;

                        // Update DB with new token
                        await supabase
                            .from('ad_accounts')
                            .update({
                                access_token: accessToken,
                                token_expires_at: new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
                            })
                            .eq('id', adAccountId);

                        console.log('✅ Backend: Token refreshed and updated for optimization request');
                    } catch (e) {
                        console.warn('⚠️ Backend: Token refresh failed, attempting request with existing token:', e);
                    }
                }
            }

            const suggestions = await GoogleAdsOptimizationService.getNegativeKeywordSuggestions(
                accessToken,
                googleCustomerId,
                campaignId
            );

            res.status(200).json({
                success: true,
                count: suggestions.length,
                suggestions
            });

        } catch (error) {
            console.error('Error fetching negative keyword suggestions:', error);
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }
    }

    static async applyNegativeKeyword(req: Request, res: Response): Promise<void> {
        try {
            const {
                adAccountId,
                campaignId,
                adGroupId,
                keywordText,
                matchType,
                level
            } = req.body;

            if (!adAccountId || !keywordText || !matchType || !level) {
                res.status(400).json({ error: 'Missing required parameters' });
                return;
            }

            // Fetch Credentials from Database
            const { data: adAccount, error: accountError } = await supabase
                .from('ad_accounts')
                .select('*')
                .eq('id', adAccountId)
                .single();

            if (accountError || !adAccount) {
                res.status(404).json({ error: 'Ad account not found' });
                return;
            }

            let accessToken = adAccount.access_token;
            const refreshToken = adAccount.refresh_token;
            const googleCustomerId = adAccount.platform_data?.customer_id || adAccount.account_id;

            // Token Refresh Logic
            if (refreshToken) {
                const now = new Date();
                const expiresAt = adAccount.token_expires_at ? new Date(adAccount.token_expires_at) : null;

                if (!expiresAt || now.getTime() + 5 * 60 * 1000 >= expiresAt.getTime()) {
                    try {
                        const tokenData = await GoogleAdsAPI.refreshAccessToken(refreshToken);
                        accessToken = tokenData.access_token;
                        await supabase
                            .from('ad_accounts')
                            .update({
                                access_token: accessToken,
                                token_expires_at: new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
                            })
                            .eq('id', adAccountId);
                    } catch (e) {
                        console.warn('Token refresh failed', e);
                    }
                }
            }

            const result = await GoogleAdsOptimizationService.applyNegativeKeyword(
                accessToken,
                googleCustomerId,
                { campaignId, adGroupId, keywordText, matchType, level }
            );

            res.status(200).json({ success: true, result });
        } catch (error) {
            console.error('Error applying negative keyword:', error);
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }

    }

    static async getAudienceInsights(req: Request, res: Response): Promise<void> {
        try {
            const { adAccountId } = req.body;
            if (!adAccountId) {
                res.status(400).json({ error: 'Ad Account ID is required' });
                return;
            }

            const credentials = await GoogleAdsOptimizationController.getCredentials(adAccountId);
            if (!credentials) {
                res.status(404).json({ error: 'Ad account not found or missing credentials' });
                return;
            }

            const data = await GoogleAdsOptimizationService.getAudienceInsights(
                credentials.accessToken,
                credentials.googleCustomerId
            );

            res.status(200).json({ success: true, ...data });
        } catch (error) {
            console.error('Error fetching audience insights:', error);
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }
    }

    static async getLocationInsights(req: Request, res: Response): Promise<void> {
        try {
            const { adAccountId } = req.body;
            if (!adAccountId) {
                res.status(400).json({ error: 'Ad Account ID is required' });
                return;
            }

            const credentials = await GoogleAdsOptimizationController.getCredentials(adAccountId);
            if (!credentials) {
                res.status(404).json({ error: 'Ad account not found or missing credentials' });
                return;
            }

            const data = await GoogleAdsOptimizationService.getLocationInsights(
                credentials.accessToken,
                credentials.googleCustomerId
            );

            res.status(200).json({ success: true, locations: data });
        } catch (error) {
            console.error('Error fetching location insights:', error);
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }
    }

    static async getAccountAlerts(req: Request, res: Response): Promise<void> {
        try {
            const { adAccountId } = req.body;
            if (!adAccountId) {
                res.status(400).json({ error: 'Ad Account ID is required' });
                return;
            }

            const credentials = await GoogleAdsOptimizationController.getCredentials(adAccountId);
            if (!credentials) {
                res.status(404).json({ error: 'Ad account not found or missing credentials' });
                return;
            }

            const alerts = await GoogleAdsOptimizationService.getAccountAlerts(
                credentials.accessToken,
                credentials.googleCustomerId
            );

            res.status(200).json({ success: true, alerts });
        } catch (error) {
            console.error('Error fetching account alerts:', error);
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }
    }

    // Helper to consolidate auth logic
    private static async getCredentials(adAccountId: string): Promise<{ accessToken: string, googleCustomerId: string } | null> {
        const { data: adAccount, error: accountError } = await supabase
            .from('ad_accounts')
            .select('*')
            .eq('id', adAccountId)
            .single();

        if (accountError || !adAccount) return null;

        let accessToken = adAccount.access_token;
        const refreshToken = adAccount.refresh_token;
        const googleCustomerId = adAccount.platform_data?.customer_id || adAccount.account_id;

        if (!accessToken || !googleCustomerId) return null;

        if (refreshToken) {
            const now = new Date();
            const expiresAt = adAccount.token_expires_at ? new Date(adAccount.token_expires_at) : null;

            if (!expiresAt || now.getTime() + 5 * 60 * 1000 >= expiresAt.getTime()) {
                try {
                    const tokenData = await GoogleAdsAPI.refreshAccessToken(refreshToken);
                    accessToken = tokenData.access_token;
                    await supabase
                        .from('ad_accounts')
                        .update({
                            access_token: accessToken,
                            token_expires_at: new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
                        })
                        .eq('id', adAccountId);
                } catch (e) {
                    console.warn('Token refresh failed', e);
                }
            }
        }
        return { accessToken, googleCustomerId };
    }
}
