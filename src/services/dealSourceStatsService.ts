import { supabase } from '../../supabase/lib/supabase'

export interface DealSourceStats {
  source: string
  count: number
  percentage: number
  subSources?: { name: string; count: number }[]
}

export interface DealSourceStatsResponse {
  stats: DealSourceStats[]
  total: number
}

/**
 * Service for fetching mixed deal source statistics (Website from ad_platform, others from lead_source)
 * Only includes deals where is_deal = true
 */
export class DealSourceStatsService {
  /**
   * Fetch mixed deal source statistics with counts and percentages
   * Website data comes from ad_platform column, others from lead_source column
   * Only includes deals (is_deal = true)
   */
  static async getDealSourceStats({
    organizationId,
    agentId
  }: {
    organizationId?: string
    agentId?: string
  }): Promise<DealSourceStatsResponse> {
    try {

      // Use count queries for each source to bypass 1000 limit
      // Create separate queries for each count
      const buildCountQuery = (filters: { ad_platform?: string; lead_source?: string | string[]; lead_source_pattern?: string; excludeAdPlatform?: string }) => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Only include deals (is_deal = true)
        query = query.eq('is_deal', true)

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        if (filters.ad_platform) {
          query = query.eq('ad_platform', filters.ad_platform)
        }
        if (filters.lead_source) {
          if (Array.isArray(filters.lead_source)) {
            // Use 'in' for multiple exact matches
            query = query.in('lead_source', filters.lead_source)
          } else {
            query = query.eq('lead_source', filters.lead_source)
          }
        }
        if (filters.lead_source_pattern) {
          // Use ilike for pattern matching (case-insensitive)
          query = query.ilike('lead_source', filters.lead_source_pattern)
        }
        // Exclude specific ad_platform value (e.g., to avoid double counting Website deals)
        if (filters.excludeAdPlatform) {
          query = query.or(`ad_platform.neq.${filters.excludeAdPlatform},ad_platform.is.null`)
        }

        return query
      }

      // Get total count
      const totalQuery = buildCountQuery({})
      const { count: totalCount } = await totalQuery
      const total = totalCount || 0

      // Build queries that exclude Website deals to avoid double counting
      // Website deals are counted separately (from ad_platform = 'website' OR lead_source containing 'Website')
      const buildNonWebsiteQuery = (baseQuery: any) => {
        // Exclude deals that have ad_platform = 'website' OR lead_source containing 'Website'
        // We need: (ad_platform != 'website' OR ad_platform IS NULL) AND lead_source NOT ILIKE '%website%'
        // Use OR to include NULL ad_platform values, then exclude those with 'Website' in lead_source
        return baseQuery
          .or('ad_platform.neq.website,ad_platform.is.null')
          .not('lead_source', 'ilike', '%website%')
      }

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

        return buildNonWebsiteQuery(query)
      }

