/**
 * SIMPLE FCM NOTIFICATION TEST
 * 
 * This script directly inserts a notification into the database
 * for a user with an FCM token, then triggers the webhook manually.
 * 
 * Usage:
 *   node scripts/simple-fcm-test.mjs
 */

import { createClient } from '@supabase/supabase-js';
import fetch from 'node-fetch';

// ===== CONFIGURATION =====
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://swnpdsbdfzitfvcmgbqv.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3bnBkc2JkZnppdGZ2Y21nYnF2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODYwNjQ0MiwiZXhwIjoyMDc0MTgyNDQyfQ.6-eiZNPSsZKJaLGFvNovRgeheWO9v0R0hDPPB_i4BFo';
const BACKEND_URL = 'http://localhost:3002';

// ===== SETUP =====
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

console.log('\n🚀 Starting FCM Notification Test...\n');

// Step 1: Find user with FCM token
console.log('Step 1: Finding user with FCM token...');
const { data: users, error: userError } = await supabase
  .from('users')
  .select('id, email, name, fcm_token')
  .eq('token_active', true)
  .not('fcm_token', 'is', null)
  .limit(1);

if (userError || !users || users.length === 0) {
  console.error('❌ No users with FCM token found!');
  console.log('💡 Login to the app first to generate an FCM token.');
  process.exit(1);
}

const user = users[0];
console.log(`✅ Found user: ${user.name} (${user.email})`);
console.log(`   User ID: ${user.id}`);
console.log(`   FCM Token: ${user.fcm_token.substring(0, 30)}...\n`);

// Step 2: Create notification
console.log('Step 2: Creating notification in database...');
const { data: notification, error: notifError } = await supabase
  .from('notification')
  .insert({
    user_id: user.id,
    title: 'Test Push Notification',
    body: `Test from script at ${new Date().toLocaleTimeString()}`,
    type: 'message',
    priority: 'high',
    channels: ['in_app', 'push'],
    metadata: { test: true, timestamp: Date.now() },
    delivery_status: 'pending'
  })
  .select()
  .single();

if (notifError) {
  console.error('❌ Failed to create notification:', notifError.message);
  process.exit(1);
}

console.log(`✅ Notification created with ID: ${notification.id}\n`);

// Step 3: Trigger webhook
console.log('Step 3: Triggering webhook...');
try {
  const response = await fetch(`${BACKEND_URL}/webhook/notification/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notification })
  });

  const result = await response.json();
  
  if (response.ok && result.success) {
    console.log('✅ Webhook triggered successfully!');
    if (result.pushSent) {
      console.log('   📱 Push notification sent!');
      console.log(`   Success: ${result.result?.successCount || 0}`);
      console.log(`   Failed: ${result.result?.failureCount || 0}`);
    } else {
      console.log(`   ⚠️  ${result.message}`);
    }
  } else {
    console.error('❌ Webhook failed:', result);
  }
} catch (error) {
  console.error('❌ Error calling webhook:', error.message);
  console.log('💡 Make sure backend is running: cd costume-backend && npm start');
  process.exit(1);
}

// Step 4: Check status
console.log('\nStep 4: Checking notification status...');
await new Promise(resolve => setTimeout(resolve, 1000));

const { data: updated } = await supabase
  .from('notification')
  .select('delivery_status, sent_at')
  .eq('id', notification.id)
  .single();

if (updated) {
  console.log(`   Status: ${updated.delivery_status}`);
  console.log(`   Sent at: ${updated.sent_at || 'Not sent'}`);
}

console.log('\n✅ TEST COMPLETE!');
console.log('📱 Check your device for the push notification!\n');
