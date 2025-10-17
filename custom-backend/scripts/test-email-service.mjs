#!/usr/bin/env node

/**
 * Test script to verify email service configuration
 * Run this to test if emails are working properly
 */

import dotenv from 'dotenv';
dotenv.config();

import { emailService } from './src/services/emailService.js';

async function testEmailService() {
  console.log('🧪 Testing Email Service Configuration...\n');
  
  // Check service status
  const status = emailService.getServiceStatus();
  console.log('📊 Service Status:', JSON.stringify(status, null, 2));
  
  if (!status.configured) {
    console.error('❌ Email service is not properly configured!');
    console.error('Required environment variables:');
    console.error('- SMTP_USER');
    console.error('- SMTP_PASS');
    console.error('- SMTP_HOST (optional, defaults to smtp.gmail.com)');
    console.error('- SMTP_PORT (optional, defaults to 587)');
    return;
  }
  
  console.log('✅ Email service is configured properly!\n');
  
  // Test sending a simple email
  const testEmail = {
    to: 'priya.rushclickmedia@gmail.com', // Change this to your email
    subject: 'Test Email from RushClick CRM Backend',
    text: 'This is a test email to verify the email service is working correctly.',
    html: `
      <h2>Test Email</h2>
      <p>This is a test email to verify the email service is working correctly.</p>
      <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
      <p><strong>Service:</strong> RushClick CRM Backend</p>
    `
  };
  
  try {
    console.log('📤 Sending test email...');
    const result = await emailService.sendEmail(testEmail);
    
    if (result.success) {
      console.log('✅ Test email sent successfully!');
      console.log('📧 Message ID:', result.messageId);
      console.log('🔧 Service:', result.service);
    } else {
      console.error('❌ Failed to send test email');
    }
  } catch (error) {
    console.error('❌ Error sending test email:', error);
  }
}

// Run the test
testEmailService()
  .then(() => {
    console.log('\n🏁 Email service test completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n💥 Email service test failed:', error);
    process.exit(1);
  });
