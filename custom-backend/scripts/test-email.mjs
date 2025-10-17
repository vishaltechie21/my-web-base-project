import dotenv from 'dotenv';
dotenv.config();

const PORT = process.env.PORT || 3002;
const MAX_RETRIES = 10;
const RETRY_DELAY = 2000; // 2 seconds

// Function to get users from database
const getUsersFromDatabase = async () => {
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data: users, error } = await supabase
      .from('users')
      .select('id, name, email, role')
      .not('email', 'is', null)
      .limit(5); // Get first 5 users with emails

    if (error) {
      console.error('❌ Error fetching users:', error);
      return [];
    }

    console.log('👥 Found users:', users.map(u => `${u.name} (${u.email}) - ${u.role}`));
    return users;
  } catch (error) {
    console.error('❌ Error connecting to database:', error);
    return [];
  }
};

// Function to check if server is running
const waitForServer = async (url, maxRetries = MAX_RETRIES) => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      console.log(`🔍 Checking server health (attempt ${i + 1}/${maxRetries})...`);
      const response = await fetch(url, { 
        method: 'GET',
        signal: AbortSignal.timeout(5000) // 5 second timeout
      });
      
      if (response.ok) {
        console.log('✅ Server is ready!');
        return true;
      }
    } catch (error) {
      console.log(`⏳ Server not ready yet, waiting ${RETRY_DELAY/1000}s...`);
      if (i < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
      }
    }
  }
  return false;
};

const testEmail = async () => {
  try {
    console.log('🧪 Testing email integration...');
    console.log(`🔧 Connecting to port: ${PORT}`);
    
    // Get users from database
    console.log('\n👥 Fetching users from database...');
    const users = await getUsersFromDatabase();
    
    if (users.length === 0) {
      console.error('❌ No users found in database with email addresses');
      console.log('💡 Make sure you have users in your database with valid email addresses');
      return;
    }
    
    // Use the first user's email for testing
    const testUser = users[0];
    console.log(`📧 Using test user: ${testUser.name} (${testUser.email})`);
    
    // Wait for server to be ready
    const serverUrl = `http://localhost:${PORT}/api/email/status`;
    const isServerReady = await waitForServer(serverUrl);
    
    if (!isServerReady) {
      console.error('❌ Server is not responding after maximum retries');
      console.log('💡 Make sure your server is running with: npm run dev');
      return;
    }
    
    // Test 1: Basic email
    console.log('\n📧 Test 1: Basic Email');
    const basicResponse = await fetch(`http://localhost:${PORT}/api/email/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: testUser.email,
        subject: 'Test Email from RushClick CRM',
        html: `
          <h2>Test Email</h2>
          <p>Hello ${testUser.name}!</p>
          <p>This is a test email from RushClick CRM email service using Nodemailer.</p>
          <p>If you receive this, the email integration is working correctly!</p>
          <p><strong>User Details:</strong></p>
          <ul>
            <li>Name: ${testUser.name}</li>
            <li>Email: ${testUser.email}</li>
            <li>Role: ${testUser.role}</li>
          </ul>
        `,
        text: `Test Email\n\nHello ${testUser.name}!\n\nThis is a test email from RushClick CRM email service using Nodemailer.\n\nIf you receive this, the email integration is working correctly!\n\nUser Details:\n- Name: ${testUser.name}\n- Email: ${testUser.email}\n- Role: ${testUser.role}`
      })
    });

    const basicResult = await basicResponse.json();
    console.log('📧 Basic email test result:', basicResult);
    
    // Test 2: Template email
    console.log('\n📧 Test 2: Template Email');
    const templateResponse = await fetch(`http://localhost:${PORT}/api/email/send-template`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: testUser.email,
        subject: 'Template Test Email - Lead Assignment',
        templateName: 'lead_assigned',
        templateData: {
          title: `Test Lead Assignment for ${testUser.name}`,
          body: `Hello ${testUser.name}! This is a test lead assignment notification using the template system. You have been assigned a test lead to verify the email notification system is working correctly.`,
          user_name: testUser.name,
          user_role: testUser.role
        }
      })
    });

    const templateResult = await templateResponse.json();
    console.log('📧 Template email test result:', templateResult);
    
    // Test 3: Service status
    console.log('\n📧 Test 3: Service Status');
    const statusResponse = await fetch(`http://localhost:${PORT}/api/email/status`);
    const statusResult = await statusResponse.json();
    console.log('📧 Service status:', statusResult);
    
    // Test 4: Connection test
    console.log('\n📧 Test 4: Connection Test');
    const connectionResponse = await fetch(`http://localhost:${PORT}/api/email/test-connection`);
    const connectionResult = await connectionResponse.json();
    console.log('📧 Connection test:', connectionResult);
    
    if (basicResult.success && templateResult.success) {
      console.log('\n✅ All email integration tests successful!');
      console.log(`📧 Test emails sent to: ${testUser.name} (${testUser.email})`);
      console.log('📧 Check the email inbox for test emails!');
    } else {
      console.log('\n❌ Some email integration tests failed');
    }
    
  } catch (error) {
    console.error('❌ Error testing email integration:', error);
    console.log('\n💡 Troubleshooting tips:');
    console.log('1. Make sure your server is running: npm run dev');
    console.log('2. Check if port 3002 is available');
    console.log('3. Verify your .env file has correct email settings');
  }
};

testEmail();
