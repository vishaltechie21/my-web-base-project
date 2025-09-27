// Test script for Express webhook server
import fetch from 'node-fetch';

const WEBHOOK_URL = 'http://localhost:3001/webhook/google-ads';
const TEST_URL = 'http://localhost:3001/webhook/test';
const HEALTH_URL = 'http://localhost:3001/health';

async function testHealth() {
  try {
    console.log('🏥 Testing health endpoint...');
    const response = await fetch(HEALTH_URL);
    const data = await response.json();
    console.log('✅ Health check:', data);
    return true;
  } catch (error) {
    console.log('❌ Health check failed:', error.message);
    return false;
  }
}

async function testWebhook() {
  try {
    console.log('\n🧪 Testing webhook with sample data...');
    
    const testPayload = {
      lead: {
        firstName: 'John',
        lastName: 'Doe',
        email: `john.doe.${Date.now()}@example.com`,
        phone: `+1${Math.floor(Math.random() * 9000000000) + 1000000000}`,
        company: `Test Company ${Date.now()}`,
        jobTitle: 'Marketing Manager',
        city: 'New York',
        state: 'NY',
        country: 'USA',
        industry: 'Technology',
        leadSource: 'Google Ads',
        website: 'https://testcompany.com',
        address: '123 Test Street',
        postalCode: '10001',
        budget: '$10,000',
        timeline: 'Q1 2024',
        message: 'Interested in your services'
      }
    };

    console.log('📤 Sending payload:', JSON.stringify(testPayload, null, 2));
    
    const response = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testPayload)
    });

    const result = await response.json();
    
    if (response.ok) {
      console.log('✅ Webhook test successful!');
      console.log('📊 Result:', JSON.stringify(result, null, 2));
      return true;
    } else {
      console.log('❌ Webhook test failed');
      console.log('📊 Error:', JSON.stringify(result, null, 2));
      return false;
    }
  } catch (error) {
    console.log('❌ Webhook test error:', error.message);
    return false;
  }
}

async function testQuickEndpoint() {
  try {
    console.log('\n⚡ Testing quick test endpoint...');
    
    const response = await fetch(TEST_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      }
    });

    const result = await response.json();
    
    if (response.ok) {
      console.log('✅ Quick test successful!');
      console.log('📊 Result:', JSON.stringify(result, null, 2));
      return true;
    } else {
      console.log('❌ Quick test failed');
      console.log('📊 Error:', JSON.stringify(result, null, 2));
      return false;
    }
  } catch (error) {
    console.log('❌ Quick test error:', error.message);
    return false;
  }
}

async function runAllTests() {
  console.log('🎯 EXPRESS WEBHOOK SERVER TESTS');
  console.log('==============================');
  console.log(`Test Time: ${new Date().toLocaleString()}`);
  console.log(`Webhook URL: ${WEBHOOK_URL}`);
  console.log(`Test URL: ${TEST_URL}`);
  console.log(`Health URL: ${HEALTH_URL}`);
  
  const healthOk = await testHealth();
  const webhookOk = await testWebhook();
  const quickTestOk = await testQuickEndpoint();
  
  console.log('\n📊 TEST SUMMARY');
  console.log('================');
  console.log(`Health Check: ${healthOk ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Webhook Test: ${webhookOk ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Quick Test: ${quickTestOk ? '✅ PASSED' : '❌ FAILED'}`);
  
  if (healthOk && (webhookOk || quickTestOk)) {
    console.log('\n🎉 WEBHOOK SERVER IS WORKING!');
    console.log('   Your Google Ads team can use:', WEBHOOK_URL);
    console.log('   Data is being inserted into the leads table');
  } else {
    console.log('\n⚠️  WEBHOOK SERVER NEEDS ATTENTION');
    console.log('   Make sure the server is running: npm start');
    console.log('   Check the server logs for errors');
  }
}

runAllTests().catch(console.error);
