/**
 * COMPREHENSIVE FCM NOTIFICATION TEST SCRIPT
 * 
 * This script tests the complete notification flow:
 * 1. Insert notification into database
 * 2. Trigger webhook
 * 3. Send FCM push notification
 * 4. Verify delivery
 */

import { createClient } from '@supabase/supabase-js';
import fetch from 'node-fetch';

// Configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://swnpdsbdfzitfvcmgbqv.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3bnBkc2JkZnppdGZ2Y21nYnF2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODYwNjQ0MiwiZXhwIjoyMDc0MTgyNDQyfQ.6-eiZNPSsZKJaLGFvNovRgeheWO9v0R0hDPPB_i4BFo';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3002';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// ANSI colors for console output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

function log(color, emoji, message) {
  console.log(`${colors[color]}${emoji} ${message}${colors.reset}`);
}

/**
 * Step 1: Get a user with FCM token
 */
async function getUserWithFCMToken() {
  log('blue', '🔍', 'Step 1: Finding user with FCM token...');
  
  const { data, error } = await supabase
    .from('users')
    .select('id, email, name, fcm_token, token_active')
    .eq('token_active', true)
    .not('fcm_token', 'is', null)
    .limit(1)
    .single();

  if (error) {
    log('red', '❌', `Error finding user: ${error.message}`);
    log('yellow', '⚠️', 'Make sure you have at least one user with an active FCM token!');
    log('yellow', '💡', 'Login to the app to generate an FCM token first.');
    return null;
  }

  if (!data) {
    log('red', '❌', 'No users found with active FCM tokens');
    log('yellow', '⚠️', 'Login to the app to generate an FCM token first.');
    return null;
  }

  log('green', '✅', `Found user: ${data.name} (${data.email})`);
  log('cyan', '🔑', `User ID: ${data.id}`);
  log('cyan', '📱', `FCM Token: ${data.fcm_token.substring(0, 30)}...`);
  
  return data;
}

/**
 * Step 2: Create notification in database
 */
async function createNotification(userId) {
  log('blue', '🔍', 'Step 2: Creating notification in database...');
  
  const notificationData = {
    user_id: userId,
    title: 'Test Push Notification',
    body: `This is an automated test notification sent at ${new Date().toLocaleTimeString()}`,
    type: 'message',
    priority: 'high',
    channels: ['in_app', 'push'],
    metadata: {
      test: true,
      timestamp: Date.now(),
      source: 'test_script'
    },
    delivery_status: 'pending'
  };

  log('cyan', '📝', 'Notification data:');
  console.log(JSON.stringify(notificationData, null, 2));

  const { data, error } = await supabase
    .from('notification')
    .insert(notificationData)
    .select()
    .single();

  if (error) {
    log('red', '❌', `Error creating notification: ${error.message}`);
    return null;
  }

  log('green', '✅', `Notification created with ID: ${data.id}`);
  return data;
}

/**
 * Step 3: Manually trigger webhook
 */
async function triggerWebhook(notification) {
  log('blue', '🔍', 'Step 3: Triggering webhook...');
  
  const webhookUrl = `${BACKEND_URL}/webhook/notification/process`;
  log('cyan', '🌐', `Webhook URL: ${webhookUrl}`);

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ notification })
    });

    const responseText = await response.text();
    log('cyan', '📥', `Response status: ${response.status}`);
    log('cyan', '📄', `Response body: ${responseText}`);

    if (!response.ok) {
      log('red', '❌', `Webhook failed with status ${response.status}`);
      return false;
    }

    const result = JSON.parse(responseText);
    
    if (result.success && result.pushSent) {
      log('green', '✅', 'Webhook processed successfully and push notification sent!');
      if (result.result) {
        log('cyan', '📊', `Success: ${result.result.successCount}, Failed: ${result.result.failureCount}`);
      }
      return true;
    } else if (result.success && !result.pushSent) {
      log('yellow', '⚠️', `Webhook processed but push not sent: ${result.message}`);
      return false;
    } else {
      log('red', '❌', 'Webhook failed');
      return false;
    }

  } catch (error) {
    log('red', '❌', `Error triggering webhook: ${error.message}`);
    log('yellow', '💡', 'Make sure the backend server is running on port 3002');
    return false;
  }
}