      // Build queries with pattern matching for better coverage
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
        return buildNonWebsiteQuery(query)
      }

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
        return buildNonWebsiteQuery(query)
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
        return buildNonWebsiteQuery(query)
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
        return buildNonWebsiteQuery(query)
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
        return buildNonWebsiteQuery(query)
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
        buildIVRQuery(), // Tata Tale (excluding Website)
        buildHousingQuery(), // Housing (excluding Website)
      ]

      const results = await Promise.all(countPromises)

      const sourceCounts: Record<string, number> = {}

      // Website count (from ad_platform)
      const websiteCount = results[0]?.count || 0
      sourceCounts['Website'] = websiteCount

      // Google count (excluding Website deals)
      const googleCount = results[1]?.count || 0
      sourceCounts['Google'] = googleCount

      // Meta count (excluding Website deals)
      const metaCount = results[2]?.count || 0
      sourceCounts['Meta'] = metaCount

      // Manual count (excluding Website deals) - will be included in Other
      const manualCount = results[3]?.count || 0

      // Import Lead count (excluding Website deals) - will be included in Other
      const importCount = results[4]?.count || 0

      // Tata Tale count (excluding Website deals)
      const ivrCount = results[5]?.count || 0
      sourceCounts['Tata Tale'] = ivrCount

      // Housing count (excluding Website deals)
      const housingCount = results[6]?.count || 0
      sourceCounts['Housing'] = housingCount

      // Calculate categorized sum (Website + Google + Meta + Tata Tale + Housing)
      const categorizedSum = Object.values(sourceCounts).reduce((sum, count) => sum + count, 0)

      // Calculate "Other" category
      // Other includes: Manual + Import Lead + any deals that don't match any category
      // Other = total - categorizedSum
      // This works because Manual and Import are not in categorizedSum, so they'll be in the difference
      const otherCount = Math.max(0, total - categorizedSum)
      sourceCounts['Other'] = otherCount

      // Ensure all required categories are present (even with 0 counts)
      const requiredCategories = ['Website', 'Google', 'Meta', 'Tata Tale', 'Housing', 'Other']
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
    } catch (error) {
      console.error('Error fetching deal source stats:', error)
      return { stats: [], total: 0 }
    }
  }

  /**
   * Debug function to show which deals fall into each category
   */
  static debugDealCategorization(organizationId?: string): void {
    console.log('🔍 DEBUG: Deal Source Categorization Analysis')
    console.log('==========================================')

    // This would need to be called from the component to show actual data
    console.log('📊 Categories and their matching criteria:')
    console.log('• Website: ad_platform === "website"')
    console.log('• Google: lead_source contains "google" or "ads"')
    console.log('• Meta: lead_source contains "facebook" or "meta"')
    console.log('• Manual: lead_source contains "manual", "cold call", "external referral", or "web research"')
    console.log('• Import Lead: lead_source contains "import", "upload", "excel", or "csv"')
    console.log('• Tata Tale: lead_source contains "inbound" or "ivr"')
    console.log('• Other: All sources that don\'t match the above categories')
    console.log('')
    console.log('📝 Common deal sources that fall into "Other":')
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
    console.log('• Any custom deal sources not matching the patterns above')
  }

  /**
   * Get categorized deal sources (grouping similar sources) - 6 categories
   * Website category comes from ad_platform, others from lead_source
   */
  static categorizeDealSources(stats: DealSourceStats[]): DealSourceStats[] {
    const categorized: Record<string, DealSourceStats> = {}
    const manualSources: Record<string, number> = {}

    stats.forEach(stat => {
      const source = stat.source.toLowerCase()
      let category = ''

      // Check if it's already a direct category (like "Website" from ad_platform)
      if (source === 'website') {
        category = 'Website'
      } else if (source.includes('housing')) {
        // Match housing.com, Housing, and any housing-related sources
        category = 'Housing'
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
          category = 'Other' // Manual goes to Other
          // Track the individual source counts for Manual subcategories
          manualSources[stat.source] = (manualSources[stat.source] || 0) + stat.count
        } else if (source.includes('facebook') || source.includes('meta')) {
          category = 'Meta'
        } else if (source.includes('google') || source.includes('ads')) {
          category = 'Google'
        } else if (source.includes('import') || source.includes('upload') ||
          source.includes('excel') || source.includes('csv')) {
          category = 'Other' // Import Lead goes to Other
        } else if (source.includes('inbound') || source.includes('ivr')) {
          category = 'Tata Tale'
        } else {
          // Sources that don't match any category go to "Other"
          category = 'Other'
        }
      }

      // Process all sources (including "Other")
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

    // Ensure all categories are present, even with 0 counts (including "Other" if it exists)
    const requiredCategories = ['Website', 'Google', 'Meta', 'Tata Tale', 'Housing']
    const result: DealSourceStats[] = []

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

    // Add "Other" category if it exists (includes Manual and Import Lead)
    if (categorized['Other']) {
      result.push(categorized['Other'])
    } else {
      // Always show Other card, even if count is 0
      result.push({
        source: 'Other',
        count: 0,
        percentage: 0
      })
    }

    return result
  }
}

