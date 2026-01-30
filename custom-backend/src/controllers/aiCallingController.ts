import { Request, Response } from 'express';
import { aiCallingService } from '../services/aiCallingService.js';

export const aiCallingController = {
  /**
   * Initiate an AI-powered outbound call
   */
  initiateCall: async (req: Request, res: Response) => {
    try {
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'aiCallingController.ts:8',message:'Controller entry - raw request body',data:{bodyType:typeof req.body,bodyKeys:req.body?Object.keys(req.body):'null',bodyStringified:JSON.stringify(req.body).substring(0,200)},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
      // #endregion
      
      const { organizationToken, leadId, phoneNumber, agentId, leadName, leadData } = req.body;

      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'aiCallingController.ts:12',message:'After destructuring - field values',data:{hasOrgToken:!!organizationToken,orgTokenType:typeof organizationToken,hasPhone:!!phoneNumber,phoneType:typeof phoneNumber,phoneValue:phoneNumber?phoneNumber.substring(0,5)+'***':'null/undefined',hasAgentId:!!agentId,hasLeadId:!!leadId},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
      // #endregion

      // Log received data for debugging
      console.log('📞 [AICallingController] Received request:', {
        hasOrganizationToken: !!organizationToken,
        hasPhoneNumber: !!phoneNumber,
        hasAgentId: !!agentId,
        phoneNumber: phoneNumber ? phoneNumber.substring(0, 3) + '***' : 'missing',
        agentId: agentId || 'missing',
        leadId: leadId || 'none'
      });

      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'aiCallingController.ts:22',message:'Before validation check',data:{orgTokenCheck:!organizationToken?'MISSING':'PRESENT',phoneCheck:!phoneNumber?'MISSING':'PRESENT',orgTokenValue:organizationToken?'***':'null/undefined',phoneValue:phoneNumber?'***':'null/undefined'},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'C'})}).catch(()=>{});
      // #endregion
      
      if (!organizationToken || !phoneNumber) {
        const missing = [];
        if (!organizationToken) missing.push('organizationToken');
        if (!phoneNumber) missing.push('phoneNumber');
        
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'aiCallingController.ts:28',message:'Validation failed - returning 400',data:{missingFields:missing,errorMessage:`Missing required fields: ${missing.join(', ')}`},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'D'})}).catch(()=>{});
        // #endregion
        
        return res.status(400).json({
          success: false,
          error: `Missing required fields: ${missing.join(', ')}`
        });
      }

      // AI calling always uses "Deeksha" - agentId is optional
      const finalAgentId = agentId || 'deeksha-ai-agent';

      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'aiCallingController.ts:36',message:'Before service call',data:{finalAgentId,paramsToService:{hasOrgToken:!!organizationToken,hasPhone:!!phoneNumber,hasLeadId:!!leadId}},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'E'})}).catch(()=>{});
      // #endregion

      const result = await aiCallingService.initiateCall({
        organizationToken,
        leadId,
        phoneNumber,
        agentId: finalAgentId,
        leadName,
        leadData
      });

      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'aiCallingController.ts:45',message:'Service call result',data:{success:result.success,hasCallSid:!!result.callSid,message:result.message,error:result.error},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'E'})}).catch(()=>{});
      // #endregion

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
