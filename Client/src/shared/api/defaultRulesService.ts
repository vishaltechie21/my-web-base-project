import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { runAtMostEvery, TEN_MINUTES_MS } from '@shared/utils/runAtMostEvery'

export class DefaultRulesService {
  /**
   * Initialize default rules and add agents (call this when organization first accesses rules)
   */
  static async initializeDefaultRules(organizationId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules/initialize`, {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ organizationId })
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to initialize default rules');
      }
    } catch (error) {
      console.error('Error initializing default rules:', error);
      throw error;
    }
  }

  /**
   * Backward-compatible alias used by pages that still call ensureDefaultRules.
   */
  static async ensureDefaultRules(organizationId: string): Promise<void> {
    await runAtMostEvery(TEN_MINUTES_MS, `default-rules:${organizationId}`, () =>
      this.initializeDefaultRules(organizationId)
    )
  }
}
