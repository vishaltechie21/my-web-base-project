import express from 'express';
import { emailService } from '../services/emailService.js';

const router = express.Router();

/**
 * Test email service endpoint
 * GET /api/test-email?to=email@example.com
 */
router.get('/test-email', async (req, res) => {
  try {
    const { to } = req.query;
    
    if (!to) {
      return res.status(400).json({ 
        error: 'Missing required parameter: to',
        example: '/api/test-email?to=your-email@example.com'
      });
    }

    console.log('🧪 EMAIL TEST ENDPOINT CALLED');
    console.log('🧪 Test email to:', to);
    
    // Check service status first
    const status = emailService.getServiceStatus();
    console.log('🧪 Email service status:', status);
    
    if (!status.configured) {
      return res.status(500).json({
        success: false,
        error: 'Email service not configured',
        status
      });
    }

    // Send test email
    const testEmail = {
      to: to as string,
      subject: 'Test Email from RushClick CRM Backend',
      text: 'This is a test email to verify the email service is working correctly.',
      html: `
        <h2>Test Email</h2>
        <p>This is a test email to verify the email service is working correctly.</p>
        <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
        <p><strong>Service:</strong> RushClick CRM Backend</p>
        <p><strong>Test ID:</strong> ${Math.random().toString(36).substr(2, 9)}</p>
      `
    };

    console.log('🧪 Sending test email...');
    const result = await emailService.sendEmail(testEmail);
    
    console.log('🧪 Test email result:', result);
    
    return res.json({
      success: true,
      message: 'Test email sent successfully',
      result,
      status
    });

  } catch (error) {
    console.error('🧪 EMAIL TEST ERROR:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      details: error instanceof Error ? error.stack : 'No stack trace'
    });
  }
});

export default router;
