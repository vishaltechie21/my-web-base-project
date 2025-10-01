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