/**
 * Step 4: Verify notification status
 */
async function verifyNotificationStatus(notificationId) {
  log('blue', '🔍', 'Step 4: Verifying notification status...');
  
  // Wait a bit for the webhook to process
  await new Promise(resolve => setTimeout(resolve, 2000));

  const { data, error } = await supabase
    .from('notification')
    .select('*')
    .eq('id', notificationId)
    .single();

  if (error) {
    log('red', '❌', `Error fetching notification: ${error.message}`);
    return;
  }

  log('cyan', '📊', 'Notification status:');
  console.log(JSON.stringify({
    id: data.id,
    delivery_status: data.delivery_status,
    sent_at: data.sent_at,
    created_at: data.created_at
  }, null, 2));

  if (data.delivery_status === 'sent') {
    log('green', '✅', 'Notification marked as SENT in database!');
  } else if (data.delivery_status === 'failed') {
    log('red', '❌', 'Notification marked as FAILED in database');
  } else {
    log('yellow', '⚠️', `Notification status: ${data.delivery_status}`);
  }
}

/**
 * Step 5: Test backend health
 */
async function testBackendHealth() {
  log('blue', '🔍', 'Step 0: Testing backend health...');
  
  try {
    const healthUrl = `${BACKEND_URL}/webhook/notification/health`;
    const response = await fetch(healthUrl);
    const data = await response.json();
    
    if (response.ok) {
      log('green', '✅', 'Backend is healthy');
      log('cyan', '📊', JSON.stringify(data, null, 2));
      return true;
    } else {
      log('red', '❌', 'Backend health check failed');
      return false;
    }
  } catch (error) {
    log('red', '❌', `Backend is not reachable: ${error.message}`);
    log('yellow', '💡', 'Start the backend: cd costume-backend && npm start');
    return false;
  }
}

/**
 * Main test function
 */
async function runTest() {
  console.log('\n' + '='.repeat(60));
  log('magenta', '🚀', 'FCM NOTIFICATION TEST SCRIPT');
  console.log('='.repeat(60) + '\n');

  try {
    // Step 0: Test backend
    const backendHealthy = await testBackendHealth();
    if (!backendHealthy) {
      log('red', '❌', 'TEST FAILED: Backend is not running');
      log('yellow', '💡', 'Run: cd costume-backend && npm start');
      process.exit(1);
    }

    console.log('');

    // Step 1: Get user
    const user = await getUserWithFCMToken();
    if (!user) {
      log('red', '❌', 'TEST FAILED: No user with FCM token found');
      process.exit(1);
    }

    console.log('');

    // Step 2: Create notification
    const notification = await createNotification(user.id);
    if (!notification) {
      log('red', '❌', 'TEST FAILED: Could not create notification');
      process.exit(1);
    }

    console.log('');

    // Step 3: Trigger webhook
    const webhookSuccess = await triggerWebhook(notification);
    if (!webhookSuccess) {
      log('yellow', '⚠️', 'TEST COMPLETED WITH WARNINGS');
      log('yellow', '💡', 'Check backend logs for more details');
    }

    console.log('');

    // Step 4: Verify status
    await verifyNotificationStatus(notification.id);

    console.log('\n' + '='.repeat(60));
    if (webhookSuccess) {
      log('green', '✅', 'TEST COMPLETED SUCCESSFULLY!');
      log('cyan', '📱', 'Check your device for the push notification!');
    } else {
      log('yellow', '⚠️', 'TEST COMPLETED WITH ISSUES');
    }
    console.log('='.repeat(60) + '\n');

  } catch (error) {
    console.log('\n' + '='.repeat(60));
    log('red', '❌', 'TEST FAILED WITH ERROR');
    console.log('='.repeat(60) + '\n');
    console.error(error);
    process.exit(1);
  }
}

// Run the test
runTest();
