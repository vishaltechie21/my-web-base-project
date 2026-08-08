import cron from 'node-cron';
import { OrgSubscriptionService } from '../services/orgSubscriptionService.js';

export function initializeSubscriptionJobs(): void {
  cron.schedule('0 0 * * *', async () => {
    console.log('[Subscriptions] Running daily expiry and grace checks');
    try {
      await OrgSubscriptionService.checkAndProcessExpiry();
      await OrgSubscriptionService.checkAndProcessGraceExpiry();
    } catch (error) {
      console.error('[Subscriptions] Expiry job failed:', error);
    }
  });

  cron.schedule('0 9 * * *', async () => {
    console.log('[Subscriptions] Running daily expiry notifications');
    try {
      await OrgSubscriptionService.sendExpiryNotifications();
    } catch (error) {
      console.error('[Subscriptions] Notification job failed:', error);
    }
  });
}
