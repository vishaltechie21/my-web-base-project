/**
 * URL Normalization Utilities
 * Handles various URL formats and normalizes them for consistent matching
 */

/**
 * Normalize a URL for consistent matching
 * Removes protocol, www, trailing slashes, and converts to lowercase
 * 
 * @param url - The URL to normalize
 * @returns Normalized URL string
 * 
 * Examples:
 * - "https://www.rushclickgroup.in/contact-us" → "rushclickgroup.in/contact-us"
 * - "www.rushclickgroup.in/contact-us/" → "rushclickgroup.in/contact-us"
 * - "rushclickgroup.in/contact-us?utm=source" → "rushclickgroup.in/contact-us"
 */
export function normalizeUrl(url: string): string {
  if (!url) return '';
  
  // Remove leading/trailing whitespace
  url = url.trim();
  
  // Remove protocol (http://, https://)
  url = url.replace(/^https?:\/\//i, '');
  
  // Remove www. prefix
  url = url.replace(/^www\./i, '');
  
  // Remove trailing slash (except for root domain)
  if (url.length > 1 && url.endsWith('/')) {
    url = url.slice(0, -1);
  }
  
  // Remove query parameters and fragments
  const withoutQuery = url.split('?')[0] || '';
  url = withoutQuery.split('#')[0] || '';
  
  // Convert to lowercase for case-insensitive matching
  url = url.toLowerCase();
  
  return url;
}

/**
 * Check if two URLs match (considering normalization)
 * Handles partial matches (domain-level matching)
 * 
 * @param url1 - First URL to compare
 * @param url2 - Second URL to compare
 * @returns True if URLs match
 * 
 * Examples:
 * - "rushclickgroup.in/contact-us" matches "www.rushclickgroup.in/contact-us" → true
 * - "rushclickgroup.in" matches "www.rushclickgroup.in/contact-us" → true (domain match)
 * - "rushclickgroup.in" matches "othersite.com" → false
 */
export function urlsMatch(url1: string, url2: string): boolean {
  const normalized1 = normalizeUrl(url1);
  const normalized2 = normalizeUrl(url2);
  
  // Exact match
  if (normalized1 === normalized2) {
    return true;
  }
  
  // Check if one is a substring of the other (domain-level matching)
  // This handles cases where configured URL is "domain.com" but incoming is "domain.com/specific-page"
  if (normalized1.includes(normalized2) || normalized2.includes(normalized1)) {
    return true;
  }
  
  return false;
}

/**
 * Extract domain from URL
 * 
 * @param url - The URL
 * @returns Domain name
 * 
 * Example: "https://www.rushclickgroup.in/contact-us" → "rushclickgroup.in"
 */
export function extractDomain(url: string): string {
  if (!url) return '';
  const normalized = normalizeUrl(url);
  const parts = normalized.split('/');
  return parts[0] || '';
}

