import { supabase } from '../config/database.js';
import { LeadsService } from './leadsService.js';
import { JobApplicationService } from './jobApplicationService.js';
import { RecruitmentService } from './recruitmentService.js';

export class TimelineReadService {
  /**
   * Get all timeline events for a lead with notes and agent info
   */
  static async getLeadTimelineEvents(
    leadId: string,
    userId: string,
    userRole: string,
    organizationId: string | null
  ) {
    try {
      // Security check: Verify user has access to this lead
      await LeadsService.getLeadById(leadId, userRole, userId, organizationId);

      // Get timeline events with agent information
      const { data: events, error: eventsError } = await supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey (
            id,
            name,
            email
          )
        `)
        .eq('lead_id', leadId)
        .eq('entity_type', 'lead')
        .order('event_date', { ascending: false });

      if (eventsError) throw eventsError;

      if (!events || events.length === 0) return [];

      // Get all notes for these events
      const eventIds = events.map(event => event.id);
      const { data: notes, error: notesError } = await supabase
        .from('timeline_notes')
        .select(`
          *,
          author:users!timeline_notes_created_by_fkey (
            id,
            name,
            email
          )
        `)
        .in('event_id', eventIds)
        .order('created_at', { ascending: true });

      if (notesError) throw notesError;

      // Combine events with their notes
      return events.map(event => ({
        ...event,
        agent_name: (event.agent as any)?.name || 'Unknown',
        agent_email: (event.agent as any)?.email || 'Unknown',
        notes: (notes || [])
          .filter(note => note.event_id === event.id)
          .map(note => ({
            ...note,
            author: {
              id: (note.author as any)?.id || 'Unknown',
              name: (note.author as any)?.name || 'Unknown',
              email: (note.author as any)?.email || 'Unknown'
            }
          }))
      }));
    } catch (error) {
      console.error('Error fetching lead timeline events:', error);
      throw error;
    }
  }

  /**
   * Get all timeline events for a job application with notes and agent info
   */
  static async getJobApplicationTimelineEvents(
    applicationId: string,
    userId: string,
    userRole: string,
    _organizationId: string | null
  ) {
    try {
      // Security check: Verify user has access to this job application
      await JobApplicationService.getById(applicationId, userId, userRole);

      // Check if this job application has any linked recruitment applications
      const { data: linkedRecruitments } = await supabase
        .from('recruitment_applications')
        .select('id')
        .eq('job_application_id', applicationId);

      const recruitmentIds = (linkedRecruitments || []).map(r => r.id);

      // Build query to fetch BOTH job_application events AND linked recruitment events
      let query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey (
            id,
            name,
            email
          )
        `);

      if (recruitmentIds.length > 0) {
        // Fetch events for both the job application AND any linked recruitment phases
        const recruitmentConditions = recruitmentIds
          .map(rid => `and(lead_id.eq.${rid},entity_type.eq.recruitment)`)
          .join(',');
        query = query.or(`and(lead_id.eq.${applicationId},entity_type.eq.job_application),${recruitmentConditions}`);
      } else {
        query = query.eq('lead_id', applicationId).eq('entity_type', 'job_application');
      }

      const { data: events, error: eventsError } = await query.order('event_date', { ascending: false });

      if (eventsError) throw eventsError;

      if (!events || events.length === 0) return [];

      // Get all notes for these events
      const eventIds = events.map(event => event.id);
      const { data: notes, error: notesError } = await supabase
        .from('timeline_notes')
        .select(`
          *,
          author:users!timeline_notes_created_by_fkey (
            id,
            name,
            email
          )
        `)
        .in('event_id', eventIds)
        .order('created_at', { ascending: true });

      if (notesError) throw notesError;

      // Combine events with their notes
      return events.map(event => ({
        ...event,
        agent_name: (event.agent as any)?.name || 'Unknown',
        agent_email: (event.agent as any)?.email || 'Unknown',
        notes: (notes || [])
          .filter(note => note.event_id === event.id)
          .map(note => ({
            ...note,
            author: {
              id: (note.author as any)?.id || 'Unknown',
              name: (note.author as any)?.name || 'Unknown',
              email: (note.author as any)?.email || 'Unknown'
            }
          }))
      }));
    } catch (error) {
      console.error('Error fetching job application timeline events:', error);
      throw error;
    }
  }

  /**
   * Get all timeline events for a recruitment application with notes and agent info
   */
  static async getRecruitmentTimelineEvents(
    applicationId: string,
    userId: string,
    userRole: string,
    _organizationId: string | null
  ) {
    try {
      // Security check: Verify user has access to this recruitment application
      const recruitmentData: any = await RecruitmentService.getById(applicationId, userId, userRole);
      
      // Get the parent job application ID to fetch its historical timeline events
      const jobAppId = recruitmentData.job_application_id || recruitmentData.job_application?.id;

      // Get timeline events for BOTH recruitment and job application phases
      let query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey (
            id,
            name,
            email
          )
        `);
        
      if (jobAppId) {
        query = query.or(`and(lead_id.eq.${applicationId},entity_type.eq.recruitment),and(lead_id.eq.${jobAppId},entity_type.eq.job_application)`);
      } else {
        query = query.eq('lead_id', applicationId).eq('entity_type', 'recruitment');
      }

      const { data: events, error: eventsError } = await query.order('event_date', { ascending: false });

      if (eventsError) throw eventsError;

      if (!events || events.length === 0) return [];

      // Get all notes for these events
      const eventIds = events.map(event => event.id);
      const { data: notes, error: notesError } = await supabase
        .from('timeline_notes')
        .select(`
          *,
          author:users!timeline_notes_created_by_fkey (
            id,
            name,
            email
          )
        `)
        .in('event_id', eventIds)
        .order('created_at', { ascending: true });

      if (notesError) throw notesError;

      // Combine events with their notes
      return events.map(event => ({
        ...event,
        agent_name: (event.agent as any)?.name || 'Unknown',
        agent_email: (event.agent as any)?.email || 'Unknown',
        notes: (notes || [])
          .filter(note => note.event_id === event.id)
          .map(note => ({
            ...note,
            author: {
              id: (note.author as any)?.id || 'Unknown',
              name: (note.author as any)?.name || 'Unknown',
              email: (note.author as any)?.email || 'Unknown'
            }
          }))
      }));
    } catch (error) {
      console.error('Error fetching recruitment timeline events:', error);
      throw error;
    }
  }
}
