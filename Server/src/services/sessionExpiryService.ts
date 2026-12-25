import { supabase } from '../config/database.js';
import { NotificationSocketService } from './notificationSocketService.js';

export class SessionExpiryService {
  private static intervalId: NodeJS.Timeout | null = null;
  private static readonly CHECK_INTERVAL = 5 * 60 * 1000;
  // Match the 7-day JWT lifetime (override with SESSION_INACTIVITY_TIMEOUT_MS if needed).
  private static readonly DEFAULT_INACTIVITY_TIMEOUT = 7 * 24 * 60 * 60 * 1000;
  private static readonly INACTIVITY_TIMEOUT = (() => {
    const raw = process.env.SESSION_INACTIVITY_TIMEOUT_MS;
    if (!raw) return SessionExpiryService.DEFAULT_INACTIVITY_TIMEOUT;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0
      ? parsed
      : SessionExpiryService.DEFAULT_INACTIVITY_TIMEOUT;
  })();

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

      if (!inactiveSessions || inactiveSessions.length === 0) {
        return;
      }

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
