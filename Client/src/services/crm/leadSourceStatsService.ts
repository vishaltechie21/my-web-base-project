import { API_BASE_URL, getAuthHeaders } from '@core/http/api';

export interface LeadSourceStats {
  source: string;
  count: number;
  percentage: number;
  subSources?: { name: string; count: number }[];
}

export interface LeadSourceStatsResponse {
  stats: LeadSourceStats[];
  total: number;
}

const statsCache: Record<string, { data: LeadSourceStatsResponse; timestamp: number } | undefined> = {};
const statsInFlight: Record<string, Promise<LeadSourceStatsResponse> | undefined> = {};
const STATS_TTL_MS = 60000;

export class LeadSourceStatsService {
  static async getLeadSourceStats({
    organizationId,
    agentId
  }: {
    organizationId?: string;
    agentId?: string;
  }): Promise<LeadSourceStatsResponse> {
    const cacheKey = `${organizationId || 'all'}_${agentId || 'all'}`;
    const cached = statsCache[cacheKey];
    if (cached && Date.now() - cached.timestamp < STATS_TTL_MS) {
      return cached.data;
    }

    const inFlight = statsInFlight[cacheKey];
    if (inFlight) {
      return inFlight;
    }

    statsInFlight[cacheKey] = (async () => {
      try {
        const url = new URL(`${API_BASE_URL}/api/leads/lead-source-stats`);
        if (organizationId) url.searchParams.append('organizationId', organizationId);
        if (agentId) url.searchParams.append('agentId', agentId);

        const response = await fetch(url.toString(), {
          headers: getAuthHeaders()
        });

        if (!response.ok) {
          throw new Error('Failed to fetch lead source stats');
        }

        const data = await response.json();
        const result = { stats: data.stats || [], total: data.total || 0 };
        statsCache[cacheKey] = { data: result, timestamp: Date.now() };
        return result;
      } catch (error) {
        console.error('Error fetching lead source stats:', error);
        return { stats: [], total: 0 };
      } finally {
        delete statsInFlight[cacheKey];
      }
    })();

    return statsInFlight[cacheKey];
  }

  static categorizeLeadSources(stats: LeadSourceStats[]): LeadSourceStats[] {
    const categorized: Record<string, LeadSourceStats> = {};

    stats.forEach(stat => {
      const source = stat.source.toLowerCase();
      let category = '';

      if (source === 'other') category = 'Other';
      else if (source === 'website') category = 'Website';
      else if (source === 'tata tale' || source.includes('tata')) category = 'Tata Tele';
      else if (source.includes('housing')) category = 'Housing';
      else if (source.includes('callerdesk')) category = 'CallerDesk';
      else if (source.includes('ivrwale') || source.includes('ivr wale') || source.includes('ivrwala') || source.includes('ivr wala')) category = 'IVRWale';
      else if (source.includes('inbound') || source.includes('ivr')) category = 'Other';
      else if (source.includes('facebook') || source.includes('meta')) category = 'Meta';
      else if (source.includes('google') || source.includes('ads')) category = 'Google';
      else if (source.includes('import') || source.includes('upload') || source.includes('excel') || source.includes('csv')) category = 'Excel Import';
      else category = 'Manual Entry';

      if (categorized[category]) {
        categorized[category].count += stat.count;
        categorized[category].percentage += stat.percentage;
      } else {
        categorized[category] = { source: category, count: stat.count, percentage: stat.percentage };
      }
    });

    const requiredCategories = ['Website', 'Google', 'Meta', 'Housing', 'CallerDesk', 'IVRWale', 'Manual Entry', 'Excel Import'];
    const result: LeadSourceStats[] = requiredCategories.map(category => (categorized[category] || { source: category, count: 0, percentage: 0 }));

    if (categorized['Other']) result.push(categorized['Other']);
    else result.push({ source: 'Other', count: 0, percentage: 0 });

    return result;
  }

  static debugLeadCategorization(_organizationId?: string): void {
    // Intentionally no-op in production flow.
  }
}
