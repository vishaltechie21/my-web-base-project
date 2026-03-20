import { Request, Response } from 'express';
import { aiCallingService } from '../services/aiCallingService.js';

export const aiCallingController = {
  /**
   * Initiate an AI-powered outbound call
   */
  initiateCall: async (req: Request, res: Response) => {
    try {
      const { organizationToken, leadId, phoneNumber, agentId, leadName, leadData } = req.body;

      if (!organizationToken || !phoneNumber) {
        const missing = [];
        if (!organizationToken) missing.push('organizationToken');
        if (!phoneNumber) missing.push('phoneNumber');
        return res.status(400).json({
          success: false,
          error: `Missing required fields: ${missing.join(', ')}`
        });
      }

      const finalAgentId = agentId || 'Shalini-ai-agent';

      const result = await aiCallingService.initiateCall({
        organizationToken,
        leadId,
        phoneNumber,
        agentId: finalAgentId,
        leadName,
        leadData
      });

      return res.json(result);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to initiate AI call';
      console.error('Error initiating AI call:', error);
      return res.status(500).json({
        success: false,
        error: errorMessage
      });
    }
  },

  /**
   * Get call status
   */
  getCallStatus: async (req: Request, res: Response) => {
    try {
      const { callSid } = req.params;
      
      if (!callSid) {
        return res.status(400).json({
          success: false,
          error: 'CallSid is required'
        });
      }
      
      const status = await aiCallingService.getCallStatus(callSid);
      
      if (!status) {
        return res.status(404).json({
          success: false,
          error: 'Call not found'
        });
      }

      return res.json({
        success: true,
        data: status
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to get call status';
      console.error('Error getting call status:', error);
      return res.status(500).json({
        success: false,
        error: errorMessage
      });
    }
  },

  /**
   * Handle when outbound call is answered (Twilio webhook)
   */
  handleOutboundCall: async (req: Request, res: Response) => {
    try {
      const twiml = await aiCallingService.handleOutboundCall(req.body);
      res.type('text/xml');
      res.send(twiml);
    } catch (error: unknown) {
      console.error('Error handling outbound call:', error);
      res.type('text/xml');
      res.send(aiCallingService.getErrorTwiml());
    }
  },

  /**
   * Handle speech gathering (Twilio webhook)
   */
  handleGather: async (req: Request, res: Response) => {
    // Debug: log raw request so we see what Twilio sends and if body was parsed
    const contentType = req.headers['content-type'] ?? 'missing';
    const bodyKeys = req.body && typeof req.body === 'object' ? Object.keys(req.body).sort().join(', ') : 'none';
    const speechLen = req.body?.SpeechResult != null ? String(req.body.SpeechResult).length : -1;
    const unstableLen = req.body?.UnstableSpeechResult != null ? String(req.body.UnstableSpeechResult).length : -1;
    console.log('📞 [AI Gather] INCOMING: Content-Type=', contentType, '| body keys=', bodyKeys, '| SpeechResult length=', speechLen, '| UnstableSpeechResult length=', unstableLen);
    try {
      const twiml = await aiCallingService.handleGather(req.body);
      res.type('text/xml');
      res.send(twiml);
    } catch (error: unknown) {
      console.error('Error handling gather:', error);
      res.type('text/xml');
      res.send(aiCallingService.getErrorTwiml());
    }
  },

  /**
   * Handle call status updates (Twilio webhook)
   */
  handleCallStatus: async (req: Request, res: Response) => {
    try {
      await aiCallingService.handleCallStatus(req.body);
      res.status(200).send('OK');
    } catch (error: unknown) {
      console.error('Error handling call status:', error);
      res.status(200).send('OK'); // Always return OK to Twilio
    }
  }
};
