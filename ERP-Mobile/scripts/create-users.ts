import { createClient } from '@supabase/supabase-js';
import * as readline from 'readline';
import { randomUUID, randomBytes, createHash } from 'crypto';

// Your Supabase project details
const SUPABASE_URL = 'https://rbsdqlnlcxjdiogxdqeb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJic2RxbG5sY3hqZGlvZ3hkcWViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU1MjAzNDcsImV4cCI6MjA4MTA5NjM0N30.eQ0Wod08r8F0aXsTrfcLQSTJEauuTaQw982Vf4ZhULo';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Promisify readline question
function question(query: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(query, resolve);
  });
}

// Password hashing configuration (compatible with Expo Go)
const HASH_ITERATIONS = 10000; // 10k iterations for security
const SALT_LENGTH = 16; // 16 bytes = 32 hex characters

/**
 * Generates a cryptographically secure random salt
 */
function generateSalt(): string {
  return randomBytes(SALT_LENGTH).toString('hex');
}

/**
 * Hashes a password using SHA-256 with salt and iterations
 * Compatible with both Node.js and Expo Go
 * Returns format: "salt:hash" where both are hex-encoded
 */
function hashPassword(plain: string): string {
  const salt = generateSalt();
  let hash = salt + plain; // Combine salt and password
  
  // Iterate hashing for security (10k iterations)
  for (let i = 0; i < HASH_ITERATIONS; i++) {
    hash = createHash('sha256').update(hash).digest('hex');
  }
  
  return `${salt}:${hash}`;
}

interface Organization {
  id: string;
  name: string;
  email: string;
}

interface UserData {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: 'channel_partner' | 'independent_agent';
  phone: string;
  status: 'active';
  organization_id?: string;
}

/**
 * Fetch all organizations from the database
 */
async function fetchOrganizations(): Promise<Organization[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id, name, email')
    .eq('role', 'organization')
    .eq('status', 'active')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch organizations: ${error.message}`);
  }

  return (data || []) as Organization[];
}

/**
 * Display organizations and let user select one
 */
async function selectOrganization(organizations: Organization[]): Promise<string | undefined> {
  if (organizations.length === 0) {
    console.log('\n⚠️  No organizations found in the database.');
    console.log('   Channel partners must be assigned to an organization.');
    console.log('   Please create an organization first using the CRM.\n');
    return undefined;
  }

  console.log('\n┌─────────────────────────────────────────────────────────────┐');
  console.log('│                 SELECT ORGANIZATION                         │');
  console.log('└─────────────────────────────────────────────────────────────┘\n');

  organizations.forEach((org, index) => {
    console.log(`  ${index + 1}. ${org.name}`);
    console.log(`     Email: ${org.email}`);
    console.log(`     ID: ${org.id}\n`);
  });

  console.log('  0. Skip (No organization - for Independent Agents only)\n');

  const choice = await question('Select organization number: ');
  const num = parseInt(choice.trim(), 10);

  if (num === 0) {
    return undefined;
  }

  if (num >= 1 && num <= organizations.length) {
    return organizations[num - 1].id;
  }

  throw new Error('Invalid organization selection');
}

async function createUser() {
  console.log('\n╔═══════════════════════════════════════════════════════════╗');
  console.log('║       🚀 Maxpine ERP - Create User (Interactive)        ║');
  console.log('╚═══════════════════════════════════════════════════════════╝\n');

  try {
    // Get user role
    console.log('Select User Role:');
    console.log('  1. Channel Partner');
    console.log('  2. Independent Agent');
    const roleChoice = await question('\nEnter choice (1 or 2): ');
    
    let role: 'channel_partner' | 'independent_agent';
    if (roleChoice === '1') {
      role = 'channel_partner';
    } else if (roleChoice === '2') {
      role = 'independent_agent';
    } else {
      throw new Error('Invalid role choice. Please enter 1 or 2.');
    }

    console.log(`\n✓ Selected: ${role.replace('_', ' ').toUpperCase()}\n`);

    // Get user details
    const name = await question('Enter Full Name: ');
    if (!name.trim()) {
      throw new Error('Name is required');
    }

    const email = await question('Enter Email: ');
    if (!email.trim() || !email.includes('@')) {
      throw new Error('Valid email is required');
    }

    const password = await question('Enter Password (min 6 characters): ');
    if (!password || password.length < 6) {
      throw new Error('Password must be at least 6 characters');
    }

    const phone = await question('Enter Phone (e.g., +91-9876543210): ');
    if (!phone.trim()) {
      throw new Error('Phone is required');
    }

    // Organization selection (only for channel partners)
    let organizationId: string | undefined;
    if (role === 'channel_partner') {
      console.log('\n🔍 Fetching organizations...');
      const organizations = await fetchOrganizations();
      organizationId = await selectOrganization(organizations);
      
      if (!organizationId) {
        throw new Error('Channel partners must be assigned to an organization');
      }
      
      const selectedOrg = organizations.find(o => o.id === organizationId);
      console.log(`\n✓ Selected Organization: ${selectedOrg?.name}\n`);
    }

    // Confirm details
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 Please confirm the details:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`  Name:     ${name}`);
    console.log(`  Email:    ${email}`);
    console.log(`  Password: ${'*'.repeat(password.length)}`);
    console.log(`  Phone:    ${phone}`);
    console.log(`  Role:     ${role.replace('_', ' ').toUpperCase()}`);
    if (organizationId) {
      const organizations = await fetchOrganizations();
      const org = organizations.find(o => o.id === organizationId);
      console.log(`  Organization: ${org?.name || 'N/A'}`);
    }
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    const confirm = await question('Create this user? (yes/no): ');
    if (confirm.toLowerCase() !== 'yes' && confirm.toLowerCase() !== 'y') {
      console.log('\n❌ User creation cancelled.\n');
      return;
    }

    // Check if user already exists
    console.log('\n🔍 Checking if user already exists...');
    const { data: existingUsers, error: checkError } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', email.trim());

    if (checkError) {
      throw new Error(`Database error: ${checkError.message}`);
    }

    if (existingUsers && existingUsers.length > 0) {
      throw new Error(`User with email ${email} already exists!`);
    }

    // Hash password
    console.log('✓ Email is available');
    console.log('🔐 Hashing password...');
    const passwordHash = hashPassword(password);

    // Create user in database
    console.log('💾 Creating user in database...');

    const userData: UserData = {
      id: randomUUID(),
      email: email.trim(),
      name: name.trim(),
      password_hash: passwordHash,
      role: role,
      phone: phone.trim(),
      status: 'active',
    };

    if (organizationId) {
      userData.organization_id = organizationId;
    }

    const { data, error } = await supabase
      .from('users')
      .insert(userData)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to create user: ${error.message}`);
    }

    // Success!
    console.log('\n╔═══════════════════════════════════════════════════════════╗');
    console.log('║                  ✅ USER CREATED SUCCESSFULLY!            ║');
    console.log('╚═══════════════════════════════════════════════════════════╝\n');
    console.log('📱 User can now login to the ERP app with:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`  Email:    ${email}`);
    console.log(`  Password: ${password}`);
    console.log(`  Role:     ${role.replace('_', ' ').toUpperCase()}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`  User ID: ${data.id}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log('⚠️  IMPORTANT: Save these credentials securely!');
    console.log('   Password is hashed and cannot be retrieved later.\n');

    // Ask if they want to create another user
    const another = await question('Create another user? (yes/no): ');
    if (another.toLowerCase() === 'yes' || another.toLowerCase() === 'y') {
      await createUser();
    }

  } catch (error) {
    console.error('\n❌ Error:', error instanceof Error ? error.message : error);
  }
}

