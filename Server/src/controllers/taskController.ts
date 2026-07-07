import { Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';
import { TimelineWriteService } from '../services/timelineWriteService.js';
import {
  deduplicateTaskEvents,
  filterTasksByStatus,
  filterTasksByType,
  getTaskTypeCounts,
  paginateTasks,
  parseTaskSortField,
  parseTaskSortOrder,
  resolveTaskVisibleUserIds,
  searchTasks,
  sortTasks,
} from '../services/taskQueryService.js';

export class TaskController {
  static async createTask(req: CustomRequest, res: Response) {
    try {
      const taskData = req.body;
      const { userId, userRole, organizationId } = req;

      // Validate lead
      if (taskData.lead_id) {
        const { data: lead, error: leadError } = await supabase
          .from('leads')
          .select('id, organization_id')
          .eq('id', taskData.lead_id)
          .single();

        if (leadError || !lead) {
          return res.status(404).json({ success: false, error: 'Lead not found' });
        }

        // Security check
        if (userRole !== 'administrator' && lead.organization_id !== organizationId) {
          return res.status(403).json({ success: false, error: 'Unauthorized to create tasks for this lead' });
        }
      }

      // Prepare metadata
      const taskMetadata = {
        task_type: taskData.task_type,
        task_status: 'open',
        task_priority: taskData.task_priority,
        task_subject: taskData.task_subject,
        meeting_date: taskData.meeting_date,
        meeting_time: taskData.meeting_time,
        due_date: taskData.due_date,
        due_time: taskData.due_time,
        assigned_to: taskData.assigned_to
      };

      const eventId = await TimelineWriteService.createEvent(
        {
          lead_id: taskData.lead_id,
          event_type: 'task',
          event_subtype: 'task_created',
          title: `${taskData.task_type.charAt(0).toUpperCase() + taskData.task_type.slice(1)} Task: ${taskData.task_subject}`,
          description: taskData.description,
          metadata: taskMetadata,
          priority: taskData.task_priority,
          is_private: false
        },
        userId || '',
        userRole || '',
        organizationId || null
      );

      return res.status(201).json({ success: true, id: eventId });
    } catch (error: unknown) {
      console.error('Error in createTask controller:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getTasksForLead(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params;
      const { status, taskType, page, limit, sortBy, sortOrder, search } = req.query;

      let query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(id, name, role),
          lead:leads(
            full_name,
            assigned_to,
            assigned_user:users!leads_assigned_to_fkey(id, name, role)
          )
        `)
        .eq('lead_id', leadId)
        .eq('event_type', 'task')
        .in('event_subtype', ['task_created', 'task_updated'])
        .order('created_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;

      let tasks = deduplicateTaskEvents(data || []);
      if (status) tasks = filterTasksByStatus(tasks, status as string);
      const counts = getTaskTypeCounts(tasks);
      if (taskType) tasks = filterTasksByType(tasks, taskType as string);
      tasks = searchTasks(tasks, typeof search === 'string' ? search : undefined);
      tasks = sortTasks(
        tasks,
        parseTaskSortField(sortBy),
        parseTaskSortOrder(sortOrder)
      );

      if (page !== undefined) {
        const parsedPage = Math.max(1, Number(page) || 1);
        const parsedLimit = Math.max(1, Math.min(Number(limit) || 10, 100));
        const paginated = paginateTasks(tasks, parsedPage, parsedLimit);
        return res.status(200).json({
          success: true,
          ...paginated,
          counts,
        });
      }

      return res.status(200).json({ success: true, data: tasks, counts });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getTasksForUser(req: CustomRequest, res: Response) {
    try {
      const { userId, userRole, organizationId } = req;
      const { status, taskType, page, limit, sortBy, sortOrder, search } = req.query;

      let query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(id, name, role),
          lead:leads(
            full_name,
            assigned_to,
            assigned_user:users!leads_assigned_to_fkey(id, name, role)
          )
        `)
        .eq('event_type', 'task')
        .in('event_subtype', ['task_created', 'task_updated'])
        .order('created_at', { ascending: false });

      // Role-independent hierarchy-based scoping
      if (userRole === 'administrator') {
        // no extra scoping
      } else if (userRole === 'organization') {
        query = query.eq('organization_id', organizationId);
      } else {
        const allowedUserIds = await resolveTaskVisibleUserIds(
          userId || '',
          userRole || '',
          organizationId
        );
        if (allowedUserIds && allowedUserIds.length > 0) {
          query = query.or(
            `agent_id.in.(${allowedUserIds.join(',')}),metadata->>assigned_to.in.(${allowedUserIds.join(',')})`
          );
        } else {
          query = query.or(`agent_id.eq.${userId},metadata->>assigned_to.eq.${userId}`);
        }
      }

      const { data, error } = await query;
      if (error) throw error;

      let tasks = deduplicateTaskEvents(data || []);
      if (status) tasks = filterTasksByStatus(tasks, status as string);
      const counts = getTaskTypeCounts(tasks);
      if (taskType) tasks = filterTasksByType(tasks, taskType as string);
      tasks = searchTasks(tasks, typeof search === 'string' ? search : undefined);
      tasks = sortTasks(
        tasks,
        parseTaskSortField(sortBy),
        parseTaskSortOrder(sortOrder)
      );

      if (page !== undefined) {
        const parsedPage = Math.max(1, Number(page) || 1);
        const parsedLimit = Math.max(1, Math.min(Number(limit) || 10, 100));
        const paginated = paginateTasks(tasks, parsedPage, parsedLimit);
        return res.status(200).json({
          success: true,
          ...paginated,
          counts,
        });
      }

      return res.status(200).json({ success: true, data: tasks, counts });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async updateTask(req: CustomRequest, res: Response) {
    try {
      const { taskId } = req.params;
      const { updates, description } = req.body;
      const { userId, userRole, organizationId } = req;

      // Fetch task to check existence and permissions
      const { data: task, error: fetchError } = await supabase
        .from('timeline_events')
        .select('*')
        .eq('id', taskId)
        .single();

      if (fetchError || !task) {
        return res.status(404).json({ success: false, error: 'Task not found' });
      }

      // Security check
      if (userRole !== 'administrator' && task.organization_id !== organizationId) {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      // 12-hour rule for closing tasks
      if (updates.task_status === 'closed' && (task.metadata as any)?.task_status !== 'closed') {
        const createdAt = new Date(task.created_at);
        const hoursSinceCreation = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60);
        
        const dueDate = (task.metadata as any)?.due_date;
        const dueTime = (task.metadata as any)?.due_time;
        
        let canClose = false;
        if (dueDate) {
          const dueDateTime = new Date(dueDate);
          if (dueTime) {
            const [h, m] = dueTime.split(':').map(Number);
            dueDateTime.setHours(h, m);
          } else {
            dueDateTime.setHours(23, 59, 59);
          }
          if (new Date() >= dueDateTime) canClose = true;
        }
        
        if (!canClose && hoursSinceCreation < 12) {
          return res.status(400).json({ success: false, error: 'Tasks can only be closed 12 hours after creation or after due time.' });
        }
      }

      const updatedMetadata = {
        ...(task.metadata as any),
        ...updates
      };

      if (updates.task_status === 'closed') {
        updatedMetadata.completed_at = new Date().toISOString();
        updatedMetadata.completed_by = userId;
      }

      const payload: any = {
        metadata: updatedMetadata,
        updated_at: new Date().toISOString()
      };
      if (description) payload.description = description;

      const { error: updateError } = await supabase
        .from('timeline_events')
        .update(payload)
        .eq('id', taskId);

      if (updateError) throw updateError;

      // If closed, create completion event
      if (updates.task_status === 'closed') {
        await TimelineWriteService.createEvent(
          {
            lead_id: task.lead_id,
            event_type: 'task',
            event_subtype: 'task_completed',
            title: `Task Closed: ${(task.metadata as any)?.task_subject}`,
            description: `Task closed by team member. ${description || ''}`,
            metadata: {
              ...updatedMetadata,
              original_task_id: taskId
            },
            priority: updatedMetadata.task_priority,
            is_private: false
          },
          userId || '',
          userRole || '',
          organizationId || null
        );
      }

      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getTaskCounts(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params;
      const { data, error } = await supabase
        .from('timeline_events')
        .select('metadata, event_subtype')
        .eq('lead_id', leadId)
        .eq('event_type', 'task')
        .in('event_subtype', ['task_created', 'task_updated']);

      if (error) throw error;

      const counts = { open: 0, closed: 0 };
      data?.forEach(t => {
        const status = (t.metadata as any)?.task_status;
        if (status === 'open') counts.open++;
        else if (status === 'closed') counts.closed++;
      });

      return res.status(200).json({ success: true, ...counts });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async deleteTask(req: CustomRequest, res: Response) {
    try {
      const { taskId } = req.params;
      const { error } = await supabase
        .from('timeline_events')
        .update({
          metadata: { deleted: true, deleted_at: new Date().toISOString() },
          updated_at: new Date().toISOString()
        })
        .eq('id', taskId);

      if (error) throw error;
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }
}
