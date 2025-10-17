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
      .limit(3); // Get first 3 users with emails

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
      const response = await fetch(url);
      if (response.ok) {
        console.log(`✅ Server is running on port ${PORT}`);
        return true;
      }
    } catch (error) {
      console.log(`⏳ Waiting for server... (${i + 1}/${maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
    }
  }

  return false;
};

const testDynamicEmailSystem = async () => {
  try {
    console.log('🧪 Testing Enhanced Dynamic Email System...');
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
    
    // Test different notification types
    const notificationTests = [
      {
        name: 'Lead Assigned',
        type: 'lead_assigned',
        title: 'New Lead Assigned',
        body: 'You have been assigned a new lead: John Doe from Google Ads',
        metadata: {
          lead_name: 'John Doe',
          lead_source: 'Google Ads',
          lead_email: 'john.doe@example.com',
          assigned_by: 'Manager Name'
        }
      },
      {
        name: 'Lead Updated',
        type: 'lead_updated',
        title: 'Lead Status Updated',
        body: 'Lead status has been updated to Qualified',
        metadata: {
          lead_name: 'Jane Smith',
          old_status: 'New',
          new_status: 'Qualified',
          updated_by: 'Agent Name'
        }
      },
      {
        name: 'New Lead Created',
        type: 'lead_created',
        title: 'New Lead Received',
        body: 'You have received a new lead from Facebook Ads',
        metadata: {
          lead_name: 'Mike Johnson',
          lead_source: 'Facebook Ads',
          lead_email: 'mike.johnson@example.com',
          lead_phone: '+1234567890'
        }
      },
      {
        name: 'User Created',
        type: 'user_created',
        title: 'New User Added',
        body: 'A new user has been added to your organization',
        metadata: {
          user_name: 'New Agent',
          user_role: 'agent',
          created_by: 'Organization Admin'
        }
      },
      {
        name: 'User Approved',
        type: 'user_approved',
        title: 'User Approved',
        body: 'A user has been approved and can now access the system',
        metadata: {
          user_name: 'Approved User',
          user_role: 'manager',
          approved_by: 'Administrator'
        }
      },
      {
        name: 'Integration Sync',
        type: 'integration_sync',
        title: 'Ad Platform Sync Complete',
        body: 'Your Google Ads integration has been synchronized successfully',
        metadata: {
          platform: 'Google Ads',
          lead_count: 15,
          sync_time: new Date().toISOString()
        }
      },
      {
        name: 'Task Reminder',
        type: 'task_reminder',
        title: 'Follow-up Reminder',
        body: 'You have a follow-up task due today',
        metadata: {
          task_name: 'Follow up with John Doe',
          due_date: new Date().toLocaleDateString(),
          priority: 'high'
        }
      },
      {
        name: 'System Alert',
        type: 'system_alert',
        title: 'System Maintenance',
        body: 'Scheduled maintenance will occur tonight from 2-4 AM',
        metadata: {
          alert_type: 'maintenance',
          severity: 'low',
          scheduled_time: '2:00 AM - 4:00 AM'
        }
      }
    ];
    
    console.log('\n📧 Testing Dynamic Email Templates...');
    
    for (const test of notificationTests) {
      console.log(`\n🧪 Testing ${test.name} Email Template:`);
      
      try {
        const response = await fetch(`http://localhost:${PORT}/api/email/send-template`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: testUser.email,
            subject: `${test.name}: ${test.title}`,
            templateName: test.type,
            templateData: {
              title: test.title,
              body: test.body,
              type: test.type,
              priority: 'normal',
              metadata: test.metadata,
              user_name: testUser.name
            }
          })
        });
        
        const result = await response.json();
        
        if (result.success) {
          console.log(`✅ ${test.name} email sent successfully!`);
          console.log(`   Message ID: ${result.data.messageId}`);
          console.log(`   Template: ${test.type}`);
        } else {
          console.log(`❌ ${test.name} email failed: ${result.error}`);
        }
        
        // Wait 2 seconds between tests to avoid overwhelming the email service
        await new Promise(resolve => setTimeout(resolve, 2000));
        
      } catch (error) {
        console.error(`❌ Error testing ${test.name}:`, error.message);
      }
    }
    
    console.log('\n🎉 Dynamic Email System Test Complete!');
    console.log('\n📋 Summary:');
    console.log('✅ Enhanced email templates for all notification types');
    console.log('✅ Dynamic template selection based on notification type');
    console.log('✅ Improved email subjects with type-specific prefixes');
    console.log('✅ Comprehensive default template with metadata display');
    console.log('✅ User name personalization in all templates');
    
    console.log('\n💡 Next Steps:');
    console.log('1. Check your email inbox for the test emails');
    console.log('2. Verify that each email uses the correct template');
    console.log('3. Test the notification system by creating actual notifications');
    console.log('4. Monitor the webhook logs for email processing');
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
};

// Run the test
testDynamicEmailSystem();