async function listUsers() {
  console.log('\n🔍 Fetching all ERP users from database...\n');

  const { data, error } = await supabase
    .from('users')
    .select('id, email, name, role, phone, status, organization_id, created_at')
    .in('role', ['channel_partner', 'independent_agent'])
    .order('created_at', { ascending: false });

  if (error) {
    console.error('❌ Error fetching users:', error.message);
    return;
  }

  if (!data || data.length === 0) {
    console.log('⚠️  No ERP users found in database\n');
    return;
  }

  // Fetch organizations for reference
  const organizations = await fetchOrganizations().catch(() => []);

  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log(`║       Found ${data.length} ERP User(s) in Database                      ║`);
  console.log('╚═══════════════════════════════════════════════════════════╝\n');

  data.forEach((user, index) => {
    console.log(`${index + 1}. ${user.name}`);
    console.log(`   Email:  ${user.email}`);
    console.log(`   Role:   ${user.role.replace('_', ' ').toUpperCase()}`);
    console.log(`   Phone:  ${user.phone}`);
    console.log(`   Status: ${user.status === 'active' ? '✓ Active' : '✗ Inactive'}`);
    
    if (user.organization_id) {
      const org = organizations.find(o => o.id === user.organization_id);
      console.log(`   Organization: ${org?.name || user.organization_id}`);
    }
    
    console.log(`   ID:     ${user.id}`);
    console.log(`   Created: ${new Date(user.created_at).toLocaleString()}`);
    console.log('   ─────────────────────────────────────────────────────────\n');
  });
}

async function mainMenu() {
  console.clear();
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║          🚀 Maxpine ERP - User Management CLI            ║');
  console.log('╚═══════════════════════════════════════════════════════════╝\n');
  console.log('Choose an option:');
  console.log('  1. Create New User (Channel Partner / Independent Agent)');
  console.log('  2. List All ERP Users');
  console.log('  3. Exit\n');

  const choice = await question('Enter your choice (1-3): ');

  switch (choice) {
    case '1':
      await createUser();
      await question('\nPress Enter to return to main menu...');
      await mainMenu();
      break;
    case '2':
      await listUsers();
      await question('\nPress Enter to return to main menu...');
      await mainMenu();
      break;
    case '3':
      console.log('\n👋 Goodbye!\n');
      rl.close();
      process.exit(0);
      break;
    default:
      console.log('\n❌ Invalid choice. Please try again.\n');
      await question('Press Enter to continue...');
      await mainMenu();
  }
}

// Run the script
mainMenu()
  .catch((error) => {
    console.error('\n❌ Fatal error:', error);
    rl.close();
    process.exit(1);
  });

