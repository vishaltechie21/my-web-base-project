import cron from 'node-cron';
import { supabase } from '../config/database.js';
import { IVRWaleService } from '../services/ivrwaleService.js';

export function initializeIvrWaleSyncJob(): void {
  // Run IVRWale Fallback API Sync every 15 minutes
  cron.schedule('*/15 * * * *', async () => {
    console.log('⏰ [Cron] Running IVRWale Fallback Sync Job...');
    try {
      // Fetch all active IVRWale configurations
      const { data: platforms, error } = await supabase
        .from('calling_platforms')
        .select('organization_id, api_token')
        .eq('provider', 'ivrwale')
        .eq('status', 'Active');

      if (error) {
        console.error('❌ [IVRWaleSyncJob] Error fetching active configurations:', error);
        return;
      }

      if (!platforms || platforms.length === 0) {
        return;
      }

      console.log(`⏰ [IVRWaleSyncJob] Found ${platforms.length} active IVRWale configurations for sync.`);

      for (const platform of platforms) {
        if (platform.api_token) {
          // Sync missing calls for each active organization
          await IVRWaleService.syncMissingCalls(platform.organization_id, platform.api_token);
        }
      }
    } catch (error) {
      console.error('❌ [IVRWaleSyncJob] Cron sync job failed:', error);
    }
  });

  console.log('✅ IVRWale fallback sync cron job initialized');
}
