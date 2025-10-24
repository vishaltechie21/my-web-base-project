import axios from 'axios';

export class KeepAliveService {
  // private static readonly RENDER_URL = process.env.RENDER_URL || 'https://rushclick-crm.onrender.com';
  private static readonly RENDER_URL = process.env.RENDER_URL || 'https://rushclick-crm-doh0.onrender.com';
  private static readonly KEEP_ALIVE_INTERVAL = 10 * 60 * 1000; // 10 minutes (well under 15min timeout)
  private static intervalId: NodeJS.Timeout | null = null;

  /**
   * Start the keep-alive service to prevent Render cold starts
   */
  static start(): void {
    if (this.intervalId) {
      console.log('🔄 Keep-alive service already running');
      return;
    }

    console.log('🚀 Starting keep-alive service for Render...');
    console.log(`📍 Target URL: ${this.RENDER_URL}`);
    console.log(`⏰ Interval: ${this.KEEP_ALIVE_INTERVAL / 1000} seconds`);

    this.intervalId = setInterval(async () => {
      try {
        await this.pingServer();
      } catch (error) {
        console.error('❌ Keep-alive ping failed:', error);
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
      console.log('🛑 Keep-alive service stopped');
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
      
      console.log('✅ Keep-alive ping successful:', response.status);
    } catch (error: any) {
      if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
        console.log('⏳ Server might be starting up, will retry next interval');
      } else if (error.response?.status === 502) {
        console.log('⏳ Service starting up (502), will retry next interval');
      } else {
        console.error('❌ Keep-alive ping error:', error.message);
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
      console.error('❌ Manual ping failed:', error);
      return false;
    }
  }
}
