import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

// Load environment variables from parent directory .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: resolve(__dirname, '../../../.env') });

// Supabase configuration - support both production and development environment variables
// For production (Render): use SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// For development: use VITE_SUPABASE_URL, VITE_SUPABASE_SERVICE_ROLE_KEY
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Environment variables not found:');
  console.error('- SUPABASE_URL:', !!process.env.SUPABASE_URL);
  console.error('- VITE_SUPABASE_URL:', !!process.env.VITE_SUPABASE_URL);
  console.error('- SUPABASE_SERVICE_ROLE_KEY:', !!process.env.SUPABASE_SERVICE_ROLE_KEY);
  console.error('- VITE_SUPABASE_SERVICE_ROLE_KEY:', !!process.env.VITE_SUPABASE_SERVICE_ROLE_KEY);
  throw new Error('Missing required Supabase environment variables. Please set either:\n1. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (production)\n2. VITE_SUPABASE_URL and VITE_SUPABASE_SERVICE_ROLE_KEY (development)');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
