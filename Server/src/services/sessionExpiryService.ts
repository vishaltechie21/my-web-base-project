import { supabase } from '../config/database.js';
import { NotificationSocketService } from './notificationSocketService.js';

export class SessionExpiryService {
  private static intervalId: NodeJS.Timeout | null = null;
  private static readonly CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes
  private static readonly INACTIVITY_TIMEOUT = 60 * 60 * 1000; // 60 minutes (1 hour)

  static start(): void {
    if (this.intervalId) {
      return;
    }

    // Run immediately on start
    this.checkInactiveSessions();

    // Then check every 30 seconds
    this.intervalId = setInterval(() => {
      this.checkInactiveSessions();
    }, this.CHECK_INTERVAL);
  }

  static stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private static async checkInactiveSessions(): Promise<void> {
    try {
      const now = new Date();
      const inactivityThreshold = new Date(now.getTime() - this.INACTIVITY_TIMEOUT);

      // Find sessions that have been inactive for longer than the timeout
      const { data: inactiveSessions, error } = await supabase
        .from('user_sessions')
        .select('id, user_id, login_at, last_activity_at')
        .eq('is_active', true)
        .lt('last_activity_at', inactivityThreshold.toISOString());

      if (error) {
        console.error('[SessionExpiryService] Query error:', error);
        return;
      }

      // Also get all active sessions for monitoring
      const { data: allActiveSessions } = await supabase
        .from('user_sessions')
        .select('id, user_id, login_at, last_activity_at')
        .eq('is_active', true);

      if (allActiveSessions && allActiveSessions.length > 0) {
        console.log(`📊 [SessionExpiryService] Active sessions: ${allActiveSessions.length}`);

        // Log status of each active session
        for (const session of allActiveSessions) {
          const lastActivity = new Date(session.last_activity_at);
          const inactiveFor = Math.floor((now.getTime() - lastActivity.getTime()) / 1000);
          const inactiveMinutes = Math.floor(inactiveFor / 60);
          const inactiveSeconds = inactiveFor % 60;
          const timeoutSeconds = this.INACTIVITY_TIMEOUT / 1000;
          const remainingSeconds = timeoutSeconds - inactiveFor;

          if (remainingSeconds > 0) {
            const remainingMinutes = Math.floor(remainingSeconds / 60);
            const remSeconds = remainingSeconds % 60;
            console.log(`   ✅ Session ${session.id.substring(0, 8)}... (User: ${session.user_id.substring(0, 8)}...)`);
            console.log(`      Last activity: ${lastActivity.toLocaleTimeString()} (${inactiveMinutes}m ${inactiveSeconds}s ago)`);
            console.log(`      Time remaining: ${remainingMinutes}m ${remSeconds}s until logout`);
          } else {
            console.log(`   ⚠️  Session ${session.id.substring(0, 8)}... (User: ${session.user_id.substring(0, 8)}...)`);
            console.log(`      Last activity: ${lastActivity.toLocaleTimeString()} (${inactiveMinutes}m ${inactiveSeconds}s ago)`);
            console.log(`      STATUS: EXPIRED - Will be logged out now`);
          }
        }
      }

      if (!inactiveSessions || inactiveSessions.length === 0) {
        return;
      }

      // Revoke each inactive session
      for (const session of inactiveSessions) {
        const loginTime = new Date(session.login_at);
        const logoutTime = new Date();
        const lastActivity = new Date(session.last_activity_at);
        const inactiveMinutes = Math.floor((logoutTime.getTime() - lastActivity.getTime()) / (1000 * 60));
        const inactiveSeconds = Math.floor((logoutTime.getTime() - lastActivity.getTime()) / 1000) % 60;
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
          console.error(`[SessionExpiryService] Failed to revoke session:`, updateError);
          continue;
        }

        // Emit socket event for immediate logout on client side
        NotificationSocketService.emitSessionRevoked(session.user_id, session.id);
      }
    } catch (error) {
      console.error('[SessionExpiryService] Unexpected error:', error);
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
