import { supabase } from '../config/database.js';
import { NotificationSocketService } from './notificationSocketService.js';

export class SessionExpiryService {
  private static intervalId: NodeJS.Timeout | null = null;
  private static readonly CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes
  private static readonly INACTIVITY_TIMEOUT = 60 * 60 * 1000; // 60 minutes

  // NOTE: For production, recommended values:
  // private static readonly CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes
  // private static readonly INACTIVITY_TIMEOUT = 60 * 60 * 1000; // 1 hour

  static start(): void {
    if (this.intervalId) {
      console.log('⚠️ [SessionExpiryService] Already running');
      return;
    }

    console.log('🕒 [SessionExpiryService] Starting inactivity checker...');
    console.log(`   Check interval: ${this.CHECK_INTERVAL / 1000}s`);
    console.log(`   Inactivity timeout: ${this.INACTIVITY_TIMEOUT / 1000}s (${this.INACTIVITY_TIMEOUT / 60000} minutes)`);
    console.log(`   Auto-logout after: ${this.INACTIVITY_TIMEOUT / 60000} minutes of no user activity\n`);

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
      console.log('🛑 [SessionExpiryService] Stopped inactivity checker');
    }
  }

  private static async checkInactiveSessions(): Promise<void> {
    try {
      const now = new Date();
      const inactivityThreshold = new Date(now.getTime() - this.INACTIVITY_TIMEOUT);

      console.log(`\n🔍 [SessionExpiryService] Checking for inactive sessions at ${now.toLocaleTimeString()}`);
      console.log(`   Inactivity threshold: ${inactivityThreshold.toLocaleTimeString()} (sessions inactive since this time will be revoked)`);

      // Find sessions that have been inactive (no user interaction) for longer than the timeout
      // IMPORTANT: last_activity_at is only updated by /api/auth/activity endpoint
      // which is triggered by genuine user interactions (mouse, keyboard, scroll, touch)
      const { data: inactiveSessions, error } = await supabase
        .from('user_sessions')
        .select('id, user_id, login_at, last_activity_at')
        .eq('is_active', true)
        .lt('last_activity_at', inactivityThreshold.toISOString());

      if (error) {
        console.error('❌ [SessionExpiryService] Query error:', error);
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
        console.log('✅ [SessionExpiryService] No sessions to revoke - all are within activity window\n');
        return;
      }

      console.log(`\n⏱️ [SessionExpiryService] Found ${inactiveSessions.length} inactive session(s) to revoke`);

      // Revoke each inactive session
      for (const session of inactiveSessions) {
        const loginTime = new Date(session.login_at);
        const logoutTime = new Date();
        const lastActivity = new Date(session.last_activity_at);
        const inactiveMinutes = Math.floor((logoutTime.getTime() - lastActivity.getTime()) / (1000 * 60));
        const inactiveSeconds = Math.floor((logoutTime.getTime() - lastActivity.getTime()) / 1000) % 60;
        const durationHours = (logoutTime.getTime() - loginTime.getTime()) / (1000 * 60 * 60);

        console.log(`\n🔴 [SessionExpiryService] Revoking session ${session.id.substring(0, 8)}...`);
        console.log(`   User: ${session.user_id.substring(0, 8)}...`);
        console.log(`   Login time: ${loginTime.toLocaleTimeString()}`);
        console.log(`   Last activity: ${lastActivity.toLocaleTimeString()}`);
        console.log(`   Inactive for: ${inactiveMinutes}m ${inactiveSeconds}s`);
        console.log(`   Total session duration: ${durationHours.toFixed(2)} hours`);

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
        // IMPORTANT: Emit to user room - all tabs/browsers for this user will receive this
        // The client will check if this matches their current session and log out if it does
        NotificationSocketService.emitSessionRevoked(session.user_id, session.id);

        console.log(`✅ [SessionExpiryService] Session revoked successfully - Socket event sent to client`);
      }

      console.log(''); // Empty line for readability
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
