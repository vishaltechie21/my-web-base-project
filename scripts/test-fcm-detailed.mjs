/**
 * DETAILED FCM TEST - Tests with most recent token
 */

import { createClient } from '@supabase/supabase-js';
import fetch from 'node-fetch';

const SUPABASE_URL = 'https://swnpdsbdfzitfvcmgbqv.supabase.co';
const SUPABASE_SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3bnBkc2JkZnppdGZ2Y21nYnF2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODYwNjQ0MiwiZXhwIjoyMDc0MTgyNDQyfQ.6-eiZNPSsZKJaLGFvNovRgeheWO9v0R0hDPPB_i4BFo';
const BACKEND_URL = 'http://localhost:3002';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

console.log('\n🔍 Testing FCM with most recently refreshed token...\n');

// Get user with most recent token refresh
const { data: users } = await supabase
  .from('users')
  .select('id, email, name, fcm_token, last_token_refresh')
  .eq('token_active', true)
  .not('fcm_token', 'is', null)
  .order('last_token_refresh', { ascending: false })
  .limit(1);

if (!users || users.length === 0) {
  console.error('❌ No users with FCM tokens found');
  process.exit(1);
}

const user = users[0];
console.log(`✅ Testing with: ${user.name} (${user.email})`);
console.log(`   Token refreshed: ${user.last_token_refresh}`);
console.log(`   Token: ${user.fcm_token.substring(0, 50)}...\n`);

// Create notification
console.log('Creating notification...');
const { data: notification, error: notifError } = await supabase
  .from('notification')
  .insert({
    user_id: user.id,
    title: 'FCM Test from Script',
    body: `Testing FCM at ${new Date().toLocaleTimeString()} for ${user.name}`,
    type: 'message',
    priority: 'high',
    channels: ['in_app', 'push'],
    metadata: { test: true, timestamp: Date.now() },
    delivery_status: 'pending'
  })
  .select()
  .single();

if (notifError) {
  console.error('❌ Failed to create notification:', notifError);
  process.exit(1);
}

console.log(`✅ Notification created with ID: ${notification.id}\n`);

// Trigger webhook with detailed logging
console.log('Triggering webhook...');
console.log(`URL: ${BACKEND_URL}/webhook/notification/process\n`);

try {
  const response = await fetch(`${BACKEND_URL}/webhook/notification/process`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'User-Agent': 'FCM-Test-Script'
    },
    body: JSON.stringify({ notification })
  });

  const responseText = await response.text();
  console.log(`Response Status: ${response.status}`);
  console.log(`Response Body:`);
  console.log(responseText);
  console.log('');

  const result = JSON.parse(responseText);
  
  if (result.success && result.pushSent) {
    console.log('✅ Success!');
    console.log(`   Success Count: ${result.result?.successCount || 0}`);
    console.log(`   Failure Count: ${result.result?.failureCount || 0}`);
    
    if (result.result?.failureCount > 0) {
      console.log('\n⚠️  Some tokens failed. This usually means:');
      console.log('   1. Token is expired (user needs to login again)');
      console.log('   2. Firebase credentials issue');
      console.log('   3. Token was generated on different device/browser');
      console.log('\n💡 Solution: Login to the app to generate a fresh FCM token');
    }
  } else {
    console.log('⚠️  Webhook processed but notification not sent');
    console.log(`   Reason: ${result.message || 'Unknown'}`);
  }
} catch (error) {
  console.error('❌ Error:', error.message);
}

console.log('\n' + '='.repeat(60));
console.log('📊 RECOMMENDATION:');
console.log('='.repeat(60));
console.log('The FCM tokens in your database may be expired.');
console.log('\nTo fix:');
console.log('1. Login to the app (http://localhost:5173)');
console.log('2. A fresh FCM token will be generated automatically');
console.log('3. Run this test again');
console.log('='.repeat(60) + '\n');
