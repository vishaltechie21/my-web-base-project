import express from 'express';
import { otpService, IS_OTP } from '../services/otpService.js';

const router = express.Router();

/**
 * Generate and send OTP for plot hold
 */
router.post('/generate', async (req, res) => {
    try {
        const { userId, plotIds, leadId, action } = req.body;

        if (!userId || !plotIds || !leadId) {
            return res.status(400).json({ success: false, message: 'userId, plotIds, and leadId are required' });
        }

        if (!IS_OTP) {
            return res.json({ success: true, message: 'OTP is disabled', otpRequired: false });
        }

        const otpCode = await otpService.generatePlotOtp(plotIds, leadId, userId);
        await otpService.sendOtp(userId, otpCode, action, plotIds);

        return res.json({ success: true, message: 'OTP sent successfully', otpRequired: true });
    } catch (error: unknown) {
        console.error('Error generating OTP:', error);
        return res.status(500).json({ success: false, message: (error as Error).message || 'Internal server error' });
    }
});

/**
 * Verify OTP for plot hold
 */
router.post('/verify', async (req, res) => {
    try {
        const { plotIds, leadId, otpCode } = req.body;

        if (!plotIds || !leadId || !otpCode) {
            return res.status(400).json({ success: false, message: 'plotIds, leadId, and otpCode are required' });
        }

        const isValid = await otpService.verifyPlotOtp(plotIds, leadId, otpCode);

        if (isValid) {
            return res.json({ success: true, message: 'OTP verified successfully' });
        } else {
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
        }
    } catch (error: unknown) {
        console.error('Error verifying OTP:', error);
        return res.status(500).json({ success: false, message: (error as Error).message || 'Internal server error' });
    }
});

export default router;
