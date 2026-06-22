#!/usr/bin/env node
/**
 * Auto-Logout Testing Script
 * 
 * This script helps verify that the auto-logout feature is working correctly.
 * It queries the database to show sessions and their inactivity status.
 */

import { supabase } from '../src/config/database.js';

const INACTIVITY_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes (testing mode)

async function testAutoLogout() {
  console.log('🔍 Auto-Logout System Test\n');
  console.log(`Inactivity Timeout: ${INACTIVITY_TIMEOUT_MS / 1000} seconds\n`);

  try {
    // Get all active sessions
    const { data: sessions, error } = await supabase
      .from('user_sessions')
      .select('id, user_id, login_at, last_activity_at, is_active, ip_address, browser')
      .eq('is_active', true)
      .order('last_activity_at', { ascending: false });

    if (error) {
      console.error('❌ Error fetching sessions:', error);
      return;
    }

    if (!sessions || sessions.length === 0) {
      console.log('ℹ️  No active sessions found.');
      return;
    }

    console.log(`Found ${sessions.length} active session(s):\n`);

    const now = new Date();
    const inactivityThreshold = new Date(now.getTime() - INACTIVITY_TIMEOUT_MS);

    for (const session of sessions) {
      const lastActivity = new Date(session.last_activity_at);
      const inactiveFor = Math.floor((now.getTime() - lastActivity.getTime()) / 1000);
      const inactiveMinutes = Math.floor(inactiveFor / 60);
      const inactiveSeconds = inactiveFor % 60;
      const shouldExpire = lastActivity < inactivityThreshold;

      console.log(`📋 Session ID: ${session.id.substring(0, 8)}...`);
      console.log(`   User ID: ${session.user_id.substring(0, 8)}...`);
      console.log(`   Last Activity: ${lastActivity.toLocaleString()}`);
      console.log(`   Inactive For: ${inactiveMinutes}m ${inactiveSeconds}s`);
      console.log(`   IP: ${session.ip_address || 'N/A'}`);
      console.log(`   Browser: ${session.browser || 'N/A'}`);

      if (shouldExpire) {
        console.log(`   ⚠️  STATUS: SHOULD BE LOGGED OUT (inactive > ${INACTIVITY_TIMEOUT_MS / 1000}s)`);
      } else {
        const remainingSeconds = Math.floor((inactivityThreshold.getTime() - lastActivity.getTime()) / 1000);
        const remainingMinutes = Math.abs(Math.floor(remainingSeconds / 60));
        const remSeconds = Math.abs(remainingSeconds % 60);
        console.log(`   ✅ STATUS: Still active (${remainingMinutes}m ${remSeconds}s until auto-logout)`);
      }

      console.log('');
    }

    // Summary
    const expiredSessions = sessions.filter(s =>
      new Date(s.last_activity_at) < inactivityThreshold
    );

    if (expiredSessions.length > 0) {
      console.log(`\n⚠️  ${expiredSessions.length} session(s) should be logged out by SessionExpiryService`);
      console.log('   These will be revoked on the next check (every 30 seconds)');
    } else {
      console.log('\n✅ All sessions are within the activity window');
    }

  } catch (error) {
    console.error('❌ Unexpected error:', error);
  }
}

// Check activity update endpoint usage
async function checkRecentActivityUpdates() {
  console.log('\n\n🔍 Checking Recent Activity Updates\n');

  try {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    const { data: recentSessions, error } = await supabase
      .from('user_sessions')
      .select('id, user_id, last_activity_at, login_at')
      .eq('is_active', true)
      .gte('last_activity_at', fiveMinutesAgo)
      .order('last_activity_at', { ascending: false });

    if (error) {
      console.error('❌ Error:', error);
      return;
    }

    if (!recentSessions || recentSessions.length === 0) {
      console.log('ℹ️  No recent activity in the last 5 minutes.');
      return;
    }

    console.log(`Found ${recentSessions.length} session(s) with activity in the last 5 minutes:\n`);

    for (const session of recentSessions) {
      const lastActivity = new Date(session.last_activity_at);
      const loginTime = new Date(session.login_at);
      const secondsAgo = Math.floor((Date.now() - lastActivity.getTime()) / 1000);

      console.log(`📋 Session: ${session.id.substring(0, 8)}...`);
      console.log(`   Last Activity: ${secondsAgo}s ago (${lastActivity.toLocaleTimeString()})`);
      console.log(`   Logged in: ${loginTime.toLocaleString()}`);
      console.log('');
    }

  } catch (error) {
    console.error('❌ Unexpected error:', error);
  }
}

// Main execution
(async () => {
  await testAutoLogout();
  await checkRecentActivityUpdates();

  console.log('\n📖 To test auto-logout manually:');
  console.log('   1. Log in to the application');
  console.log('   2. Do NOT move mouse, type, scroll, or touch');
  console.log('   3. Wait 3 minutes');
  console.log('   4. You should be automatically logged out\n');

  console.log('💡 Run this script again to check session status\n');

  process.exit(0);
})();
