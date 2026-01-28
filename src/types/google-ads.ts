// Google Ads Management Types (Frontend)

// Campaign types
export interface GoogleAdsCampaign {
  campaignId: string;
  campaignName: string;
  status: 'ENABLED' | 'PAUSED' | 'REMOVED';
  campaignType: 'SEARCH' | 'DISPLAY' | 'SHOPPING' | 'PERFORMANCE_MAX' | 'VIDEO' | 'DISCOVERY' | 'LOCAL' | 'SMART' | 'APP';
  budgetAmountMicros: number;
  budgetType: string;
  biddingStrategyType: string;
  startDate?: string;
  endDate?: string;
  targetCpaMicros?: number;
  targetRoas?: number;
  // Performance metrics
  impressions: number;
  clicks: number;
  costMicros: number;
  conversions: number;
  conversionsValue: number;
  ctr: number;
  averageCpcMicros: number;
  // Metadata
  lastSyncedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Ad Group types
export interface GoogleAdsAdGroup {
  adGroupId: string;
  adGroupName: string;
  campaignId: string;
  status: string;
  type: string;
  cpcBidMicros: number;
  impressions: number;
  clicks: number;
  costMicros: number;
  conversions: number;
  lastSyncedAt?: string;
}

// Keyword types
export interface GoogleAdsKeyword {
  criterionId: string;
  keywordText: string;
  matchType: 'EXACT' | 'PHRASE' | 'BROAD';
  adGroupId: string;
  campaignId: string;
  status: string;
  cpcBidMicros: number;
  qualityScore?: number;
  impressions: number;
  clicks: number;
  costMicros: number;
  conversions: number;
  lastSyncedAt?: string;
}

// Ad types
export interface GoogleAdsAd {
  adId: string;
  adGroupId: string;
  campaignId: string;
  adType: string;
  status: string;
  headlines: Array<{ text: string; pinnedField?: string }>;
  descriptions: Array<{ text: string; pinnedField?: string }>;
  finalUrls: string[];
  impressions: number;
  clicks: number;
  costMicros: number;
  conversions: number;
  lastSyncedAt?: string;
}

// Conversion Action types
export interface GoogleAdsConversionAction {
  conversionActionId: string;
  conversionActionName: string;
  conversionType: string;
  category: string;
  status: string;
  defaultValue?: number;
  defaultCurrencyCode?: string;
  lastSyncedAt?: string;
}

// Search Term types
export interface GoogleAdsSearchTerm {
  searchTerm: string;
  campaignId: string;
  campaignName: string;
  adGroupId: string;
  adGroupName: string;
  matchType: string;
  impressions: number;
  clicks: number;
  costMicros: number;
  conversions: number;
}

// Audience types
export interface GoogleAdsAudience {
  audienceId: string;
  audienceName: string;
  audienceType: string;
  size: number;
  description?: string;
  status: string;
}

// Bidding Strategy types (aggregated from campaigns)
export interface GoogleAdsBiddingStrategy {
  biddingStrategyType: string;
  campaignCount: number;
  totalBudgetMicros: number;
  totalImpressions: number;
  totalClicks: number;
  totalCostMicros: number;
  totalConversions: number;
  avgCtr: number;
  avgCpc: number;
  campaigns: Array<{
    campaignId: string;
    campaignName: string;
    status: string;
    budgetAmountMicros: number;
  }>;
}

// Performance Report types
export interface GoogleAdsPerformanceMetrics {
  date?: string;
  impressions: number;
  clicks: number;
  costMicros: number;
  conversions: number;
  conversionsValue: number;
  ctr: number;
  averageCpc: number;
  costPerConversion?: number;
  conversionRate?: number;
}

// Sync response types
export interface GoogleAdsSyncResponse {
  success: boolean;
  recordsSynced: number;
  syncType: string;
  timestamp: string;
  error?: string;
}

// Ad Account type
export interface GoogleAdsAccount {
  id: string;
  customerId: string;
  descriptiveName: string;
  currencyCode: string;
  timeZone: string;
  lastSyncAt?: string;
}

// Keyword input for adding keywords
export interface KeywordInput {
  text: string;
  matchType: 'EXACT' | 'PHRASE' | 'BROAD';
  cpcBidMicros?: number;
}

// Performance data for reports
export interface PerformanceData {
  dimension: string; // campaign name, keyword, date, etc.
  metrics: GoogleAdsPerformanceMetrics;
}

// Date range type
export interface DateRange {
  startDate: string;
  endDate: string;
}
