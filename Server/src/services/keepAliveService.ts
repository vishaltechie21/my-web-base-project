import axios from 'axios';

const VERBOSE_SERVER_LOGS = process.env.VERBOSE_SERVER_LOGS === 'true';
const debugLog = (...args: unknown[]): void => {
  if (VERBOSE_SERVER_LOGS) {
    console.log(...args);
  }
};

export class KeepAliveService {
  private static readonly RENDER_URL = process.env.RENDER_URL || 'https://maxpine-crm-es6v.onrender.com';
  private static readonly KEEP_ALIVE_INTERVAL = 14 * 60 * 1000; // 14 minutes (less than 15min timeout)
  private static intervalId: NodeJS.Timeout | null = null;

  /**
   * Start the keep-alive service to prevent Render cold starts
   */
  static start(): void {
    if (this.intervalId) {
  
      debugLog('🔄 Keep-alive service already running');
      return;
    }

    debugLog('🚀 Starting keep-alive service for Render...');
    debugLog(`📍 Target URL: ${this.RENDER_URL}`);
    debugLog(`⏰ Interval: ${this.KEEP_ALIVE_INTERVAL / 1000} seconds`);

  
      return;
    }

 
    this.intervalId = setInterval(async () => {
      try {
        await this.pingServer();
      } catch (error) {
        if (VERBOSE_SERVER_LOGS) {
          console.error('❌ Keep-alive ping failed:', error);
        }
      }
    }, this.KEEP_ALIVE_INTERVAL);

    // Initial ping with delay to ensure service is ready
    setTimeout(() => {
      this.pingServer();
    }, 5000);
  }

  /**
   * Stop the keep-alive service
   */
  static stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
  
      debugLog('🛑 Keep-alive service stopped');
  
 
    }
  }

  /**
   * Ping the server to keep it warm
   */
  private static async pingServer(): Promise<void> {
    try {
      const response = await axios.get(`${this.RENDER_URL}/health`, {
        timeout: 10000 // 10 second timeout
      });

  
      debugLog('✅ Keep-alive ping successful:', response.status);
    } catch (error: unknown) {
      if ((error as { code?: string }).code === 'ECONNREFUSED' || (error as { code?: string }).code === 'ETIMEDOUT') {
        debugLog('⏳ Server might be starting up, will retry next interval');
      } else if ((error as { response?: { status?: number } }).response?.status === 502) {
        debugLog('⏳ Service starting up (502), will retry next interval');
      } else {
        if (VERBOSE_SERVER_LOGS) {
          console.error('❌ Keep-alive ping error:', (error as { message?: string }).message);
        }
  
    } catch (error: unknown) {
      if ((error as { code?: string }).code === 'ECONNREFUSED' || (error as { code?: string }).code === 'ETIMEDOUT') {
      } else if ((error as { response?: { status?: number } }).response?.status === 502) {
 
      }
    }
  }

  /**
   * Manual ping for testing
   */
  static async manualPing(): Promise<boolean> {
    try {
      await this.pingServer();
      return true;
    } catch (error) {
      if (VERBOSE_SERVER_LOGS) {
        console.error('❌ Manual ping failed:', error);
      }
      return false;
    }
  }
}