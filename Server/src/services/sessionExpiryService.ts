import { supabase } from '../config/database.js';
import { NotificationSocketService } from './notificationSocketService.js';

export class SessionExpiryService {
  private static intervalId: NodeJS.Timeout | null = null;
  private static readonly CHECK_INTERVAL = 30 * 1000; // 30 seconds (for testing)
  private static readonly INACTIVITY_TIMEOUT = 3 * 60 * 1000; // 3 minutes (for testing)

  static start(): void {
    if (this.intervalId) {
      console.log('⚠️ [SessionExpiryService] Already running');
      return;
    }

    console.log('🕒 [SessionExpiryService] Starting inactivity checker...');
    console.log(`   Check interval: ${this.CHECK_INTERVAL / 1000}s`);
    console.log(`   Inactivity timeout: ${this.INACTIVITY_TIMEOUT / 1000}s`);

    // Run immediately on start
    this.checkInactiveSessions();

    // Then check every 5 minutes
    this.intervalId = setInterval(() => {
      this.checkInactiveSessions();
    }, this.CHECK_INTERVAL);
  }

  static stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('🛑 [SessionExpiryService] Stopped inactivity checker');
    }
  }

  private static async checkInactiveSessions(): Promise<void> {
    try {
      const inactivityThreshold = new Date(Date.now() - this.INACTIVITY_TIMEOUT).toISOString();

      // Find sessions that have been inactive for more than 1 hour
      const { data: inactiveSessions, error } = await supabase
        .from('user_sessions')
        .select('id, user_id, login_at, last_activity_at')
        .eq('is_active', true)
        .lt('last_activity_at', inactivityThreshold);

      if (error) {
        console.error('❌ [SessionExpiryService] Query error:', error);
        return;
      }

      if (!inactiveSessions || inactiveSessions.length === 0) {
        // No inactive sessions found
        return;
      }

      console.log(`⏱️ [SessionExpiryService] Found ${inactiveSessions.length} inactive session(s) to revoke`);

      // Revoke each inactive session
      for (const session of inactiveSessions) {
        const loginTime = new Date(session.login_at);
        const logoutTime = new Date();
        const durationHours = (logoutTime.getTime() - loginTime.getTime()) / (1000 * 60 * 60);

        const { error: updateError } = await supabase
          .from('user_sessions')
          .update({
            is_active: false,
            logout_at: logoutTime.toISOString(),
            active_duration: parseFloat(durationHours.toFixed(2))
          })
          .eq('id', session.id);

        if (updateError) {
          console.error(`❌ [SessionExpiryService] Failed to revoke session ${session.id}:`, updateError);
          continue;
        }

        // Emit socket event for immediate logout on client side
        NotificationSocketService.emitSessionRevoked(session.user_id, session.id);

        console.log(`✅ [SessionExpiryService] Revoked session ${session.id} (user: ${session.user_id}) due to inactivity`);
      }
    } catch (error) {
      console.error('❌ [SessionExpiryService] Unexpected error:', error);
    }
  }

  /**
   * Get current configuration
   */
  static getConfig(): { checkIntervalMs: number; inactivityTimeoutMs: number } {
    return {
      checkIntervalMs: this.CHECK_INTERVAL,
      inactivityTimeoutMs: this.INACTIVITY_TIMEOUT
    };
  }
}
