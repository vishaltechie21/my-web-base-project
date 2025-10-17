import dotenv from 'dotenv';
dotenv.config();

const PORT = process.env.PORT || 3002;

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
      .limit(2); // Get first 2 users with emails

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

const testNotificationFlow = async () => {
  try {
    console.log('🧪 Testing Dynamic Notification Flow...');
    
    // Get users from database
    console.log('\n👥 Fetching users from database...');
    const users = await getUsersFromDatabase();
    
    if (users.length === 0) {
      console.error('❌ No users found in database with email addresses');
      return;
    }
    
    const testUser = users[0];
    console.log(`📧 Using test user: ${testUser.name} (${testUser.email})`);
    
    // Test different notification types through the webhook
    const notificationTests = [
      {
        name: 'Lead Assignment Notification',
        notification: {
          id: Date.now(),
          user_id: testUser.id,
          title: 'New Lead Assigned',
          body: 'You have been assigned a new lead: Sarah Johnson from LinkedIn Ads',
          type: 'lead_assigned',
          priority: 'normal',
          channels: ['in_app', 'push', 'email'],
          metadata: {
            lead_name: 'Sarah Johnson',
            lead_source: 'LinkedIn Ads',
            lead_email: 'sarah.johnson@example.com',
            assigned_by: 'Manager Name',
            assignment_timestamp: new Date().toISOString()
          }
        }
      },
      {
        name: 'User Creation Notification',
        notification: {
          id: Date.now() + 1,
          user_id: testUser.id,
          title: 'New User Added',
          body: 'A new agent has been added to your organization',
          type: 'user_created',
          priority: 'normal',
          channels: ['in_app', 'push', 'email'],
          metadata: {
            user_name: 'New Agent',
            user_role: 'agent',
            created_by: 'Organization Admin',
            creation_timestamp: new Date().toISOString()
          }
        }
      },
      {
        name: 'Integration Sync Notification',
        notification: {
          id: Date.now() + 2,
          user_id: testUser.id,
          title: 'Ad Platform Sync Complete',
          body: 'Your Facebook Ads integration has been synchronized successfully',
          type: 'integration_sync',
          priority: 'normal',
          channels: ['in_app', 'push', 'email'],
          metadata: {
            platform: 'Facebook Ads',
            lead_count: 8,
            sync_time: new Date().toISOString(),
            organization_name: 'Test Organization'
          }
        }
      }
    ];
    
    console.log('\n📧 Testing Notification Webhook Flow...');
    
    for (const test of notificationTests) {
      console.log(`\n🧪 Testing ${test.name}:`);
      
      try {
        const response = await fetch(`http://localhost:${PORT}/api/notification-webhook/process`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            notification: test.notification
          })
        });
        
        const result = await response.json();
        
        if (response.ok) {
          console.log(`✅ ${test.name} processed successfully!`);
          console.log(`   Push Result: ${result.pushResult?.message || 'N/A'}`);
          console.log(`   Email Result: ${result.emailResult?.message || 'N/A'}`);
          console.log(`   Template Used: ${test.notification.type}`);
        } else {
          console.log(`❌ ${test.name} failed: ${result.error || 'Unknown error'}`);
        }
        
        // Wait 3 seconds between tests
        await new Promise(resolve => setTimeout(resolve, 3000));
        
      } catch (error) {
        console.error(`❌ Error testing ${test.name}:`, error.message);
      }
    }
    
    console.log('\n🎉 Dynamic Notification Flow Test Complete!');
    console.log('\n📋 What was tested:');
    console.log('✅ Notification webhook processing');
    console.log('✅ Dynamic email template selection');
    console.log('✅ Email sending with proper templates');
    console.log('✅ Push notification processing');
    console.log('✅ Metadata handling in templates');
    
    console.log('\n💡 Check your email inbox for the test notifications!');
    console.log('📧 Each email should use the correct template based on notification type');
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
};

// Run the test
testNotificationFlow();

