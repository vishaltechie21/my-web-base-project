// API Configuration Constants
export const API_CONFIG = {
  GOOGLE_ADS: {
    DEVELOPER_TOKEN: process.env.GOOGLE_ADS_DEVELOPER_TOKEN || process.env.VITE_GOOGLE_ADS_DEVELOPER_TOKEN || 'VNxsPrTUdQsgW_Wv3T07kw',
    CLIENT_ID: process.env.GOOGLE_ADS_CLIENT_ID || process.env.VITE_GOOGLE_ADS_CLIENT_ID || '',
    CLIENT_SECRET: process.env.GOOGLE_ADS_CLIENT_SECRET || process.env.VITE_GOOGLE_ADS_CLIENT_SECRET || '',
    API_VERSION: 'v21',
    BASE_URL: 'https://googleads.googleapis.com/v21'
  },
  META_ADS: {
    API_VERSION: 'v18.0',
    BASE_URL: 'https://graph.facebook.com/v18.0'
  },
  LINKEDIN_ADS: {
    API_VERSION: 'v2',
    BASE_URL: 'https://api.linkedin.com/v2'
  },
  X_ADS: {
    API_VERSION: 'v2',
    BASE_URL: 'https://api.twitter.com/2'
  }
} as const;

// Server Configuration
export const SERVER_CONFIG = {
  PORT: process.env.PORT || 3002,
  NODE_ENV: process.env.NODE_ENV || 'development'
} as const;
