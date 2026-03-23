import { API_BASE_URL } from '../api';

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

export class LeadSourceStatsService {
  static async getLeadSourceStats({
    organizationId,
    agentId
  }: {
    organizationId?: string;
    agentId?: string;
  }): Promise<LeadSourceStatsResponse> {
    try {
      const url = new URL(`${API_BASE_URL}/api/leads/lead-source-stats`);
      if (organizationId) url.searchParams.append('organizationId', organizationId);
      if (agentId) url.searchParams.append('agentId', agentId);

      const authData = localStorage.getItem('supabase.auth.token');
      let token = '';
      if (authData) {
        const parsed = JSON.parse(authData);
        token = parsed.currentSession?.access_token || '';
      }

      const response = await fetch(url.toString(), {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch lead source stats');
      }

      const data = await response.json();
      return { stats: data.stats, total: data.total };
    } catch (error) {
      console.error('Error fetching lead source stats:', error);
      return { stats: [], total: 0 };
    }
  }

  static categorizeLeadSources(stats: LeadSourceStats[]): LeadSourceStats[] {
    const categorized: Record<string, LeadSourceStats> = {};

    stats.forEach(stat => {
      const source = stat.source.toLowerCase();
      let category = '';

      if (source === 'other') category = 'Other';
      else if (source === 'website') category = 'Website';
      else if (source === 'tata tale' || source.includes('tata') || source.includes('inbound') || source.includes('ivr')) category = 'Tata Tele';
      else if (source.includes('housing')) category = 'Housing';
      else if (source.includes('callerdesk')) category = 'CallerDesk';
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

    const requiredCategories = ['Website', 'Google', 'Meta', 'Tata Tele', 'Housing', 'CallerDesk', 'Manual Entry', 'Excel Import'];
    const result: LeadSourceStats[] = requiredCategories.map(category => (categorized[category] || { source: category, count: 0, percentage: 0 }));

    if (categorized['Other']) result.push(categorized['Other']);
    else result.push({ source: 'Other', count: 0, percentage: 0 });

    return result;
  }

  static debugLeadCategorization(_organizationId?: string): void {
    // Intentionally no-op in production flow.
  }
}
