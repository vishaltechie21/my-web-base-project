import { supabase } from '../config/database.js';
import { CreateFeedbackDTO, CreateMessageDTO, Feedback, FeedbackMessage } from '../types/feedback.js';
import { v4 as uuidv4 } from 'uuid';
import * as NotificationService from './notificationService.js';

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
        messages: [],
        sender_type: data.sender_type || 'user',
        rating: data.rating || null
      })
      .select()
      .single();

    if (error) throw new Error(`Failed to create feedback: ${error.message}`);
    return feedback;
  }

  /**
   * Get Feedback List based on Role
   */
  static async getFeedbackList(userId: string, orgId: string | null, role: string, filters: { status?: string; type?: string; priority?: string } = {}): Promise<Feedback[]> {
    let query = supabase
      .from('feedback')
      .select('*');

    // Only apply organization filter if orgId is provided and valid
    const hasOrgContext = orgId && orgId !== 'null' && orgId !== 'undefined';
    
    if (hasOrgContext) {
      query = query.eq('organization_id', orgId);
    } else if (role !== 'administrator') {
      // Non-administrators must have a valid organization context.
      // If context is completely missing, return empty list to avoid cross-org leakage or DB errors.
      return [];
    }

    query = query.order('updated_at', { ascending: false });

    // Apply Filters
    if (filters.status) query = query.eq('status', filters.status);
    if (filters.type) query = query.eq('type', filters.type);
    if (filters.priority) query = query.eq('priority', filters.priority);

    // Role-based Access Control logic
    if (role === 'administrator' || role === 'hr' || role === 'organization') {
      // See all
    } else if (role === 'manager') {
      // See own sent, or sent to them
      query = query.or(`sender_id.eq.${userId},recipient_id.eq.${userId},recipient_type.eq.manager`);
    } else {
      // Employee/Agent: See their own feedback (sent by them) AND feedback sent to them
      query = query.or(`sender_id.eq.${userId},recipient_id.eq.${userId}`);
    }

    const { data: feedbackList, error } = await query;
    if (error) throw new Error(`Failed to fetch feedback: ${error.message}`);

    // Manually fetch sender and recipient details since we can't join with public.users directly
    if (feedbackList && feedbackList.length > 0) {
      const userIds = new Set<string>();
      feedbackList.forEach((f: Feedback) => {
        if (f.sender_id) userIds.add(f.sender_id);
        if (f.recipient_id) userIds.add(f.recipient_id);
      });

      const { data: users } = await supabase
        .from('users')
        .select('id, full_name:name, email, role')
        .in('id', Array.from(userIds));

      if (users) {
        const userMap = new Map(users.map(u => [u.id, u]));
        return feedbackList.map((f: Feedback) => ({
          ...f,
          sender: f.sender_id ? userMap.get(f.sender_id) : null,
          recipient: f.recipient_id ? userMap.get(f.recipient_id) : null
        })) as unknown as Feedback[];
      }
    }

    return feedbackList as Feedback[];
  }

  /**
   * Get Single Feedback Details
   */
  static async getFeedbackDetails(feedbackId: string): Promise<Feedback> {
    const { data: feedback, error } = await supabase
      .from('feedback')
      .select('*')
      .eq('id', feedbackId)
      .single();

    if (error || !feedback) throw new Error('Feedback not found');

    // Fetch sender and recipient details
    const userIds = new Set<string>();
    if (feedback.sender_id) userIds.add(feedback.sender_id);
    if (feedback.recipient_id) userIds.add(feedback.recipient_id);

    // Also gather message sender IDs
    if (feedback.messages && feedback.messages.length > 0) {
      feedback.messages.forEach((m: FeedbackMessage) => {
        if (m.sender_id) userIds.add(m.sender_id);
      });
    }

    const { data: users } = await supabase
      .from('users')
      .select('id, full_name:name, email, role')
      .in('id', Array.from(userIds));

    let userMap = new Map();
    if (users) {
      userMap = new Map(users.map(u => [u.id, u]));
    }

    // Enrich feedback object
    const enrichedFeedback = {
      ...feedback,
      sender: feedback.sender_id ? userMap.get(feedback.sender_id) : null,
      recipient: feedback.recipient_id ? userMap.get(feedback.recipient_id) : null,
      messages: feedback.messages?.map((m: FeedbackMessage) => ({
        ...m,
        sender: m.sender_id ? userMap.get(m.sender_id) : null
      })) || []
    };

    return enrichedFeedback as Feedback;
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

    // Fetch user info for notification
    const { data: sender } = await supabase
      .from('users')
      .select('name')
      .eq('id', userId)
      .single();

    // Fetch full feedback for notification details
    const { data: fullFeedback } = await supabase
      .from('feedback')
      .select('title, organization_id, recipient_id, recipient_type, sender_id')
      .eq('id', data.feedback_id)
      .single();

    if (fullFeedback && sender) {
      // Trigger notification async
      NotificationService.notifyNewFeedbackMessage({
        feedbackId: data.feedback_id,
        feedbackTitle: fullFeedback.title,
        messageContent: data.content,
        senderId: userId,
        senderName: sender.name || 'User',
        organizationId: fullFeedback.organization_id,
        recipientId: fullFeedback.recipient_id,
        recipientType: fullFeedback.recipient_type,
        originalSenderId: fullFeedback.sender_id
      }).catch(err => console.error('Error triggering feedback notification:', err));
    }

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

  /**
   * Delete Feedback
   */
  static async deleteFeedback(feedbackId: string): Promise<void> {
    const { error } = await supabase
      .from('feedback')
      .delete()
      .eq('id', feedbackId);

    if (error) throw new Error(`Failed to delete feedback: ${error.message}`);
  }
}
