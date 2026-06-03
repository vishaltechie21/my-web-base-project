import cron from 'node-cron';
import { SubscriptionService } from '../services/subscriptionService.js';

export function initializeSubscriptionJobs() {
  // 1. Run Expiry Check Every Day at Midnight
  cron.schedule('0 0 * * *', async () => {
    console.log('⏰ Running daily subscription expiry check...');
    try {
      await SubscriptionService.checkExpiry();
    } catch (error) {
      console.error('❌ Expiry Check Job Failed:', error);
    }
  });

  // 2. Run Renewal Reminders Every Day at 9:00 AM
  cron.schedule('0 9 * * *', async () => {
    console.log('⏰ Running daily renewal reminders...');
    try {
      await SubscriptionService.sendRenewalReminders();
    } catch (error) {
      console.error('❌ Renewal Reminder Job Failed:', error);
    }
  });

  // console.log('✅ Subscription cron jobs initialized');
}
