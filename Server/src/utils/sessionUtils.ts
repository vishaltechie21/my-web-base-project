import { UAParser } from 'ua-parser-js'
import * as geoipModule from 'geoip-lite'
const geoip = (geoipModule as unknown as { default?: typeof geoipModule }).default || geoipModule
import { Request } from 'express'

export interface DeviceInfo {
  browser: string;
  device: string;
  os: string;
}

export interface LocationInfo {
  city: string | null;
  country: string | null;
}

/**
 * Checks if an IP address is a private/internal one
 */
export function isPrivateIp(ip: string): boolean {
  if (!ip) return false;
  
  // Clean IPv6 mapped IPv4
  const cleanIp = ip.startsWith('::ffff:') ? ip.replace('::ffff:', '') : ip;
  
  // Localhost
  if (cleanIp === '127.0.0.1' || cleanIp === '::1') return true;
  
  // Private IPv4 ranges
  // 10.0.0.0 – 10.255.255.255
  // 172.16.0.0 – 172.31.255.255
  // 192.168.0.0 – 192.168.255.255
  const parts = cleanIp.split('.');
  if (parts.length === 4) {
    const p1 = parseInt(parts[0] || '0');
    const p2 = parseInt(parts[1] || '0');
    
    if (p1 === 10) return true;
    if (p1 === 172 && p2 >= 16 && p2 <= 31) return true;
    if (p1 === 192 && p2 === 168) return true;
  }
  
  // Carrier-grade NAT / Private
  if (cleanIp.startsWith('100.64.')) return true;
  
  return false;
}

/**
 * Extracts the most likely real client IP from request headers
 */
export function getClientIp(req: Request): string {
  const headers = req.headers;
  
  // List of headers to check in order of preference
  const ipHeaders = [
    'cf-connecting-ip',    // Cloudflare
    'x-client-ip',         // Scaleway, etc
    'x-real-ip',           // Nginx proxy
    'x-forwarded-for',     // General proxy
    'true-client-ip',      // Akamai and Cloudflare
    'x-cluster-client-ip', // Rackspace LB
    'client-ip',           // General
  ];

  for (const header of ipHeaders) {
    const value = headers[header];
    if (value) {
      if (Array.isArray(value)) {
        for (const ip of value) {
          if (ip) {
            const trimmed = (ip.split(',')[0] || '').trim();
            if (trimmed && !isPrivateIp(trimmed)) return cleanIpPrefix(trimmed);
          }
        }
      } else {
        const ips = value.split(',');
        for (const ip of ips) {
          const trimmed = (ip || '').trim();
          if (trimmed && !isPrivateIp(trimmed)) return cleanIpPrefix(trimmed);
        }
      }
    }
  }

  // Fallback to req.ip (which Express populates if trust proxy is on)
  const rawIp = req.ip || req.socket?.remoteAddress || 'Unknown';
  return cleanIpPrefix(rawIp);
}

/**
 * Removes IPv6 mapping prefix from IPv4 addresses
 */
export function cleanIpPrefix(ip: string): string {
  if (!ip) return 'Unknown';
  if (ip.startsWith('::ffff:')) {
    return ip.replace('::ffff:', '');
  }
  return ip;
}

export function getDeviceInfo(userAgent: string): DeviceInfo {
  const parser = new UAParser()
  parser.setUA(userAgent)
  const result = parser.getResult()

  const browser = result.browser.name || 'Unknown'
  const device = result.device.type === 'mobile' ? 'Mobile' : 'Desktop'
  const os = result.os.name ? `${result.os.name} ${result.os.version || ''}`.trim() : 'Unknown'

  return { browser, device, os: os || 'Unknown' }
}

/**
 * Maps country codes to full names
 */
export function getCountryName(countryCode: string): string {
  if (!countryCode) return 'Unknown Country';
  
  const countries: Record<string, string> = {
    'IN': 'India',
    'US': 'United States',
    'GB': 'United Kingdom',
    'CA': 'Canada',
    'AU': 'Australia',
    'SG': 'Singapore',
    'AE': 'United Arab Emirates'
    // Add more as needed
  };
  
  return countries[countryCode.toUpperCase()] || countryCode;
}

export function getLocationFromIp(ip: string): LocationInfo {
  // Handle empty or unknown IP
  if (!ip || ip === 'Unknown') {
    return { city: null, country: null }
  }

  // Handle IPv6 mapped IPv4
  let cleanIp = cleanIpPrefix(ip);

  // Handle localhost/loopback IPs
  if (cleanIp === '127.0.0.1' || cleanIp === '::1') {
    return { city: 'Localhost', country: 'Internal' }
  }

  try {
    const geo = geoip.lookup(cleanIp)
    if (geo) {
      return {
        city: geo.city || null,
        country: getCountryName(geo.country)
      }
    }
  } catch (error) {
    console.error(`Error looking up geoip for IP ${cleanIp}:`, error)
  }
  
  return { city: null, country: null }
}
