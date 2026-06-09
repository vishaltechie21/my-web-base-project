import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
// Try to load .env from Server directory first, then fallback to the project root
dotenv.config({ path: path.join(__dirname, '..', 'Server', '.env') })
dotenv.config({ path: path.join(__dirname, '..', '.env') })

import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'
import readline from 'readline'

/**
 * All CRM features available in the system
 * These match the CRMFeature type in src/types/user.ts
 */
const ALL_CRM_FEATURES = [
  'leads',                    // Lead Management Module
  'deals',                    // Deal Management Module  
  'calling',                  // Call Management Module
  'tasks',                    // Task Management Module
  'integrations',             // Platform Integrations Module
  'analytics',                // Analytics & Reports Module
  'team_management',          // Team Management Module
  'assignment_rules',         // Assignment Rules Module
  'units',                    // Inventory Management (Units) Module
  'hrms',                     // Human Resource Management System Module
  'organizations_management'  // Organizations Management Module (Administrator-only)
]

/**
 * Features that are visible in Administrator's sidebar
 * These are the only features administrators can configure
 */
const ADMIN_SIDEBAR_FEATURES = [
  { key: 'leads', label: 'Lead Management', description: 'View and manage leads across all organizations' },
  { key: 'deals', label: 'Deals Management', description: 'View and manage deals across all organizations' },
  { key: 'units', label: 'Units (Inventory)', description: 'View overdue units and inventory' },
  { key: 'organizations_management', label: 'Organizations', description: 'Create and manage organizations' }
]

// Feature keys for administrator sidebar
const ADMIN_FEATURE_KEYS = ADMIN_SIDEBAR_FEATURES.map(f => f.key)

// Default: all administrator features enabled
const DEFAULT_ADMIN_FEATURES = [...ADMIN_FEATURE_KEYS]

function parseArgs(argv) {
  const args = {}
  for (const arg of argv.slice(2)) {
    const match = arg.match(/^--([^=]+)=(.*)$/)
    if (match) args[match[1]] = match[2]
  }
  return args
}

// Production-ready PBKDF2 password hashing (matches client-side implementation)
const PBKDF2_ITERATIONS = 100000; // Industry standard
const SALT_LENGTH = 16; // 16 bytes = 128 bits
const KEY_LENGTH = 32; // 32 bytes = 256 bits for SHA-256

/**
 * Generates a cryptographically secure random salt
 */
function generateSalt() {
  return crypto.randomBytes(SALT_LENGTH).toString('hex');
}

/**
 * Hashes a password using PBKDF2 with SHA-256
 * Returns format: "salt:hash" where both are hex-encoded
 * Matches the client-side implementation in src/utils/hash.ts
 */
function hashPassword(plain) {
  const salt = generateSalt();
  const hash = crypto.pbkdf2Sync(
    plain,
    Buffer.from(salt, 'hex'),
    PBKDF2_ITERATIONS,
    KEY_LENGTH,
    'sha256'
  );
  const hashHex = hash.toString('hex');
  
  // Return format: "salt:hash"
  return `${salt}:${hashHex}`;
}

// Function to prompt user for input
function askQuestion(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer.trim())
    })
  })
}

// Function to prompt for password (hidden input)
function askPassword(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer.trim())
    })
  })
}

/**
 * Display available features with numbers for selection
 */
function displayFeatures() {
  console.log('\n┌─────────────────────────────────────────────────────────────┐')
  console.log('│              ADMINISTRATOR SIDEBAR FEATURES                 │')
  console.log('├─────────────────────────────────────────────────────────────┤')
  console.log('│  Note: Dashboard is always visible for all administrators  │')
  console.log('└─────────────────────────────────────────────────────────────┘\n')
  
  ADMIN_SIDEBAR_FEATURES.forEach((feature, index) => {
    console.log(`  ${index + 1}. ${feature.label}`)
    console.log(`     └─ ${feature.description}`)
    console.log('')
  })
  
  console.log('─'.repeat(60))
  console.log('\nOptions:')
  console.log('  • Enter feature numbers separated by commas (e.g., 1,2,3)')
  console.log('  • Press Enter to enable ALL features (default)')
  console.log('  • Type "none" to create admin with only Dashboard access\n')
}

/**
 * Parse feature selection input
 * @param {string} input - User input (comma-separated numbers, "all", "none", or empty)
 * @returns {string[]} - Array of selected feature keys
 */
function parseFeatureSelection(input) {
  const trimmed = input.trim().toLowerCase()
  
  // Empty input or "all" = all features
  if (!trimmed || trimmed === 'all') {
    return DEFAULT_ADMIN_FEATURES
  }
  
  // "none" = no sidebar features (only Dashboard)
  if (trimmed === 'none') {
    return []
  }
  
  // Parse comma-separated numbers
  const numbers = trimmed.split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n))
  const selectedFeatures = []
  
  for (const num of numbers) {
    if (num >= 1 && num <= ADMIN_SIDEBAR_FEATURES.length) {
      const feature = ADMIN_SIDEBAR_FEATURES[num - 1].key
      if (!selectedFeatures.includes(feature)) {
        selectedFeatures.push(feature)
      }
    }
  }
  
  return selectedFeatures.length > 0 ? selectedFeatures : DEFAULT_ADMIN_FEATURES
}

/**
 * Validate features array against valid admin features
 * @param {string[]} features - Array of feature names
 * @returns {string[]} - Validated array with only valid admin features
 */
function validateFeatures(features) {
  return features.filter(f => ADMIN_FEATURE_KEYS.includes(f))
}

