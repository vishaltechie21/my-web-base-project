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
   * Handle when outbound call is answered (vobiz webhook)
   */


  handleOutboundCall: async (req: Request, res: Response) => {
  try {
    console.log("🔥 OUTBOUND WEBHOOK HIT");
    
    const xml = await aiCallingService.handleOutboundCall(req.body);
    res.set("Content-Type", "text/xml");
    res.send(xml);
  } catch (error) {
    console.error("Error:", error);
    res.set("Content-Type", "text/xml");
    res.send("<Response></Response>");
  }
},

  /**
   * Handle speech gathering (vobiz webhook)
   */
 

  handleGather: async (req: Request, res: Response) => {
  try {
    const xml = await aiCallingService.handleGather(req.body);
    res.set("Content-Type", "text/xml");
    res.send(xml);
  } catch (error) {
    console.error("Error:", error);
    res.set("Content-Type", "text/xml");
    res.send("<Response></Response>");
  }
},

  /**
   * Handle call status updates (vobiz webhook)
   */
  handleCallStatus: async (req: Request, res: Response) => {
    try {
      await aiCallingService.handleCallStatus(req.body);
      res.status(200).send('OK');
    } catch (error: unknown) {
      console.error('Error handling call status:', error);
      res.status(200).send('OK'); 
    }
  }
};
