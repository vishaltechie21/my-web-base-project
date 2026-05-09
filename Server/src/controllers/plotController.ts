import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export const findPlotId = async (req: Request, res: Response): Promise<void> => {
  const { projectId, plotNumber, blockId } = req.query;

  if (!projectId || !plotNumber) {
    res.status(400).json({ error: 'Project ID and Plot Number are required' });
    return;
  }

  try {
    let query = supabase
      .from('plots')
      .select('id')
      .eq('project_id', projectId)
      .ilike('plot_number', String(plotNumber).trim());

    if (blockId) {
      query = query.eq('block_id', blockId);
    } else {
      query = query.is('block_id', null);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    res.status(200).json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