/**
 * Get feature label from key
 */
function getFeatureLabel(key) {
  const feature = ADMIN_SIDEBAR_FEATURES.find(f => f.key === key)
  return feature ? feature.label : key
}

async function main() {
  // Check for command line arguments first
  const args = parseArgs(process.argv)
  let email, password, name, features

  if (args.email && args.password && args.name) {
    // Use command line arguments
    email = args.email
    password = args.password
    name = args.name
    
    // Parse features from command line
    if (args.features) {
      const featuresArg = args.features.toLowerCase()
      if (featuresArg === 'all') {
        features = DEFAULT_ADMIN_FEATURES
      } else if (featuresArg === 'none') {
        features = []
      } else {
        // Comma-separated feature names
        features = validateFeatures(args.features.split(',').map(f => f.trim()))
      }
    } else {
      // Default: all features if not specified
      features = DEFAULT_ADMIN_FEATURES
    }
    
    console.log('[create-admin] Using command line arguments...')
  } else {
    // Prompt for input interactively
    console.log('\n╔═══════════════════════════════════════════════════════════════╗')
    console.log('║           CREATE ADMINISTRATOR - MAXPINE CRM                  ║')
    console.log('╚═══════════════════════════════════════════════════════════════╝\n')
    
    name = await askQuestion('Administrator name: ')
    if (!name) {
      console.error('[create-admin] ✗ Name is required')
      process.exit(1)
    }

    email = await askQuestion('Email address: ')
    if (!email || !email.includes('@')) {
      console.error('[create-admin] ✗ Valid email address is required')
      process.exit(1)
    }

    password = await askPassword('Password: ')
    if (!password || password.length < 6) {
      console.error('[create-admin] ✗ Password must be at least 6 characters')
      process.exit(1)
    }
    
    // Feature selection
    displayFeatures()
    const featureInput = await askQuestion('Select features: ')
    features = parseFeatureSelection(featureInput)
  }

  let supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceRole = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRole) {
    console.error('[create-admin] ✗ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE in env')
    process.exit(1)
  }

  // Sanitize URL to remove trailing '/rest/v1/' or '/rest/v1' suffix if present
  if (supabaseUrl.endsWith('/rest/v1/')) {
    supabaseUrl = supabaseUrl.slice(0, -9)
  } else if (supabaseUrl.endsWith('/rest/v1')) {
    supabaseUrl = supabaseUrl.slice(0, -8)
  }

  const supabase = createClient(supabaseUrl, serviceRole)

  // Generate UUID for the administrator
  const adminId = crypto.randomUUID()
  const passwordHash = hashPassword(password)

  console.log('\n[create-admin] Creating administrator in users table...')
  
  // Check if user already exists
  const { data: existingUser } = await supabase
    .from('users')
    .select('id, email')
    .eq('email', email)
    .single()

  if (existingUser) {
    console.log('[create-admin] User already exists, updating...')
    const { error: updateError } = await supabase
      .from('users')
      .update({ 
        name, 
        password_hash: passwordHash, 
        role: 'administrator', 
        status: 'active',
        features: features,
        updated_at: new Date().toISOString()
      })
      .eq('email', email)

    if (updateError) {
      console.error('[create-admin] ✗ Failed to update user:', updateError.message)
      process.exit(1)
    }
    console.log('[create-admin] ✓ Administrator updated successfully!')
  } else {
    // Create new administrator
    const { error: insertError } = await supabase
      .from('users')
      .insert({
        id: adminId,
        name,
        email,
        password_hash: passwordHash,
        role: 'administrator',
        status: 'active',
        features: features,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })

    if (insertError) {
      console.error('[create-admin] ✗ Failed to create administrator:', insertError.message)
      process.exit(1)
    }
    console.log('[create-admin] ✓ Administrator created successfully!')
  }
  
  // Display summary
  console.log('\n╔═══════════════════════════════════════════════════════════════╗')
  console.log('║                    ADMINISTRATOR SUMMARY                       ║')
  console.log('╠═══════════════════════════════════════════════════════════════╣')
  console.log(`║  Name:  ${name.padEnd(52)}║`)
  console.log(`║  Email: ${email.padEnd(52)}║`)
  console.log(`║  Role:  Administrator${' '.repeat(39)}║`)
  console.log('╠═══════════════════════════════════════════════════════════════╣')
  console.log('║  SIDEBAR ACCESS:                                              ║')
  console.log('║  ─────────────────────────────────────────────────────────    ║')
  console.log('║  ✓ Dashboard (always enabled)                                 ║')
  
  if (features.length === 0) {
    console.log('║  ✗ No additional sidebar features enabled                     ║')
  } else {
    for (const feature of features) {
      const label = getFeatureLabel(feature)
      console.log(`║  ✓ ${label.padEnd(56)}║`)
    }
  }
  
  // Show disabled features
  const disabledFeatures = ADMIN_FEATURE_KEYS.filter(f => !features.includes(f))
  if (disabledFeatures.length > 0) {
    console.log('║  ─────────────────────────────────────────────────────────    ║')
    console.log('║  DISABLED:                                                    ║')
    for (const feature of disabledFeatures) {
      const label = getFeatureLabel(feature)
      console.log(`║  ✗ ${label.padEnd(56)}║`)
    }
  }
  
  console.log('╚═══════════════════════════════════════════════════════════════╝')
}

main().catch((e) => {
  console.error('[create-admin] ✗ Unexpected error:', e?.message ?? e)
  process.exit(1)
})
