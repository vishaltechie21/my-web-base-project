// Google Ads API Types
export interface GoogleAdsAccount {
  customerId: string;
  descriptiveName: string;
  currencyCode: string;
  timeZone: string;
  manager: boolean;
}

export interface GoogleAdsLead {
  leadId: string;
  campaignId: string;
  adGroupId: string;
  keyword: string;
  gclid: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  jobTitle: string | null;
  country: string | null;
  city: string | null;
  postalCode: string | null;
  conversionType: string | null;
  conversionValue: number;
  conversionCurrency: string;
  adNetwork: string | null;
  device: string | null;
  createdTime: string;
}

export interface GoogleAdsConversionAction {
  id: string;
  name: string;
  type: string;
  category: string;
  status: string;
}

export interface GoogleAdsPerformanceResult {
  segments?: {
    date?: string;
    device?: string;
    networkType?: string;
  };
  conversionAction?: {
    name?: string;
  };
  metrics?: {
    conversions?: number;
    conversionsValue?: number;
  };
  campaign?: {
    id?: string;
    name?: string;
  };
  adGroup?: {
    id?: string;
    name?: string;
  };
  adGroupCriterion?: {
    keyword?: {
      text?: string;
    };
  };
}

export interface GoogleAdsCustomer {
  id: string;
  descriptiveName: string;
  currencyCode: string;
  timeZone: string;
  manager: boolean;
}

export interface GoogleAdsAccessibleCustomersResponse {
  resourceNames: string[];
}

export interface GoogleAdsSearchResponse {
  results: GoogleAdsPerformanceResult[];
}

export interface GoogleAdsCustomerSearchResponse {
  results: Array<{
    customer?: GoogleAdsCustomer;
  }>;
}

export interface GoogleAdsConversionResponse {
  results: GoogleAdsConversionAction[];
}

// Extended types for Google Ads Management

// Campaign Management types
export interface GoogleAdsCampaignExtended {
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
}

// Conversion Action extended types
export interface GoogleAdsConversionActionExtended {
  conversionActionId: string;
  conversionActionName: string;
  conversionType: string;
  category: string;
  status: string;
  defaultValue?: number;
  defaultCurrencyCode?: string;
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

// API Response types
export interface GoogleAdsSearchResult<T> {
  results: T[];
  nextPageToken?: string;
  totalResultsCount?: number;
}

// Sync response types
export interface GoogleAdsSyncResponse {
  success: boolean;
  recordsSynced: number;
  syncType: string;
  timestamp: string;
  error?: string;
}
