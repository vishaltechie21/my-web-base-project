import { API_BASE_URL } from '../api';

export interface DealSourceStats {
  source: string;
  count: number;
  percentage: number;
  subSources?: { name: string; count: number }[];
}

export interface DealSourceStatsResponse {
  stats: DealSourceStats[];
  total: number;
}

export class DealSourceStatsService {
  static async getDealSourceStats({
    organizationId,
    agentId
  }: {
    organizationId?: string;
    agentId?: string;
  }): Promise<DealSourceStatsResponse> {
    try {
      const url = new URL(`${API_BASE_URL}/api/leads/deal-source-stats`);
      if (organizationId) url.searchParams.append('organizationId', organizationId);
      if (agentId) url.searchParams.append('agentId', agentId);

      const authData = localStorage.getItem('supabase.auth.token');
      let token = '';
      if (authData) {
        const parsed = JSON.parse(authData);
        token = parsed.currentSession?.access_token || '';
      }

<<<<<<< HEAD
      const response = await fetch(url.toString(), {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
=======
      // Get total count
      const totalQuery = buildCountQuery()
      const { count: totalCount } = await totalQuery
      const total = totalCount || 0
>>>>>>> 65250fec2114870735df148387e53ea7984a9f6e

      if (!response.ok) {
        throw new Error('Failed to fetch deal source stats');
      }

<<<<<<< HEAD
      const data = await response.json();
      return { stats: data.stats, total: data.total };
=======
      // Count queries for each source
      // Import Lead: match "Excel Import" and variations using OR condition
      const buildImportLeadQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Only include deals (is_deal = true)
        query = query.eq('is_deal', true)

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        // Match Excel Import, Import, Excel, CSV, Upload variations
        query = query.or('lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%')

        return addNonWebsiteFilters(query)
      }

      // Build Google query excluding Website leads
      const buildGoogleQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })
        query = query.eq('is_deal', true)
        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        query = query.or('lead_source.ilike.%google%,lead_source.ilike.%ads%')
          .not('lead_source', 'ilike', '%meta%')
          .not('lead_source', 'ilike', '%facebook%')
        return addNonWebsiteFilters(query)
      }

      // Build Meta query excluding Website leads
      const buildMetaQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })
        query = query.eq('is_deal', true)
        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        query = query.or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%')
        return addNonWebsiteFilters(query)
      }

      const buildManualQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })
        query = query.eq('is_deal', true)
        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        query = query.or('lead_source.ilike.%manual%,lead_source.eq.Manual Entry,lead_source.eq.Manual,lead_source.eq.Cold Call,lead_source.eq.External Referral,lead_source.eq.Web Research')
        return addNonWebsiteFilters(query)
      }

      const buildIVRQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })
        query = query.eq('is_deal', true)
        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        // Match leads where lead_source contains 'inbound' or 'ivr' (case-insensitive)
        // This matches "Inbound Call" leads from Tata Tele webhooks
        query = query.or('lead_source.ilike.%inbound%,lead_source.ilike.%ivr%')
        return addNonWebsiteFilters(query)
      }

      const buildHousingQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })
        query = query.eq('is_deal', true)
        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        // Match housing.com, Housing, and any housing-related sources
        // Use OR to match both 'housing.com' and 'housing' patterns (matching filter logic)
        query = query.or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%')
        return addNonWebsiteFilters(query)
      }

      // Build Website query - includes both ad_platform = 'website' AND lead_source containing 'Website'
      const buildWebsiteQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Only include deals (is_deal = true)
        query = query.eq('is_deal', true)

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }

        // Count deals where ad_platform = 'website' OR lead_source contains 'Website'
        query = query.or('ad_platform.eq.website,lead_source.ilike.%website%')

        return query
      }

      const countPromises = [
        buildWebsiteQuery(), // Website (from ad_platform OR lead_source containing 'Website')
        buildGoogleQuery(), // Google (excluding Website)
        buildMetaQuery(), // Meta (excluding Website)
        buildManualQuery(), // Manual (excluding Website)
        buildImportLeadQuery(), // Import Lead (excluding Website)
        buildIVRQuery(), // Tata Tele (excluding Website)
        buildHousingQuery(), // Housing (excluding Website)
      ]

      const results = await Promise.all(countPromises)

      const sourceCounts: Record<string, number> = 

      // Website count (from ad_platform)
      const websiteCount = results[0]?.count || 0
      sourceCounts['Website'] = websiteCount

      // Google count (excluding Website deals)
      const googleCount = results[1]?.count || 0
      sourceCounts['Google'] = googleCount

      // Meta count (excluding Website deals)
      const metaCount = results[2]?.count || 0
      sourceCounts['Meta'] = metaCount

      // Manual count (excluding Website deals)
      const manualCount = results[3]?.count || 0
      sourceCounts['Manual Entry'] = manualCount

      // Import Lead count (excluding Website deals)
      const importCount = results[4]?.count || 0
      sourceCounts['Excel Import'] = importCount

      // Tata Tele count (excluding Website deals)
      const ivrCount = results[5]?.count || 0
      sourceCounts['Tata Tele'] = ivrCount

      // Housing count (excluding Website deals)
      const housingCount = results[6]?.count || 0
      sourceCounts['Housing'] = housingCount

      // Calculate categorized sum (Website + Google + Meta + Tata Tele + Housing + Manual + Import)
      const categorizedSum = Object.values(sourceCounts).reduce((sum, count) => sum + count, 0)

      // Calculate "Other" category
      // Other includes: any deals that don't match any category above
      const otherCount = Math.max(0, total - categorizedSum)
      sourceCounts['Other'] = otherCount

      // Ensure all required categories are present (even with 0 counts)
      const requiredCategories = ['Website', 'Google', 'Meta', 'Tata Tele', 'Housing', 'Manual Entry', 'Excel Import', 'Other']
      requiredCategories.forEach(category => {
        if (!(category in sourceCounts)) {
          sourceCounts[category] = 0
        }
      })

      // Convert to array and calculate percentages
      const stats: DealSourceStats[] = Object.entries(sourceCounts)
        .filter(([source]) => requiredCategories.includes(source)) // Only include required categories
        .map(([source, count]) => ({
          source,
          count,
          percentage: total > 0 ? Math.round((count / total) * 100) : 0
        }))
        .sort((a, b) => {
          // Sort: Other always last, then by count descending
          if (a.source === 'Other') return 1
          if (b.source === 'Other') return -1
          return b.count - a.count
        })

      return { stats, total }
>>>>>>> 65250fec2114870735df148387e53ea7984a9f6e
    } catch (error) {
      console.error('Error fetching deal source stats:', error);
      return { stats: [], total: 0 };
    }
  }

  static categorizeDealSources(stats: DealSourceStats[]): DealSourceStats[] {
<<<<<<< HEAD
    const categorized: Record<string, DealSourceStats> = {};
=======
    const categorized: Record<string, DealSourceStats> = 
    const manualSources: Record<string, number> = 
>>>>>>> 65250fec2114870735df148387e53ea7984a9f6e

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
    const result: DealSourceStats[] = requiredCategories.map(category => (categorized[category] || { source: category, count: 0, percentage: 0 }));

    if (categorized['Other']) result.push(categorized['Other']);
    else result.push({ source: 'Other', count: 0, percentage: 0 });

    return result;
  }
}
