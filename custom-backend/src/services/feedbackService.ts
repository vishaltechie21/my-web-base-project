import { supabase } from '../config/database.js';
import { CreateFeedbackDTO, CreateMessageDTO, Feedback, FeedbackMessage } from '../types/feedback.js';
import { v4 as uuidv4 } from 'uuid';

export class FeedbackService {
  /**
   * Create a new feedback
   */
  static async createFeedback(userId: string, orgId: string, data: CreateFeedbackDTO): Promise<Feedback> {
    const { data: feedback, error } = await supabase
      .from('feedback')
      .insert({
        organization_id: orgId,
        sender_id: userId,
        title: data.title,
        description: data.description,
        type: data.type,
        priority: data.priority,
        recipient_type: data.recipient_type,
        recipient_id: data.recipient_id,
        is_anonymous: data.is_anonymous || false,
        status: 'new',
        attachments: data.attachments || [],
        messages: []
      })
      .select()
      .single();

    if (error) throw new Error(`Failed to create feedback: ${error.message}`);
    return feedback;
  }

  /**
   * Get Feedback List based on Role
   */
  static async getFeedbackList(userId: string, orgId: string, role: string, filters: any = {}): Promise<Feedback[]> {
    // Note: Using explicit foreign key names to resolve ambiguous relationships with users table
    let query = supabase
      .from('feedback')
      .select(`
        *,
        sender:users!feedback_sender_id_fkey(id, full_name, email, role),
        recipient:users!feedback_recipient_id_fkey(id, full_name)
      `)
      .eq('organization_id', orgId)
      .order('updated_at', { ascending: false });

    // Apply Filters
    if (filters.status) query = query.eq('status', filters.status);
    if (filters.type) query = query.eq('type', filters.type);
    if (filters.priority) query = query.eq('priority', filters.priority);

    // Role-based Access Control logic
    if (role === 'administrator' || role === 'hr') {
      // See all
    } else if (role === 'manager') {
      // See own sent, or sent to them
      query = query.or(`sender_id.eq.${userId},recipient_id.eq.${userId},recipient_type.eq.manager`);
    } else {
      // Employee: See only their own feedback
      query = query.eq('sender_id', userId);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Failed to fetch feedback: ${error.message}`);
    
    return data as Feedback[];
  }

  /**
   * Get Single Feedback Details
   */
  static async getFeedbackDetails(feedbackId: string): Promise<Feedback> {
    const { data: feedback, error } = await supabase
      .from('feedback')
      .select(`
        *,
        sender:users!feedback_sender_id_fkey(id, full_name, email, role),
        recipient:users!feedback_recipient_id_fkey(id, full_name)
      `)
      .eq('id', feedbackId)
      .single();

    if (error || !feedback) throw new Error('Feedback not found');

    // Enrich messages with sender info if needed
    // Since messages are JSONB, they only have sender_id. 
    // We might want to fetch user details for those IDs if we want to show names in UI.
    // For now, returning as is. The UI might need to resolve IDs or we assume sender is mostly the feedback sender or current user.
    
    // Optional: Fetch user names for message senders
    if (feedback.messages && feedback.messages.length > 0) {
        const senderIds = [...new Set(feedback.messages.map((m: any) => m.sender_id))];
        const { data: users } = await supabase
            .from('users') // Assuming 'users' view or table is accessible
            .select('id, full_name, role')
            .in('id', senderIds);
        
        if (users) {
            const userMap = new Map(users.map(u => [u.id, u]));
            feedback.messages = feedback.messages.map((m: any) => ({
                ...m,
                sender: userMap.get(m.sender_id)
            }));
        }
    }

    return feedback as Feedback;
  }

  /**
   * Send a Message in a Feedback Thread (Append to JSONB)
   */
  static async sendMessage(userId: string, data: CreateMessageDTO): Promise<FeedbackMessage> {
    // 1. Fetch current messages
    const { data: feedback, error: fetchError } = await supabase
      .from('feedback')
      .select('messages')
      .eq('id', data.feedback_id)
      .single();

    if (fetchError || !feedback) throw new Error('Feedback not found');

    const newMessage: FeedbackMessage = {
      id: uuidv4(),
      sender_id: userId,
      content: data.content,
      is_internal: data.is_internal || false,
      created_at: new Date().toISOString(),
      attachments: data.attachments || []
    };

    const updatedMessages = [...(feedback.messages || []), newMessage];

    // 2. Update with new messages array
    const { error: updateError } = await supabase
      .from('feedback')
      .update({ 
        messages: updatedMessages,
        updated_at: new Date().toISOString()
        // potentially update status if needed
      })
      .eq('id', data.feedback_id);

    if (updateError) throw new Error(`Failed to send message: ${updateError.message}`);

    return newMessage;
  }

  /**
   * Update Feedback Status
   */
  static async updateStatus(feedbackId: string, status: string): Promise<void> {
    const { error } = await supabase
      .from('feedback')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', feedbackId);

    if (error) throw new Error(`Failed to update status: ${error.message}`);
  }
}
