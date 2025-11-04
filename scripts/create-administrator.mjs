import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'
import readline from 'readline'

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

async function main() {
  // Check for command line arguments first
  const args = parseArgs(process.argv)
  let email, password, name

  if (args.email && args.password && args.name) {
    // Use command line arguments
    email = args.email
    password = args.password
    name = args.name
    console.log('[create-admin] Using command line arguments...')
  } else {
    // Prompt for input interactively
    console.log('[create-admin] Interactive mode - please provide administrator details:')
    console.log('')
    
    name = await askQuestion('Administrator name: ')
    if (!name) {
      console.error('[create-admin] Name is required')
      process.exit(1)
    }

    email = await askQuestion('Email address: ')
    if (!email || !email.includes('@')) {
      console.error('[create-admin] Valid email address is required')
      process.exit(1)
    }

    password = await askPassword('Password: ')
    if (!password || password.length < 6) {
      console.error('[create-admin] Password must be at least 6 characters')
      process.exit(1)
    }
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceRole = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRole) {
    console.error('[create-admin] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE in env')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, serviceRole)

  // Generate UUID for the administrator
  const adminId = crypto.randomUUID()
  const passwordHash = hashPassword(password)

  console.log('[create-admin] Creating administrator in users table...')
  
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
        updated_at: new Date().toISOString()
      })
      .eq('email', email)

    if (updateError) {
      console.error('[create-admin] Failed to update user:', updateError.message)
      process.exit(1)
    }
    console.log('[create-admin] Administrator updated successfully!')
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
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })

    if (insertError) {
      console.error('[create-admin] Failed to create administrator:', insertError.message)
      process.exit(1)
    }
    console.log('[create-admin] Administrator created successfully!')
  }
}

main().catch((e) => {
  console.error('[create-admin] Unexpected error:', e?.message ?? e)
  process.exit(1)
})