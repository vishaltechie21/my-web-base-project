import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { existsSync } from 'fs';

const VERBOSE_SERVER_LOGS = process.env.VERBOSE_SERVER_LOGS === 'true';

// Load environment variables from parent directory .env file (for local development)
// In Docker, environment variables are loaded via docker-compose env_file
// Supports both dev mode and production mode
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Server/.env first, then repo root (same order as src/config/env.ts)
const possiblePaths = [
  resolve(__dirname, '../../.env'), // Dev: Server/src/config -> Server/.env
  resolve(__dirname, '../../../.env'), // Dist: Server/.env; dev: repo .env
  resolve(__dirname, '../../../../.env'), // Dist: repo .env
  resolve(process.cwd(), '.env'),
];

let envPath: string | null = null;
for (const path of possiblePaths) {
  if (existsSync(path)) {
    envPath = path;
    break;
  }
}

if (envPath) {
  dotenv.config({ path: envPath, quiet: true });
} else {
  // In Docker/production, env vars are already set via environment
  dotenv.config({ quiet: true });
}

// Supabase configuration - support both production and development environment variables
// For production (Render): use SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// For development: use VITE_SUPABASE_URL, VITE_SUPABASE_SERVICE_ROLE_KEY
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.ERP_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.ERP_SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Environment variables not found:');
  console.error('- SUPABASE_URL:', !!process.env.SUPABASE_URL);
  console.error('- VITE_SUPABASE_URL:', !!process.env.VITE_SUPABASE_URL);
  console.error('- SUPABASE_SERVICE_ROLE_KEY:', !!process.env.SUPABASE_SERVICE_ROLE_KEY);
  console.error('- VITE_SUPABASE_SERVICE_ROLE_KEY:', !!process.env.VITE_SUPABASE_SERVICE_ROLE_KEY);
  throw new Error('Missing required Supabase environment variables. Please set either:\n1. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (production)\n2. VITE_SUPABASE_URL and VITE_SUPABASE_SERVICE_ROLE_KEY (development)');
}

  
if (VERBOSE_SERVER_LOGS) {
  console.log('✅ Backend Supabase URL:', SUPABASE_URL);
}

  
 
// Create Supabase client with schema options to ensure fresh schema cache
export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  db: {
    schema: 'public'
  },
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

/**
 * Reload PostgREST schema cache
 * This sends a NOTIFY signal to PostgREST to reload its schema cache
 * Call this after creating new tables or modifying the database schema
 */
export async function reloadSchemaCache(): Promise<void> {
  try {
    // Send NOTIFY signal to PostgREST to reload schema cache
    // This uses the pgrst schema cache reload mechanism
    const { error } = await supabase.rpc('pgrst_watch');

    if (error && error.code !== 'PGRST204') {
      // PGRST204 means the function doesn't exist, which is expected
      // We'll try an alternative method
  
      if (VERBOSE_SERVER_LOGS) {
        console.log('⚠️ Schema cache reload via RPC not available, using alternative method');
      }
    } else {
      if (VERBOSE_SERVER_LOGS) {
        console.log('✅ Schema cache reload signal sent');
      }
    }
  } catch {
    if (VERBOSE_SERVER_LOGS) {
      console.log('ℹ️ Schema cache reload not available (this is normal for hosted Supabase)');
    }
  
    }
  } catch {
 
  }
}
