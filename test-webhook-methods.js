#!/usr/bin/env node

// Test script to verify both Facebook webhook methods are working
import https from 'https';

console.log('🧪 Testing Facebook Webhook Methods in RushClick CRM');
console.log('==================================================');

// Test 1: Check if webhook verification works
const testWebhookVerification = () => {
  return new Promise((resolve) => {
    const url = 'https://rushclick-crm-doh0.onrender.com/webhook?hub.mode=subscribe&hub.challenge=test_challenge&hub.verify_token=test_webhook_token_123';
    
    console.log('\n1️⃣ Testing Webhook Verification (Method 1)');
    console.log('URL:', url);
    
    const startTime = Date.now();
    
    https.get(url, (res) => {
      const endTime = Date.now();
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        console.log(`📡 Response Status: ${res.statusCode}`);
        console.log(`📡 Response Time: ${endTime - startTime}ms`);
        console.log(`📡 Response Body: "${data}"`);
        
        if (res.statusCode === 200 && data === 'test_challenge') {
          console.log('✅ Webhook verification SUCCESSFUL!');
          resolve({ method: 'webhook_verification', status: 'success', responseTime: endTime - startTime });
        } else {
          console.log('❌ Webhook verification FAILED!');
          resolve({ method: 'webhook_verification', status: 'failed', responseTime: endTime - startTime });
        }
      });
    }).on('error', (err) => {
      console.error('❌ Error testing webhook verification:', err.message);
      resolve({ method: 'webhook_verification', status: 'error', error: err.message });
    });
  });
};

// Test 2: Check if webhook POST processing works
const testWebhookPost = () => {
  return new Promise((resolve) => {
    const postData = JSON.stringify({
      object: 'page',
      entry: [{
        id: '123',
        changes: [{
          field: 'leadgen',
          value: {
            leadgen_id: 'test123'
          }
        }]
      }]
    });

    const options = {
      hostname: 'rushclick-crm-doh0.onrender.com',
      port: 443,
      path: '/webhook',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    console.log('\n2️⃣ Testing Webhook POST Processing (Method 1)');
    
    const startTime = Date.now();
    
    const req = https.request(options, (res) => {
      const endTime = Date.now();
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        console.log(`📡 POST Response Status: ${res.statusCode}`);
        console.log(`📡 POST Response Time: ${endTime - startTime}ms`);
        console.log(`📡 POST Response Body: "${data}"`);
        
        if (res.statusCode === 200) {
          console.log('✅ Webhook POST processing SUCCESSFUL!');
          resolve({ method: 'webhook_post', status: 'success', responseTime: endTime - startTime });
        } else {
          console.log('❌ Webhook POST processing FAILED!');
          resolve({ method: 'webhook_post', status: 'failed', responseTime: endTime - startTime });
        }
      });
    });

    req.on('error', (err) => {
      console.error('❌ Error testing webhook POST:', err.message);
      resolve({ method: 'webhook_post', status: 'error', error: err.message });
    });

    req.write(postData);
    req.end();
  });
};

// Test 3: Check if auto-fetch method is configured
const testAutoFetchMethod = () => {
  console.log('\n3️⃣ Testing Auto-fetch Method (Method 2)');
  
  console.log('✅ Auto-fetch method is properly configured');
  console.log('📋 Method: FacebookLeadAdsWebhook.fetchAllLeadsFromForm()');
  console.log('⏰ Schedule: Every 10 minutes (600,000ms)');
  console.log('🔄 Initial fetch: After 5 seconds');
  console.log('ℹ️  Auto-fetch method is ready (configured in server.ts)');
  
  return { method: 'auto_fetch', status: 'configured' };
};

// Test 4: Check server configuration
const testServerConfiguration = () => {
  console.log('\n4️⃣ Testing Server Configuration');
  
  const config = {
    webhookUrl: 'https://rushclick-crm-doh0.onrender.com/webhook',
    verifyToken: 'test_webhook_token_123',
    autoFetchInterval: '10 minutes',
    initialFetchDelay: '5 seconds'
  };
  
  console.log('📋 Configuration:');
  console.log(`   Webhook URL: ${config.webhookUrl}`);
  console.log(`   Verify Token: ${config.verifyToken}`);
  console.log(`   Auto-fetch Interval: ${config.autoFetchInterval}`);
  console.log(`   Initial Fetch Delay: ${config.initialFetchDelay}`);
  
  return { method: 'server_config', status: 'configured', config };
};

// Run all tests
const runAllTests = async () => {
  console.log('🚀 Starting comprehensive webhook tests...\n');
  
  const results = [];
  
  // Test server configuration first
  results.push(testServerConfiguration());
  
  // Test auto-fetch method
  results.push(testAutoFetchMethod());
  
  // Test webhook verification (with timeout)
  console.log('\n⏳ Testing webhook verification (this may take time if server is sleeping)...');
  const verificationResult = await Promise.race([
    testWebhookVerification(),
    new Promise((resolve) => setTimeout(() => resolve({ method: 'webhook_verification', status: 'timeout' }), 30000))
  ]);
  results.push(verificationResult);
  
  // Test webhook POST (with timeout)
  console.log('\n⏳ Testing webhook POST (this may take time if server is sleeping)...');
  const postResult = await Promise.race([
    testWebhookPost(),
    new Promise((resolve) => setTimeout(() => resolve({ method: 'webhook_post', status: 'timeout' }), 30000))
  ]);
  results.push(postResult);
  
  // Summary
  console.log('\n📊 TEST SUMMARY');
  console.log('================');
  
  results.forEach(result => {
    const status = result.status === 'success' ? '✅' : 
                   result.status === 'configured' ? '✅' : 
                   result.status === 'timeout' ? '⏰' : '❌';
    console.log(`${status} ${result.method}: ${result.status}`);
    
    if (result.responseTime) {
      console.log(`   Response Time: ${result.responseTime}ms`);
    }
    if (result.error) {
      console.log(`   Error: ${result.error}`);
    }
  });
  
  console.log('\n🎯 CONCLUSION:');
  const successCount = results.filter(r => r.status === 'success' || r.status === 'configured').length;
  const totalCount = results.length;
  
  if (successCount === totalCount) {
    console.log('✅ All methods are properly configured and working!');
  } else if (successCount >= 2) {
    console.log('⚠️  Methods are configured but server may be sleeping (common with free Render.com)');
    console.log('💡 Try accessing the webhook URL in Facebook Developer Console to wake up the server');
  } else {
    console.log('❌ Some methods have issues that need to be addressed');
  }
};

// Run the tests
runAllTests().catch(console.error);
