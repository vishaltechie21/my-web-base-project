import { supabase } from '../config/supabase';
import type { Project, ProjectWithPlots } from '../types/project';

export class ProjectService {
  /**
   * Get all projects for a user based on their role and organization
   */
  static async getProjects(organizationId: string): Promise<Project[]> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching projects:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      console.error('Error in getProjects:', error);
      throw error;
    }
  }

  /**
   * Get a single project with all its plots and blocks
   */
  static async getProjectWithPlots(projectId: string): Promise<ProjectWithPlots | null> {
    try {
      // Fetch project
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single();

      if (projectError) {
        console.error('Error fetching project:', projectError);
        throw new Error(projectError.message);
      }

      if (!project) {
        return null;
      }

      // Fetch blocks
      const { data: blocks, error: blocksError } = await supabase
        .from('blocks')
        .select('*')
        .eq('project_id', projectId)
        .order('name', { ascending: true });

      if (blocksError) {
        console.error('Error fetching blocks:', blocksError);
        throw new Error(blocksError.message);
      }

      // Fetch plots (Supabase has default limit of 1000, fetch in batches if needed)
      let allPlots: any[] = [];
      let from = 0;
      const batchSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data: plotsBatch, error: plotsError } = await supabase
          .from('plots')
          .select('*')
          .eq('project_id', projectId)
          .order('plot_number', { ascending: true })
          .range(from, from + batchSize - 1);

        if (plotsError) {
          console.error('Error fetching plots:', plotsError);
          throw new Error(plotsError.message);
        }

        if (plotsBatch && plotsBatch.length > 0) {
          allPlots = [...allPlots, ...plotsBatch];
          from += batchSize;
          hasMore = plotsBatch.length === batchSize;
        } else {
          hasMore = false;
        }
      }

      const plots = allPlots;

      return {
        ...project,
        blocks: blocks || [],
        plots: plots || [],
      };
    } catch (error) {
      console.error('Error in getProjectWithPlots:', error);
      throw error;
    }
  }
}

