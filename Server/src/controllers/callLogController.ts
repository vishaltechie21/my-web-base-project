import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export const getCallLogStats = async (req: Request, res: Response): Promise<void | Response> => {
  const { organizationId, callingPlatform, callStatus } = req.query;

  if (!organizationId) {
    return res.status(400).json({ error: 'Organization ID is required' });
  }

  try {
    const statusFilter = callStatus ? String(callStatus).split(',') : ['completed', 'answered', 'missed'];

    let query = supabase
      .from('call_logs')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('call_status', statusFilter);

    if (callingPlatform) {
      query = query.eq('calling_platform', callingPlatform);
    }

    const { count, error } = await query;

    if (error) {
      throw error;
    }

    return res.status(200).json({ count });
  } catch (error: unknown) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  }
};
