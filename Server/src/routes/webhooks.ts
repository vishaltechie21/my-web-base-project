import { Router } from 'express';
import { GoogleAdsWebhook } from '../webhook/googleAdsWebhook.js';
import { FacebookLeadAdsWebhook } from '../webhook/facebookLeadAdsWebhook.js';
import { MetaAdsCampaignWebhook } from '../webhook/metaAdsCampaignWebhook.js';
import { WhatsAppWebhook } from '../webhook/whatsappWebhook.js';
import { TataTeleController } from '../controllers/tataTeleController.js';

const router = Router();

// Google Ads webhook routes
router.post('/google-ads', GoogleAdsWebhook.handleWebhook);
router.post('/google-ads/:organizationToken', GoogleAdsWebhook.handleWebhookByToken);
router.post('/tata-tele/:organizationToken', TataTeleController.handleWebhookByToken);
router.post('/test', GoogleAdsWebhook.testWebhook);
router.post('/tata-tele-test', TataTeleController.testWebhook);

// Facebook Lead Ads webhook routes
router.get('/facebook-leadgen', FacebookLeadAdsWebhook.verifyWebhook);
router.post('/facebook-leadgen', FacebookLeadAdsWebhook.handleWebhook);
router.post('/facebook-leadgen/test', FacebookLeadAdsWebhook.testWebhook);
router.post('/facebook-leadgen/:organizationToken', FacebookLeadAdsWebhook.handleWebhookByOrganization);
router.get('/facebook-leadgen/form-id', FacebookLeadAdsWebhook.getFormId);
router.get('/facebook-leadgen/all-forms', FacebookLeadAdsWebhook.getAllFormIds);

// Meta Ads Campaign webhook routes
router.get('/meta-ads/campaigns', MetaAdsCampaignWebhook.verifyWebhook.bind(MetaAdsCampaignWebhook));
router.post('/meta-ads/campaigns/test', MetaAdsCampaignWebhook.testWebhook.bind(MetaAdsCampaignWebhook));
router.post('/meta-ads/campaigns/check-tokens', MetaAdsCampaignWebhook.checkTokenExpiration.bind(MetaAdsCampaignWebhook));
router.post('/meta-ads/campaigns', MetaAdsCampaignWebhook.handleWebhook.bind(MetaAdsCampaignWebhook));
router.post('/meta-ads/campaigns/:organizationToken', MetaAdsCampaignWebhook.handleWebhookByOrganization.bind(MetaAdsCampaignWebhook));

// WhatsApp Webhook routes
router.get('/whatsapp', WhatsAppWebhook.verifyWebhook);
router.post('/whatsapp', WhatsAppWebhook.handleWebhook);

export default router;
