import { supabase } from '../../supabase/lib/supabase'

export interface LeadSourceStats {
  source: string
  count: number
  percentage: number
  subSources?: { name: string; count: number }[]
}

export interface LeadSourceStatsResponse {
  stats: LeadSourceStats[]
  total: number
}

/**
 * Service for fetching mixed lead source statistics (Website from ad_platform, others from lead_source)
 */
export class LeadSourceStatsService {
  /**
   * Fetch mixed lead source statistics with counts and percentages
   * Website data comes from ad_platform column, others from lead_source column
   */
  static async getLeadSourceStats(organizationId?: string): Promise<LeadSourceStatsResponse> {
    try {
      let query = supabase
        .from('leads')
        .select('ad_platform, lead_source')

      // Filter by organization if provided
      if (organizationId) {
        query = query.eq('organization_id', organizationId)
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching lead source stats:', error)
        return { stats: [], total: 0 }
      }

      // Process the data to get counts
      const sourceCounts: Record<string, number> = {}
      let total = 0

      data?.forEach(lead => {
        // For Website category, use ad_platform
        if (lead.ad_platform === 'website') {
          sourceCounts['Website'] = (sourceCounts['Website'] || 0) + 1
        } else {
          // For all other categories, use lead_source
          const source = lead.lead_source || 'Unknown'
          sourceCounts[source] = (sourceCounts[source] || 0) + 1
        }
        total++
      })

      // Convert to array and calculate percentages
      const stats: LeadSourceStats[] = Object.entries(sourceCounts)
        .map(([source, count]) => ({
          source,
          count,
          percentage: total > 0 ? Math.round((count / total) * 100) : 0
        }))
        .sort((a, b) => b.count - a.count) // Sort by count descending

      return { stats, total }
    } catch (error) {
      console.error('Error fetching lead source stats:', error)
      return { stats: [], total: 0 }
    }
  }

  /**
   * Get categorized lead sources (grouping similar sources) - Only 5 specific categories
   * Website category comes from ad_platform, others from lead_source
   */
  static categorizeLeadSources(stats: LeadSourceStats[]): LeadSourceStats[] {
    const categorized: Record<string, LeadSourceStats> = {}

    stats.forEach(stat => {
      const source = stat.source.toLowerCase()
      let category = ''

      // Check if it's already a direct category (like "Website" from ad_platform)
      if (source === 'website') {
        category = 'Website'
      } else {
        // Categorize other sources into the remaining 4 categories
        if (source.includes('facebook') || source.includes('meta')) {
          category = 'Meta'
        } else if (source.includes('google') || source.includes('ads')) {
          category = 'Google'
        } else if (source.includes('chat') || source.includes('live chat')) {
          category = 'Chat'
        } else if (source.includes('import') || source.includes('upload') || 
                   source.includes('excel') || source.includes('csv')) {
          category = 'Import Lead'
        }
      }

      // Only process if it matches one of our 5 categories
      if (category) {
        if (categorized[category]) {
          categorized[category].count += stat.count
          categorized[category].percentage += stat.percentage
        } else {
          categorized[category] = {
            source: category,
            count: stat.count,
            percentage: stat.percentage
          }
        }
      }
    })

    // Ensure all 5 categories are present, even with 0 counts
    const requiredCategories = ['Website', 'Google', 'Meta', 'Chat', 'Import Lead']
    const result: LeadSourceStats[] = []

    requiredCategories.forEach(category => {
      if (categorized[category]) {
        result.push(categorized[category])
      } else {
        result.push({
          source: category,
          count: 0,
          percentage: 0
        })
      }
    })

    return result
  }
}
