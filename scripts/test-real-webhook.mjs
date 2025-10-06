import { createClient } from '@supabase/supabase-js';
import fetch from 'node-fetch';

const SUPABASE_URL = 'https://swnpdsbdfzitfvcmgbqv.supabase.co';
const SUPABASE_SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3bnBkc2JkZnppdGZ2Y21nYnF2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODYwNjQ0MiwiZXhwIjoyMDc0MTgyNDQyfQ.6-eiZNPSsZKJaLGFvNovRgeheWO9v0R0hDPPB_i4BFo';
const REAL_WEBHOOK_URL = 'https://rushclick-crm.onrender.com/webhook/notification/process';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

console.log('\n' + '='.repeat(70));
console.log('🔍 REAL WEBHOOK TEST - Testing Against Render Deployment');
console.log('='.repeat(70) + '\n');

// Check how many users actually have FCM tokens
console.log('Step 1: Checking ACTUAL FCM token count in database...');
const { data: allUsers, count } = await supabase
  .from('users')
  .select('id, email, name, fcm_token, token_active, last_token_refresh', { count: 'exact' })
  .not('fcm_token', 'is', null);

console.log(`✅ Found ${count} users with FCM tokens in database\n`);

if (allUsers && allUsers.length > 0) {
  console.log('Users with FCM tokens:');
  allUsers.forEach((u, i) => {
    console.log(`  ${i+1}. ${u.name} (${u.email})`);
    console.log(`     Active: ${u.token_active}, Last refresh: ${u.last_token_refresh || 'Never'}`);
  });
  console.log('');
}

// Test webhook health
console.log('Step 2: Testing Render webhook health...');
try {
  const healthResponse = await fetch('https://rushclick-crm.onrender.com/webhook/notification/health');
  const healthData = await healthResponse.json();
  console.log('✅ Render webhook is responding:', healthData);
  console.log('');
} catch (error) {
  console.error('❌ Render webhook is not responding:', error.message);
  process.exit(1);
}

// Get user with most recent token
const { data: users } = await supabase
  .from('users')
  .select('*')
  .eq('token_active', true)
  .not('fcm_token', 'is', null)
  .order('last_token_refresh', { ascending: false })
  .limit(1);

if (!users || users.length === 0) {
  console.error('❌ No active FCM tokens found');
  console.log('\n💡 To fix: Login to the app to generate an FCM token');
  process.exit(1);
}

const user = users[0];
console.log('Step 3: Creating notification for user with freshest token...');
console.log(`   User: ${user.name} (${user.email})`);
console.log(`   Last token refresh: ${user.last_token_refresh}`);
console.log('');

// Create notification
const { data: notification, error: notifError } = await supabase
  .from('notification')
  .insert({
    user_id: user.id,
    title: 'REAL Webhook Test',
    body: `Testing REAL Render webhook at ${new Date().toLocaleTimeString()}`,
    type: 'message',
    priority: 'high',
    channels: ['in_app', 'push'],
    metadata: { test: true, webhook: 'render', timestamp: Date.now() },
    delivery_status: 'pending'
  })
  .select()
  .single();

if (notifError) {
  console.error('❌ Failed to create notification:', notifError);
  process.exit(1);
}

console.log(`✅ Notification created (ID: ${notification.id})\n`);

// Call REAL webhook
console.log('Step 4: Calling REAL Render webhook...');
console.log(`   URL: ${REAL_WEBHOOK_URL}`);
console.log('');

try {
  const startTime = Date.now();
  const response = await fetch(REAL_WEBHOOK_URL, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'User-Agent': 'Real-Webhook-Test'
    },
    body: JSON.stringify({ notification })
  });
  
  const responseTime = Date.now() - startTime;
  const responseText = await response.text();
  
  console.log(`Response Status: ${response.status} (${responseTime}ms)`);
  console.log(`Response Body:`);
  console.log(responseText);
  console.log('');
  
  const result = JSON.parse(responseText);
  
  if (result.success && result.pushSent) {
    console.log('✅ SUCCESS! Push notification sent via REAL webhook!');
    console.log(`   Success Count: ${result.result?.successCount || 0}`);
    console.log(`   Failure Count: ${result.result?.failureCount || 0}`);
  } else {
    console.log('⚠️  Webhook processed but push not sent');
    console.log(`   Reason: ${result.message}`);
  }
  
} catch (error) {
  console.error('❌ Webhook call failed:', error.message);
  console.log('\n💡 Check if Render backend is deployed and running');
  process.exit(1);
}

// Verify in database
console.log('\nStep 5: Verifying notification status in database...');
await new Promise(resolve => setTimeout(resolve, 2000));

const { data: updated } = await supabase
  .from('notification')
  .select('delivery_status, sent_at')
  .eq('id', notification.id)
  .single();

if (updated) {
  console.log(`   Status: ${updated.delivery_status}`);
  console.log(`   Sent at: ${updated.sent_at || 'Not sent'}`);
}

console.log('\n' + '='.repeat(70));
console.log('✅ TEST COMPLETE!');
console.log('📱 Check your device for the push notification!');
console.log('='.repeat(70) + '\n');
