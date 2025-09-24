#!/usr/bin/env node
/**
 * Test script for create_org_bundle Edge Function
 * Tests the complete flow: login as admin, create organization bundle
 */

import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

// Load environment variables
dotenv.config()

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

async function testEdgeFunctionWorking() {
  console.log('🧪 Testing create_org_bundle Edge Function with unique emails...\n')

  try {
    // 1. Login as administrator
    console.log('1️⃣ Logging in as administrator...')
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: 'admin@test.com',
      password: 'AdminPass123!'
    })

    if (authError) {
      console.error('❌ Auth failed:', authError.message)
      return
    }

    console.log('✅ Logged in as:', authData.user?.email)

    // 2. Test Edge Function call with unique emails
    console.log('\n2️⃣ Calling create_org_bundle Edge Function...')
    
    const timestamp = Date.now()
    const testPayload = {
      superAdmin: {
        name: 'Test Super Admin',
        email: `superadmin-${timestamp}@testorg.com`,
        password: 'SuperPass123!'
      },
      subAdmins: [
        {
          name: 'Test Sub Admin 1',
          email: `subadmin1-${timestamp}@testorg.com`,
          password: 'SubPass123!',
          usersCount: 2
        },
        {
          name: 'Test Sub Admin 2',
          email: `subadmin2-${timestamp}@testorg.com`,
          password: 'SubPass123!',
          usersCount: 1
        }
      ]
    }

    console.log('📤 Sending payload with unique emails...')

    const { data, error } = await supabase.functions.invoke('create_org_bundle', {
      body: testPayload
    })

    if (error) {
      console.error('❌ Edge Function error:', error)
      
      // Try to get the response body
      if (error.context && error.context.body) {
        try {
          const response = error.context
          const clonedResponse = response.clone()
          const errorBody = await clonedResponse.text()
          console.log('📊 Error response body:', errorBody)
        } catch (e) {
          console.error('❌ Could not read error body:', e.message)
        }
      }
      return
    }

    console.log('✅ Edge Function response:', JSON.stringify(data, null, 2))

    // 3. Verify data in database
    console.log('\n3️⃣ Verifying created data in database...')
    
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10)

    if (usersError) {
      console.error('❌ Database query error:', usersError.message)
      return
    }

    console.log('📊 Recent users in database:')
    users?.forEach(user => {
      console.log(`  - ${user.name} (${user.email}) - Role: ${user.role} - Status: ${user.status}`)
    })

    // 4. Check audit logs
    console.log('\n4️⃣ Checking audit logs...')
    const { data: auditLogs, error: auditError } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5)

    if (auditError) {
      console.error('❌ Audit logs query error:', auditError.message)
    } else {
      console.log('📋 Recent audit logs:')
      auditLogs?.forEach(log => {
        console.log(`  - ${log.action} by ${log.actor_user_id} at ${log.created_at}`)
      })
    }

    console.log('\n🎉 Test completed successfully!')

  } catch (error) {
    console.error('❌ Test failed:', error.message)
  } finally {
    // Cleanup: sign out
    await supabase.auth.signOut()
    console.log('\n👋 Signed out')
  }
}

// Run the test
testEdgeFunctionWorking()
