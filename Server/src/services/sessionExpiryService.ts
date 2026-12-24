import { supabase } from '../config/database.js';
import { NotificationSocketService } from './notificationSocketService.js';

export class SessionExpiryService {
  private static intervalId: NodeJS.Timeout | null = null;
  private static readonly CHECK_INTERVAL = 5 * 60 * 1000;
  // Inactivity timeout: 7 days (604,800,000 ms) default, configurable via env
  private static readonly INACTIVITY_TIMEOUT = process.env.SESSION_INACTIVITY_TIMEOUT_MS
    ? parseInt(process.env.SESSION_INACTIVITY_TIMEOUT_MS, 10)
    : 7 * 24 * 60 * 60 * 1000;

  static start(): void {
    if (this.intervalId) {
      return;
    }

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
    }
  }

  private static async checkInactiveSessions(): Promise<void> {
    try {
      const now = new Date();
      const inactivityThreshold = new Date(now.getTime() - this.INACTIVITY_TIMEOUT);

      const { data: inactiveSessions, error } = await supabase
        .from('user_sessions')
        .select('id, user_id, login_at, last_activity_at')
        .eq('is_active', true)
        .lt('last_activity_at', inactivityThreshold.toISOString());

      if (error) {
        return;
      }

      const { data: allActiveSessions } = await supabase
        .from('user_sessions')
        .select('id, user_id, login_at, last_activity_at')
        .eq('is_active', true);

      if (allActiveSessions && allActiveSessions.length > 0) {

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
          } else {
          }
        }
      }

      if (!inactiveSessions || inactiveSessions.length === 0) {
        return;
      }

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
          continue;
        }

        NotificationSocketService.emitSessionRevoked(session.user_id, session.id);
      }
    } catch (error) {
    }
  }

  static getConfig(): { checkIntervalMs: number; inactivityTimeoutMs: number } {
    return {
      checkIntervalMs: this.CHECK_INTERVAL,
      inactivityTimeoutMs: this.INACTIVITY_TIMEOUT
    };
  }
}
