import { supabase } from '../../../supabase/lib/supabase'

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

// Removed unused SupabaseQueryBuilder interface - using inline query building instead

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

      // Use count queries for each source to bypass 1000 limit
      // Create separate queries for each count
      const buildCountQuery = (filters: { ad_platform?: string; lead_source?: string | string[]; lead_source_pattern?: string; excludeAdPlatform?: string }) => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Exclude leads that have been converted to deals
        query = query.or('is_deal.is.null,is_deal.eq.false')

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
        // Exclude specific ad_platform value (e.g., to avoid double counting Website leads)
        if (filters.excludeAdPlatform) {
          query = query.or(`ad_platform.neq.${filters.excludeAdPlatform},ad_platform.is.null`)
        }

        return query
      }

      // Get total count
      const totalQuery = buildCountQuery({})
      const { count: totalCount } = await totalQuery
      const total = totalCount || 0

      // Count queries for each source
      // Import Lead: match "Excel Import" and variations using OR condition
      const buildImportLeadQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Exclude leads that have been converted to deals
        query = query.or('is_deal.is.null,is_deal.eq.false')

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        // Match Excel Import, Import, Excel, CSV, Upload variations
        query = query.or('lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%')

        return query
      }

      // Housing: match "housing.com" and variations using pattern matching
      const buildHousingQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Exclude leads that have been converted to deals
        query = query.or('is_deal.is.null,is_deal.eq.false')

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }
        // Match housing.com, Housing, and any housing-related sources
        // Use OR to match both 'housing.com' and 'housing' patterns (matching filter logic)
        query = query.or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%')

        return query
      }

      const buildManualCountQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Exclude leads that have been converted to deals
        query = query.or('is_deal.is.null,is_deal.eq.false')

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }

        query = query.or([
          'lead_source.ilike.%manual%',
          'lead_source.eq.Manual Entry',
          'lead_source.eq.Manual',
          'lead_source.eq.Cold Call',
          'lead_source.eq.External Referral',
          'lead_source.eq.Web Research',
          'lead_source.ilike.%chat%'
        ].join(','))

        return query
      }

      // Build queries that exclude Website leads to avoid double counting
      // Website leads are counted separately (from ad_platform = 'website' OR lead_source containing 'Website')
      const buildNonWebsiteQuery = (baseQuery: ReturnType<typeof buildCountQuery>) => {

        return baseQuery
          .or('ad_platform.neq.website,ad_platform.is.null')
          .not('lead_source', 'ilike', '%website%')
      }

      // Build Google query excluding Website leads
      const buildGoogleQuery = () => {
        const query = buildCountQuery({ excludeAdPlatform: 'website' })
        // Added exclusions to avoid double counting Meta Ads leads that contain the word "Ads"
        return query
          .or('lead_source.ilike.%google%,lead_source.ilike.%ads%')
          .not('lead_source', 'ilike', '%facebook%')
          .not('lead_source', 'ilike', '%meta%')
      }

      // Build Meta query excluding Website leads
      const buildMetaQuery = () => {
        const query = buildCountQuery({ excludeAdPlatform: 'website' })
        return query.or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%')
      }

      // Build Manual query excluding Website leads
      const buildManualCountQueryExcludingWebsite = () => {
        const query = buildManualCountQuery()
        return buildNonWebsiteQuery(query)
      }

      // Build Import Lead query excluding Website leads
      const buildImportLeadQueryExcludingWebsite = () => {
        const query = buildImportLeadQuery()
        return buildNonWebsiteQuery(query)
      }

      // Build Tata Tele query - uses pattern matching like the filter
      // Note: This matches the filter query exactly, which doesn't exclude Website leads
      const buildTataTaleQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Exclude leads that have been converted to deals
        query = query.or('is_deal.is.null,is_deal.eq.false')

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }

        // Match leads where lead_source contains 'inbound' or 'ivr' (case-insensitive)
        // This matches "Inbound Call" leads from Tata Tele webhooks
        // This matches the filter query structure exactly (no Website exclusion)
        query = query.or('lead_source.ilike.%inbound%,lead_source.ilike.%ivr%')

        // Exclude CallerDesk leads (which also use Inbound Call source but have CallerDesk in description)
        query = query.not('description', 'ilike', '%callerdesk%')
        query = query.not('lead_source', 'ilike', '%callerdesk%')

        return query
      }

      // Build Housing query excluding Website leads
      const buildHousingQueryExcludingWebsite = () => {
        const query = buildHousingQuery()
        return buildNonWebsiteQuery(query)
      }

      // Build CallerDesk query - uses pattern matching like the filter
      const buildCallerDeskQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Exclude leads that have been converted to deals
        query = query.or('is_deal.is.null,is_deal.eq.false')

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }

        // Match leads where lead_source or description contains 'callerdesk' (case-insensitive)
        query = query.or('lead_source.ilike.%callerdesk%,description.ilike.%callerdesk%')

        return query
      }

      // Build Website query - includes both ad_platform = 'website' AND lead_source containing 'Website'
      const buildWebsiteQuery = () => {
        let query = supabase.from('leads').select('id', { count: 'exact', head: true })

        // Exclude leads that have been converted to deals
        query = query.or('is_deal.is.null,is_deal.eq.false')

        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        }
        if (agentId) {
          query = query.eq('assigned_to', agentId)
        }

        // Count leads where ad_platform = 'website' OR lead_source contains 'Website'
        query = query.or('ad_platform.eq.website,lead_source.ilike.%website%')

        return query
      }

      const countPromises = [
        buildWebsiteQuery(), // Website (from ad_platform OR lead_source containing 'Website')
        buildGoogleQuery(), // Google (excluding Website)
        buildMetaQuery(), // Meta (excluding Website)
        buildManualCountQueryExcludingWebsite(), // Manual (excluding Website)
        buildImportLeadQueryExcludingWebsite(), // Import Lead (excluding Website)
        buildTataTaleQuery(), // Tata Tele (excluding Website)
        buildHousingQueryExcludingWebsite(), // Housing (excluding Website)
        buildCallerDeskQuery(), // CallerDesk (excluding Website)
      ]

      const results = await Promise.all(countPromises)

      const sourceCounts: Record<string, number> = {}

      // Website count (from ad_platform)
      const websiteCount = results[0]?.count || 0
      sourceCounts['Website'] = websiteCount

      // Google count (excluding Website leads)
      const googleCount = results[1]?.count || 0
      sourceCounts['Google'] = googleCount

      // Meta count (excluding Website leads)
      const metaCount = results[2]?.count || 0
      sourceCounts['Meta'] = metaCount

      // Manual count (excluding Website leads)
      const manualCount = results[3]?.count || 0
      sourceCounts['Manual Entry'] = manualCount

      // Excel Import count (excluding Website leads)
      const importCount = results[4]?.count || 0
      sourceCounts['Excel Import'] = importCount

      // Tata Tele count (matches filter query - includes all leads with 'inbound' or 'ivr' in lead_source)
      const ivrCount = results[5]?.count || 0
      sourceCounts['Tata Tele'] = ivrCount

      // Housing count (excluding Website leads)
      const housingCount = results[6]?.count || 0
      sourceCounts['Housing'] = housingCount

      // CallerDesk count
      const callerDeskCount = results[7]?.count || 0
      sourceCounts['CallerDesk'] = callerDeskCount

      // Calculate categorized sum (Website + Google + Meta + Tata Tele + Housing + Manual + Import)
      const categorizedSum = Object.values(sourceCounts).reduce((sum, count) => sum + count, 0)

      // Calculate "Other" category
      // Other includes: any leads that don't match any category above
      const otherCount = Math.max(0, total - categorizedSum)
      sourceCounts['Other'] = otherCount

      // Ensure all required categories are present (even with 0 counts)
      const requiredCategories = ['Website', 'Google', 'Meta', 'Tata Tele', 'Housing', 'CallerDesk', 'Manual Entry', 'Excel Import', 'Other']
      requiredCategories.forEach(category => {
        if (!(category in sourceCounts)) {
          sourceCounts[category] = 0
        }
      })

      // Convert to array and calculate percentages
      const stats: LeadSourceStats[] = Object.entries(sourceCounts)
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
      console.error('Error fetching lead source stats:', error)
      return { stats: [], total: 0 }
    }
  }

  /**
   * Debug function to show which leads fall into each category
   */
  static debugLeadCategorization(_organizationId?: string): void {
    console.log('🔍 DEBUG: Lead Source Categorization Analysis')
    console.log('==========================================')

    // This would need to be called from the component to show actual data
    console.log('📊 Categories and their matching criteria:')
    console.log('• Website: ad_platform === "website"')
    console.log('• Google: lead_source contains "google" or "ads"')
    console.log('• Meta: lead_source contains "facebook" or "meta"')
    console.log('• Manual: lead_source contains "manual", "cold call", "external referral", or "web research"')
    console.log('• Import Lead: lead_source contains "import", "upload", "excel", or "csv"')
    console.log('• Tata Tele: lead_source contains "inbound" or "ivr"')
    console.log('• CallerDesk: lead_source or description contains "callerdesk"')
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

      // Handle "Other" category - pass it through as-is
      if (source === 'other') {
        category = 'Other'
      } else if (source === 'website') {
        // Check if it's already a direct category (like "Website" from ad_platform)
        category = 'Website'
      } else if (source === 'tata tale' || source.includes('tata')) {
        // Handle Tata Tele category - check for exact match first, then pattern match
        category = 'Tata Tele'
      } else if (source.includes('housing')) {
        // Match housing.com, Housing, and any housing-related sources
        category = 'Housing'
      } else if (source.includes('callerdesk')) {
        category = 'CallerDesk'
      } else {
        // Check if it should be grouped into Manual category
        const isManualSource =
          source === 'cold call' ||
          source === 'external referral' ||
          source === 'manual' ||
          source === 'manual entry' ||
          source === 'web research' ||
          source.includes('manual') ||
          source === 'chat'

        if (isManualSource) {
          category = 'Manual Entry' // Manual goes to Manual Entry
          // Track the individual source counts for Manual subcategories
          manualSources[stat.source] = (manualSources[stat.source] || 0) + stat.count
        } else if (source.includes('facebook') || source.includes('meta')) {
          category = 'Meta'
        } else if (source.includes('google') || source.includes('ads')) {
          category = 'Google'
        } else if (source.includes('import') || source.includes('upload') ||
          source.includes('excel') || source.includes('csv')) {
          category = 'Excel Import' // Import Lead goes to Excel Import
        } else if (source.includes('inbound') || source.includes('ivr')) {
          category = 'Tata Tele'
        } else {
          // Skip sources that don't match any category (they should be in "Other" already)
          return
        }
      }

      // Process all sources including "Other"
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

    // Ensure all categories are present, even with 0 counts
    // Include "Other" if it exists, but don't force it to show with 0 count
    const requiredCategories = ['Website', 'Google', 'Meta', 'Tata Tele', 'Housing', 'CallerDesk', 'Manual Entry', 'Excel Import']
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
