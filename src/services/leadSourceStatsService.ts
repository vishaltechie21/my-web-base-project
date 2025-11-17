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
  static async getLeadSourceStats({
    organizationId,
    agentId
  }: {
    organizationId?: string
    agentId?: string
  }): Promise<LeadSourceStatsResponse> {
    try {
      let query = supabase
        .from('leads')
        .select('ad_platform, lead_source')
        // Include both leads and deals in the count

      // Filter by organization if provided
      if (organizationId) {
        query = query.eq('organization_id', organizationId)
      }

      if (agentId) {
        query = query.eq('assigned_to', agentId)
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
   * Debug function to show which leads fall into each category
   */
  static debugLeadCategorization(organizationId?: string): void {
    console.log('🔍 DEBUG: Lead Source Categorization Analysis')
    console.log('==========================================')

    // This would need to be called from the component to show actual data
    console.log('📊 Categories and their matching criteria:')
    console.log('• Website: ad_platform === "website"')
    console.log('• Google: lead_source contains "google" or "ads"')
    console.log('• Meta: lead_source contains "facebook" or "meta"')
    console.log('• Manual: lead_source contains "manual", "cold call", "external referral", or "web research"')
    console.log('• Import Lead: lead_source contains "import", "upload", "excel", or "csv"')
    console.log('• IVR Incoming: lead_source contains "inbound" or "ivr"')
    console.log('• Other: All sources that don\'t match the above categories')
    console.log('')
    console.log('📝 Common lead sources that fall into "Other":')
    console.log('• Advertisement')
    console.log('• Cold Call')
    console.log('• Employee Referral')
    console.log('• External Referral')
    console.log('• Online Store')
    console.log('• Partner')
    console.log('• Public Relations')
    console.log('• Sales Email Alias')
    console.log('• Seminar Partner')
    console.log('• Internal Seminar')
    console.log('• Trade Show')
    console.log('• Web Download')
    console.log('• Twitter')
    console.log('• LinkedIn Ads')
    console.log('• X Ads')
    console.log('• Excel Import')
    console.log('• Any custom lead sources not matching the patterns above')
  }

  /**
   * Get categorized lead sources (grouping similar sources) - 6 categories
   * Website category comes from ad_platform, others from lead_source
   */
  static categorizeLeadSources(stats: LeadSourceStats[]): LeadSourceStats[] {
    const categorized: Record<string, LeadSourceStats> = {}
    const manualSources: Record<string, number> = {}

    stats.forEach(stat => {
      const source = stat.source.toLowerCase()
      let category = ''

      // Check if it's already a direct category (like "Website" from ad_platform)
      if (source === 'website') {
        category = 'Website'
      } else {
        // Check if it should be grouped into Manual category
        const isManualSource =
          source === 'cold call' ||
          source === 'external referral' ||
          source === 'manual' ||
          source === 'manual entry' ||
          source === 'web research' ||
          source.includes('manual')

        if (isManualSource) {
          category = 'Manual'
          // Track the individual source counts for Manual subcategories
          manualSources[stat.source] = (manualSources[stat.source] || 0) + stat.count
        } else if (source.includes('facebook') || source.includes('meta')) {
          category = 'Meta'
        } else if (source.includes('google') || source.includes('ads')) {
          category = 'Google'
        } else if (source.includes('import') || source.includes('upload') ||
          source.includes('excel') || source.includes('csv')) {
          category = 'Import Lead'
        } else if (source.includes('inbound') || source.includes('ivr')) {
          category = 'IVR Incoming'
        } else {
          // Skip sources that don't match any category
          return
        }
      }

      // Process all sources (excluding "Other")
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
    })

    // Ensure all categories are present, even with 0 counts (excluding "Other")
    const requiredCategories = ['Website', 'Google', 'Meta', 'Manual', 'Import Lead', 'IVR Incoming']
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